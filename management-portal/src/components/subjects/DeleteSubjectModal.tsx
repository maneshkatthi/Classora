import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';
import { managementApi } from '@/lib/api';
import type { ManagementSubject, SubjectDeletionCheckResponse } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { NoticeBanner } from '@/components/ui/NoticeBanner';

interface DeleteSubjectModalProps {
  subject: ManagementSubject | null;
  onClose: () => void;
  onDeleted: (subjectName: string) => void;
}

const BLOCKER_LABELS: Record<string, string> = {
  unpurged_versions: 'Active or recoverable presentation versions',
  completion_records: 'Presentation completion (Done) records',
  open_upload_sessions: 'In-progress upload sessions',
  active_or_ready_zips: 'Queued, running, or ready ZIP exports',
  unremoved_topic_versions: 'Topic allocation files',
  preview_records: 'Generated preview records',
  live_storage_objects: 'Live storage objects',
};

function formatBlocker(raw: string): string {
  const match = raw.match(/^([a-z_]+)\s*\((\d+)\)$/i);
  if (!match) return raw;
  const label = BLOCKER_LABELS[match[1]] || match[1];
  return `${label}: ${match[2]}`;
}

export function DeleteSubjectModal({
  subject,
  onClose,
  onDeleted,
}: DeleteSubjectModalProps) {
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<SubjectDeletionCheckResponse | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!subject) return;
    const controller = new AbortController();
    setChecking(true);
    setCheck(null);
    setError(null);

    managementApi
      .checkSubjectDeletion(subject.id, controller.signal)
      .then((res) => setCheck(res))
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setError((err as Error).message || 'Unable to check deletion eligibility.');
        }
      })
      .finally(() => setChecking(false));

    return () => controller.abort();
  }, [subject]);

  useEffect(() => {
    if (!subject) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [subject, deleting, onClose]);

  if (!subject) return null;

  const handleConfirmDelete = async () => {
    if (!check?.can_delete) return;
    setDeleting(true);
    setError(null);
    try {
      await managementApi.deleteSubject(subject.id);
      onDeleted(subject.name);
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Unable to delete subject.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#101014]/45 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-subject-title"
      onClick={() => {
        if (!deleting) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-[22px] bg-white border border-[#D6DBE5] shadow-[0_20px_50px_rgba(16,16,20,0.18)] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#C92A2A]">
              Subject Deletion
            </p>
            <h2
              id="delete-subject-title"
              className="mt-0.5 font-editorial text-[24px] font-medium text-[#1D1D1F]"
            >
              Delete &ldquo;{subject.name}&rdquo;?
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            aria-label="Close dialog"
            className="p-1.5 rounded-full text-[#636773] hover:text-[#1D1D1F] hover:bg-[#EEF1F6] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {error && <NoticeBanner tone="danger">{error}</NoticeBanner>}

          {checking ? (
            <div className="py-6 flex items-center justify-center gap-2 text-[14px] text-[#636773]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Checking dependent records…</span>
            </div>
          ) : check && !check.can_delete ? (
            <div className="rounded-[14px] bg-[#FFF7E8] border border-[#F3DDA8] p-4 text-[13.5px] text-[#9A5B00] space-y-2">
              <div className="flex items-start gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Deletion blocked by existing records</span>
              </div>
              <p className="text-[13px] leading-relaxed">
                Subjects cannot be deleted while presentations, topic allocations, or completion records exist:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-[13px]">
                {check.blockers.map((b) => (
                  <li key={b}>{formatBlocker(b)}</li>
                ))}
              </ul>
            </div>
          ) : check?.can_delete ? (
            <p className="text-[14px] text-[#636773] leading-relaxed">
              No active submissions, recoverable versions, topic allocations, or completion records are linked to this subject. Deleting it is permanent and cannot be undone.
            </p>
          ) : null}
        </div>

        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <Button variant="outline" onClick={onClose} disabled={deleting}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={checking || !check?.can_delete}
            loading={deleting}
            onClick={handleConfirmDelete}
            leftIcon={<Trash2 className="h-4 w-4" />}
          >
            Delete Subject
          </Button>
        </div>
      </div>
    </div>
  );
}
