import type {
  ApiResponse,
  CompleteUploadResponse,
  CreateUploadSessionResponse,
  DeletePresentationPayload,
  PresentationDownloadPayload,
  PresentationViewerPayload,
  PublicPresentation,
  PublicStudent,
  PublicSubject,
  SystemStatus,
  TopicAllocationInfo,
} from '@/types/api';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || '/api/v1';

export class ApiRequestError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  let payload: ApiResponse<T> | null = null;
  try {
    payload = (await res.json()) as ApiResponse<T>;
  } catch {
    throw new ApiRequestError(
      res.status,
      'NETWORK_OR_PARSE_ERROR',
      `Server returned an unexpected response (HTTP ${res.status})`
    );
  }

  if (!res.ok || !payload.success) {
    const err = !payload.success ? payload.error : null;
    throw new ApiRequestError(
      res.status,
      err?.code || 'REQUEST_FAILED',
      err?.message || `Request failed with status ${res.status}`,
      err?.details
    );
  }

  return payload.data;
}

const liveStudentApi = {
  manifest(id:string,signal?:AbortSignal) {
    return request<{presentations:PublicPresentation[]}>('/subjects/'+encodeURIComponent(id)+'/offline-manifest',{signal})
  },
  offlineLinks(subject_id:string,version_ids:string[],signal:AbortSignal) {
    return request<{files:Array<{version_id:string;url?:string;error?:string}>}>('/presentations/download-urls',{
      method:'POST', body:JSON.stringify({subject_id,version_ids}),signal
    })
  },
  dashboard(studentId: string, signal?: AbortSignal) {
    return request<{roll_number:string; rows:Array<{subject:PublicSubject; presentation:PublicPresentation|null}>}>('/students/'+encodeURIComponent(studentId)+'/dashboard',{signal});
  },

  getStatus(signal?: AbortSignal) {
    return request<SystemStatus>('/public/status', { signal });
  },

  getStudents(signal?: AbortSignal) {
    return request<{ students: PublicStudent[] }>('/public/students', { signal });
  },

  getSubjects(signal?: AbortSignal) {
    return request<{ subjects: PublicSubject[] }>('/public/subjects', { signal });
  },

  getSubjectPresentations(
    subjectId: string,
    rollNumber?: string,
    signal?: AbortSignal
  ) {
    const query = rollNumber
      ? `?roll_number=${encodeURIComponent(rollNumber)}`
      : '';
    return request<{
      subject: { id: string; name: string; student_uploads_enabled: boolean };
      presentations: PublicPresentation[];
    }>(`/public/subjects/${encodeURIComponent(subjectId)}/presentations${query}`, {
      signal,
    });
  },

  getTopicAllocation(subjectId: string, signal?: AbortSignal) {
    return request<TopicAllocationInfo>(
      `/public/subjects/${encodeURIComponent(subjectId)}/topic-allocation`,
      { signal }
    );
  },

  createUploadSession(
    body: {
      purpose: 'PRESENTATION';
      student_id: string;
      expected_version_id: string | null;
      roll_number: string;
      subject_id: string;
      original_filename: string;
      expected_size_bytes: number;
    },
    idempotencyKey: string
  ) {
    return request<CreateUploadSessionResponse>('/uploads/sessions', {
      method: 'POST',
      headers: {
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(body),
    });
  },

  sendUploadHeartbeat(
    sessionId: string,
    sessionSecret: string,
    bytesReceivedReported: number
  ) {
    return request<{ upload_session_id: string; status: string; session_expires_at: string }>(
      `/uploads/sessions/${encodeURIComponent(sessionId)}/heartbeat`,
      {
        method: 'POST',
        headers: {
          'X-Upload-Session-Secret': sessionSecret,
        },
        body: JSON.stringify({ bytes_received_reported: bytesReceivedReported }),
      }
    );
  },

  completeUploadSession(sessionId: string, sessionSecret: string) {
    return request<CompleteUploadResponse>(
      `/uploads/sessions/${encodeURIComponent(sessionId)}/complete`,
      {
        method: 'POST',
        headers: {
          'X-Upload-Session-Secret': sessionSecret,
        },
      }
    );
  },

  cancelUploadSession(sessionId: string, sessionSecret: string) {
    return request<{ upload_session_id: string; status: 'cancelled' }>(
      `/uploads/sessions/${encodeURIComponent(sessionId)}/cancel`,
      {
        method: 'POST',
        headers: {
          'X-Upload-Session-Secret': sessionSecret,
        },
      }
    );
  },

  getPresentationView(versionId: string, signal?: AbortSignal) {
    return request<PresentationViewerPayload>(
      `/presentations/${encodeURIComponent(versionId)}/view`,
      { signal }
    );
  },

  getPresentationDownload(versionId: string) {
    return request<PresentationDownloadPayload>(
      `/presentations/${encodeURIComponent(versionId)}/download`
    );
  },

  deletePresentation(versionId: string, rollNumber: string) {
    return request<DeletePresentationPayload>(
      `/presentations/${encodeURIComponent(versionId)}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ roll_number: rollNumber }),
      }
    );
  },
};

export const studentApi = liveStudentApi;
