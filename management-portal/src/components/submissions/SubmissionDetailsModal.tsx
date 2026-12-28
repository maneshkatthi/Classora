import { useEffect, useState } from 'react';
import {
  Download,
  Eye,
  FileText,
  History,
  Loader2,
  RotateCcw,
  X,
} from 'lucide-react';
import { managementApi } from '@/lib/api';
import type {
  RecoverablePresentationVersion,
  SubjectReadinessRow,
} from '@/types/api';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface SubmissionDetailsModalProps {
  item: {
    subjectId: string;
    subjectName: string;
    row: SubjectReadinessRow;
  } | null;
  onClose: () => void;
  onPreview: (versionId: string) => void;
  onDownload: (versionId: string) => void;
  onRestored: () => void;
}

export function SubmissionDetailsModal({
  item,
  onClose,
  onPreview,
  onDownload,
  onRestored,
}: SubmissionDetailsModalProps) {
  const [recoverable, setRecoverable] = useState<RecoverablePresentationVersion[]>(
    []
  );
  const [loadingRecovery, setLoadingRecovery] = useState(false);
  const [restoreTarget, setRestoreTarget] =
    useState<RecoverablePresentationVersion | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    const controller = new AbortController();
    setLoadingRecovery(true);
    setRecoverable([]);
    setError(null);

    managementApi
      .listRecoverablePresentations(item.subjectId,item.row.student_id,controller.signal)
      .then((res) => {
        setRecoverable(
          res.versions.filter(
            (v) =>
              v.student_id === item.row.student_id &&
              v.subject_id === item.subjectId
          )
        );
      })
      .catch((err) => {
        if ((err as Error).name === 'AbortError') return;
        setError((err as Error).message || 'Unable to load history.');
      })
      .finally(() => setLoadingRecovery(false));

    return () => controller.abort();
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !restoring) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [item, restoring, onClose]);

  if (!item) return null;

  const { row, subjectName } = item;

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    setRestoring(true);
    setError(null);
    try {
      await managementApi.restorePresentation(
        restoreTarget.version_id,
        row.version_id ?? null,
        true
      );
      setRestoreTarget(null);
      onRestored();
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Unable to restore version.');
      setRestoreTarget(null);
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#101014]/45 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="submission-detail-title"
      onClick={() => {
        if (!restoring) onClose();
      }}
    >
      <div
        className="w-full max-w-xl max-h-[90dvh] flex flex-col rounded-[24px] bg-white border border-[#D6DBE5] shadow-[0_24px_60px_rgba(16,16,20,0.2)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E5E9F2] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#636773]">
              Submission Details
            </p>
            <h2
              id="submission-detail-title"
              className="mt-0.5 font-editorial text-[24px] font-medium text-[#1D1D1F] truncate"
            >
              <span className="font-mono-code text-[20px]">
                {row.roll_number}
              </span>{' '}
              · {subjectName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={restoring}
            aria-label="Close submission details"
            className="p-2 rounded-full text-[#636773] hover:text-[#1D1D1F] hover:bg-[#EEF1F6] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && <NoticeBanner tone="danger">{error}</NoticeBanner>}

          {/* Active Submission Metadata */}
          <div className="rounded-[16px] bg-[#FAFBFD] border border-[#EEF1F6] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-[14px] font-medium text-[#1D1D1F] min-w-0">
                <FileText className="h-4 w-4 text-[#636773] shrink-0" />
                <span className="truncate">
                  {row.original_filename || 'No file uploaded'}
                </span>
              </span>
              <StatusBadge
                tone={
                  row.submission_state === 'Submitted'
                    ? 'success'
                    : row.submission_state === 'Problem'
                      ? 'danger'
                      : 'neutral'
                }
              >
                {row.submission_state === 'Submitted'
                  ? 'Submitted'
                  : row.submission_state === 'Problem'
                    ? 'Needs Re-upload'
                    : 'Not Submitted'}
              </StatusBadge>
            </div>

            <dl className="grid grid-cols-2 gap-3 pt-2 border-t border-[#EEF1F6] text-[13px]">
              <div>
                <dt className="text-[#636773]">File Type</dt>
                <dd className="font-mono-code font-medium text-[#1D1D1F]">
                  {row.detected_format || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[#636773]">Actor</dt>
                <dd className="font-medium text-[#1D1D1F]">
                  {row.version_id
                    ? row.uploaded_by_cr
                      ? 'Uploaded by CR'
                      : 'Student Portal'
                    : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[#636773]">Preview Readiness</dt>
                <dd className="font-medium text-[#1D1D1F] capitalize">
                  {row.preview_status.replace('_', ' ')}
                </dd>
              </div>
              <div>
                <dt className="text-[#636773]">Version / Timestamp</dt>
                <dd className="text-[#636773]">Not exposed on readiness API</dd>
              </div>
            </dl>

            {row.version_id && (
              <div className="pt-2 flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => onPreview(row.version_id!)}
                  leftIcon={<Eye className="h-3.5 w-3.5" />}
                >
                  Preview
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onDownload(row.version_id!)}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                >
                  Download Original
                </Button>
              </div>
            )}
          </div>

          {/* Retained versions */}
          <div>
            <div className="flex items-center gap-2 mb-2.5">
              <History className="h-4 w-4 text-[#636773]" aria-hidden="true" />
              <h3 className="text-[14px] font-semibold text-[#1D1D1F]">
                Previous versions (up to two)
              </h3>
            </div>

            {loadingRecovery ? (
              <div className="py-6 flex items-center justify-center gap-2 text-[13px] text-[#636773]">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Checking recoverable versions…</span>
              </div>
            ) : recoverable.length === 0 ? (
              <p className="text-[13px] text-[#636773] rounded-[12px] bg-[#FAFBFD] border border-[#EEF1F6] p-3.5">
                No earlier versions are available.
              </p>
            ) : (
              <div className="space-y-2">
                {recoverable.map((v) => (
                  <div
                    key={v.version_id}
                    className="rounded-[12px] border border-[#EEF1F6] bg-[#FAFBFD] p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-code text-[12px] text-[#636773]">
                          v{v.version_number}
                        </span>
                        <span className="text-[13.5px] font-medium text-[#1D1D1F] truncate">
                          {v.original_filename}
                        </span>
                        <StatusBadge tone="warning">{v.status}</StatusBadge>
                      </div>
                      <p className="text-[11.5px] text-[#636773] mt-0.5">
                        Retained previous version
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setRestoreTarget(v)}
                      leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                    >
                      Restore
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Restore previous version?"
        description={
          restoreTarget
            ? row.version_id
              ? `Replace the current presentation with "${restoreTarget.original_filename}" (v${restoreTarget.version_number})? The current version will remain in version history.`
              : `Restore "${restoreTarget.original_filename}" (v${restoreTarget.version_number}) as the active presentation for ${row.roll_number}?`
            : ''
        }
        confirmLabel="Restore Version"
        loading={restoring}
        onConfirm={handleConfirmRestore}
        onCancel={() => setRestoreTarget(null)}
      />
    </div>
  );
}
