import * as tus from 'tus-js-client';
import { studentApi, ApiRequestError } from './api';
import { generateUuid } from './utils';
import type { CompleteUploadResponse } from '@/types/api';

export type UploadPhase =
  | 'idle'
  | 'authorizing'
  | 'uploading'
  | 'verifying'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface UploadProgressState {
  phase: UploadPhase;
  percent: number;
  bytesUploaded: number;
  bytesTotal: number;
  message: string;
  errorCode?: string;
}

const ALLOWED_EXTENSIONS = ['.pdf', '.ppt', '.pptx'];

export function validatePresentationFile(file: File): string | null {
  const lower = file.name.toLowerCase();
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!hasValidExt) {
    return 'Unsupported file type. Please choose a PDF, PPT, or PPTX presentation.';
  }
  if (file.size > 25*1024*1024) return 'Please select a file up to 25 MB.';
  if (file.size <= 0) {
    return 'The selected file is empty (0 bytes).';
  }
  return null;
}

export interface ActiveUploadController {
  cancel: () => Promise<void>;
  promise: Promise<CompleteUploadResponse>;
}

/**
 * Executes the authoritative Classora upload lifecycle:
 * 1. POST /uploads/sessions (with Idempotency-Key)
 * 2. Direct TUS resumable upload to Supabase Storage (x-signature, x-upsert: false)
 * 3. Throttled heartbeats (never extending 2h absolute deadline)
 * 4. POST /uploads/sessions/:id/complete (Phase A + Phase B commit)
 */
export function startPresentationUpload(params: {
  studentId: string;
  expectedVersion: string | null;
  rollNumber: string;
  subjectId: string;
  file: File;
  idempotencyKey?: string;
  onProgress: (state: UploadProgressState) => void;
}): ActiveUploadController {
  const idempotencyKey = params.idempotencyKey || generateUuid();
  let tusUpload: tus.Upload | null = null;
  let sessionId: string | null = null;
  let sessionSecret: string | null = null;
  let cancelled = false;
  let interrupt: (() => void) | undefined;
  let lastHeartbeatAt = Date.now();

  const cancel = async () => {
    cancelled = true;
    interrupt?.();
    if (tusUpload) {
      try {
        await tusUpload.abort(true);
      } catch {
        // Ignore abort errors
      }
    }
    if (sessionId && sessionSecret) {
      try {
        await studentApi.cancelUploadSession(sessionId, sessionSecret);
      } catch {
        // Best-effort server cancel
      }
    }
    params.onProgress({
      phase: 'cancelled',
      percent: 0,
      bytesUploaded: 0,
      bytesTotal: params.file.size,
      message: 'Upload cancelled.',
    });
  };

  const promise = (async () => {
    params.onProgress({
      phase: 'authorizing',
      percent: 0,
      bytesUploaded: 0,
      bytesTotal: params.file.size,
      message: 'Preparing secure upload session…',
    });

    const session = await studentApi.createUploadSession(
      {
        purpose: 'PRESENTATION',
        student_id: params.studentId,
        expected_version_id: params.expectedVersion,
        roll_number: params.rollNumber,
        subject_id: params.subjectId,
        original_filename: params.file.name,
        expected_size_bytes: params.file.size,
      },
      idempotencyKey
    );

    if (cancelled) {
      if (session.session_secret) await studentApi.cancelUploadSession(session.upload_session_id,session.session_secret).catch(()=>{});
      throw new Error('Upload cancelled');
    }

    sessionId = session.upload_session_id;
    sessionSecret = session.session_secret || null;

    if (!session.tus || !sessionSecret) {
      throw new ApiRequestError(
        409,
        'SESSION_NOT_RESUMABLE',
        'Upload session could not be initialized. Please retry.'
      );
    }

    const tusConfig = session.tus;
    const activeSecret = sessionSecret;
    const activeSessionId = sessionId;

    await new Promise<void>((resolve, reject) => {
      interrupt = () => reject(new Error('Upload cancelled'));
      tusUpload = new tus.Upload(params.file, {
        endpoint: tusConfig.endpoint,
        retryDelays: [0, 1500, 4000, 8000],
        chunkSize: 6 * 1024 * 1024,
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        headers: {
          'x-signature': tusConfig.token,
          'x-upsert': 'false',
        },
        metadata: {
          bucketName: tusConfig.bucket,
          objectName: tusConfig.object_key,
          contentType: params.file.type || 'application/octet-stream',
        },
        onError: (err) => {
          reject(err);
        },
        onProgress: (bytesUploaded, bytesTotal) => {
          if (cancelled) return;
          const pct = bytesTotal > 0 ? Math.min(99, Math.round((bytesUploaded / bytesTotal) * 100)) : 0;
          params.onProgress({
            phase: 'uploading',
            percent: pct,
            bytesUploaded,
            bytesTotal,
            message: `Uploading… ${pct}%`,
          });

          // Throttled heartbeat every 15 seconds
          const now = Date.now();
          if (now - lastHeartbeatAt >= 15_000) {
            lastHeartbeatAt = now;
            studentApi
              .sendUploadHeartbeat(activeSessionId, activeSecret, bytesUploaded)
              .catch(() => {
                // Non-blocking heartbeat
              });
          }
        },
        onSuccess: () => {
          resolve();
        },
      });

      tusUpload.start();
    });

    if (cancelled) {
      throw new Error('Upload cancelled');
    }

    params.onProgress({
      phase: 'verifying',
      percent: 100,
      bytesUploaded: params.file.size,
      bytesTotal: params.file.size,
      message: 'Verifying file integrity & saving submission…',
    });

    let completed: CompleteUploadResponse;
    for (let attempt = 0; ; attempt++) {
      if (cancelled) throw new Error('Upload cancelled');
      try {
        completed = await studentApi.completeUploadSession(activeSessionId, activeSecret);
        break;
      } catch (error) {
        const busy = error instanceof ApiRequestError && error.code === 'VERIFICATION_BUSY';
        if (attempt >= (busy ? 6 : 4) || (!busy && error instanceof ApiRequestError && error.status < 500)) throw error;
        // Spread retries from clients sharing a hotspot. Retry completion only.
        const delay = Math.min(8000, 1000 * 2 ** attempt) + Math.floor(Math.random() * 500);
        await new Promise<void>(resolve => {
          const timer = setTimeout(resolve, delay);
          interrupt = () => { clearTimeout(timer); resolve(); };
          if (cancelled) interrupt();
        });
      }
    }

    if (cancelled) throw new Error('Upload cancelled');
    params.onProgress({
      phase: 'completed',
      percent: 100,
      bytesUploaded: params.file.size,
      bytesTotal: params.file.size,
      message: 'Presentation submitted.',
    });

    return completed;
  })();

  return { cancel, promise };
}
