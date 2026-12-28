import React, { useRef, useState } from 'react';
import { Upload, RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { generateUuid } from '@/lib/utils';
import {
  startPresentationUpload,
  validatePresentationFile,
  type ActiveUploadController,
  type UploadProgressState,
} from '@/lib/uploadManager';

interface SubjectUploadControlProps {
  rollNumber: string;
  subjectId: string;
  studentId: string;
  expectedVersion: string | null;
  hasExisting: boolean;
  disabled: boolean;
  disabledReason?: string | null;
  onSuccess: () => void;
  onUploadActiveChange?: (active: boolean) => void;
}

export function SubjectUploadControl({
  rollNumber,
  subjectId,
  studentId, expectedVersion,
  hasExisting,
  disabled,
  disabledReason,
  onSuccess,
  onUploadActiveChange,
}: SubjectUploadControlProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const controllerRef = useRef<ActiveUploadController | null>(null);
  const lastFileRef = useRef<File | null>(null);
  const lastIdempotencyKeyRef = useRef<string | null>(null);

  const [progress, setProgress] = useState<UploadProgressState | null>(null);

  const isBusy =
    progress?.phase === 'authorizing' ||
    progress?.phase === 'uploading' ||
    progress?.phase === 'verifying';

  const runUpload = async (file: File, idempotencyKey: string) => {
    lastFileRef.current = file;
    lastIdempotencyKeyRef.current = idempotencyKey;
    onUploadActiveChange?.(true);

    const controller = startPresentationUpload({
      studentId, expectedVersion,
      rollNumber,
      subjectId,
      file,
      idempotencyKey,
      onProgress: (state) => setProgress(state),
    });
    controllerRef.current = controller;

    try {
      await controller.promise;
      setProgress(null);
      lastFileRef.current = null;
      lastIdempotencyKeyRef.current = null;
      onSuccess();
    } catch (err) {
      if ((err as Error).message === 'Upload cancelled') return;
      setProgress((prev) => ({
        phase: 'failed',
        percent: prev?.percent ?? 0,
        bytesUploaded: prev?.bytesUploaded ?? 0,
        bytesTotal: file.size,
        message: (err as Error).message || 'Upload failed. Please retry.',
      }));
    } finally {
      onUploadActiveChange?.(false);
      controllerRef.current = null;
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validationError = validatePresentationFile(file);
    if (validationError) {
      setProgress({
        phase: 'failed',
        percent: 0,
        bytesUploaded: 0,
        bytesTotal: file.size,
        message: validationError,
      });
      return;
    }

    runUpload(file, generateUuid());
  };

  const handleRetry = () => {
    if (!lastFileRef.current) return;
    runUpload(lastFileRef.current, lastIdempotencyKeyRef.current || generateUuid());
  };

  const handleCancel = async () => {
    if (controllerRef.current) {
      await controllerRef.current.cancel();
    }
    setProgress(null);
  };

  return (
    <div className="flex flex-col gap-2.5">
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        onChange={handleFileChange}
        className="sr-only"
        aria-label={hasExisting ? 'Replace presentation file' : 'Upload presentation file'}
      />

      {!isBusy && (
        <Button
          variant={hasExisting ? 'outline' : 'primary'}
          size="md"
          disabled={disabled}
          title={disabledReason || undefined}
          onClick={() => inputRef.current?.click()}
          leftIcon={<Upload className="h-4 w-4" />}
        >
          {hasExisting ? 'Replace' : 'Upload Presentation'}
        </Button>
      )}

      {isBusy && progress && (
        <div
          className="motion-panel-enter rounded-[12px] border border-[#D2D2D7] bg-[#F5F5F7] p-3 min-w-[240px]"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2 text-[13px] font-medium text-[#1D1D1F]">
            <span className="truncate">{progress.message}</span>
            {progress.phase !== 'verifying' && (
              <button
                type="button"
                onClick={handleCancel}
                className="p-1 rounded-full text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-white transition-colors duration-[140ms] cursor-pointer"
                aria-label="Cancel upload"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-[#E5E5EA] overflow-hidden">
            <div
              className="h-full bg-[#0071E3] transition-[width] duration-[200ms] ease-[var(--ease-apple)]"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      )}

      {progress?.phase === 'failed' && (
        <div
          role="alert"
          className="motion-panel-enter rounded-[12px] border border-[#F5C2C2] bg-[#FFF0F0] p-3 text-[13px] text-[#C92A2A] flex items-center justify-between gap-3"
        >
          <span>{progress.message}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            {lastFileRef.current && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleRetry}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Retry
              </Button>
            )}
            <button
              type="button"
              onClick={() => setProgress(null)}
              className="p-1 rounded-full hover:bg-white/60 cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
