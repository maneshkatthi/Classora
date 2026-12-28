import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { ApiRequestError, managementApi } from '@/lib/api';
import { formatIstDisplay } from '@/lib/format';
import type { ManagementSubject, TopicAllocationVersion } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { StatusBadge, type BadgeTone } from '@/components/ui/StatusBadge';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

interface TopicVersionsModalProps {
  subject: ManagementSubject | null;
  onClose: () => void;
  onChanged: () => void;
  onPreview: (info: {
    title: string;
    filename: string;
    format: string;
    url: string;
    downloadUrl: string;
  }) => void;
}

const STATUS_TONE: Record<string, BadgeTone> = {
  published: 'success',
  draft: 'warning',
  superseded: 'neutral',
  unpublished: 'neutral',
  removing: 'danger',
};

export function TopicVersionsModal({
  subject,
  onClose,
  onChanged,
  onPreview,
}: TopicVersionsModalProps) {
  const [versions, setVersions] = useState<TopicAllocationVersion[]>([]);
  const [loading, setLoading] = useState(false);
  const [missingEndpoint, setMissingEndpoint] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);

  const [publishTarget, setPublishTarget] = useState<TopicAllocationVersion | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<TopicAllocationVersion | null>(
    null
  );

  const loadVersions = useCallback(
    async (subjectId: string, signal?: AbortSignal) => {
      setLoading(true);
      setMissingEndpoint(false);
      setError(null);
      try {
        const res = await managementApi.getTopicAllocationVersions(
          subjectId,
          signal
        );
        setVersions(res.versions);
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        if (err instanceof ApiRequestError && err.status === 404) {
          setMissingEndpoint(true);
        } else {
          setError((err as Error).message || 'Unable to load version history.');
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!subject) return;
    const controller = new AbortController();
    loadVersions(subject.id, controller.signal);
    return () => controller.abort();
  }, [subject, loadVersions]);

  useEffect(() => {
    if (!subject) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !acting) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [subject, acting, onClose]);

  if (!subject) return null;

  const currentPublished = versions.find((v) => v.status === 'published') || null;

  const handleConfirmPublish = async () => {
    if (!publishTarget) return;
    setActing(true);
    setError(null);
    try {
      await managementApi.publishTopicAllocation(
        publishTarget.version_id,
        currentPublished?.version_id ?? null
      );
      setPublishTarget(null);
      await loadVersions(subject.id);
      onChanged();
    } catch (err) {
      setError((err as Error).message || 'Unable to publish allocation.');
      setPublishTarget(null);
    } finally {
      setActing(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setActing(true);
    setError(null);
    try {
      await managementApi.deleteTopicAllocationVersion(
        deleteTarget.version_id,
        true
      );
      setDeleteTarget(null);
      await loadVersions(subject.id);
      onChanged();
    } catch (err) {
      setError((err as Error).message || 'Unable to remove version.');
      setDeleteTarget(null);
    } finally {
      setActing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#101014]/45 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="topic-versions-title"
      onClick={() => {
        if (!acting) onClose();
      }}
    >
      <div
        className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-[24px] bg-white border border-[#D6DBE5] shadow-[0_24px_60px_rgba(16,16,20,0.2)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E5E9F2] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#636773]">
              Topic Allocation Version History
            </p>
            <h2
              id="topic-versions-title"
              className="mt-0.5 font-editorial text-[24px] font-medium text-[#1D1D1F] truncate"
            >
              {subject.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={acting}
            aria-label="Close version history"
            className="p-2 rounded-full text-[#636773] hover:text-[#1D1D1F] hover:bg-[#EEF1F6] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && <NoticeBanner tone="danger">{error}</NoticeBanner>}

          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-[14px] text-[#636773]">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              <span>Loading version history…</span>
            </div>
          ) : missingEndpoint ? (
            <NoticeBanner
              tone="warning"
              title="Management version-history endpoint pending"
            >
              <p>
                <code>GET /api/v1/management/subjects/:subjectId/topic-allocations</code>{' '}
                is not yet mounted on the backend server. Published allocations remain visible in the main directory via the public endpoint.
              </p>
            </NoticeBanner>
          ) : versions.length === 0 ? (
            <EmptyState
              title="No allocation versions"
              description="Upload a topic allocation file to create the first Draft version for this subject."
              actionLabel="Refresh"
              onAction={() => loadVersions(subject.id)}
            />
          ) : (
            <div className="space-y-3">
              {versions.map((v) => {
                const canPublish =
                  v.status === 'draft' ||
                  v.status === 'superseded' ||
                  v.status === 'unpublished';

                return (
                  <div
                    key={v.version_id}
                    className="rounded-[16px] border border-[#EEF1F6] bg-[#FAFBFD] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-code text-[12px] font-semibold text-[#636773]">
                          v{v.version_number}
                        </span>
                        <span className="text-[14px] font-medium text-[#1D1D1F] truncate">
                          {v.original_filename}
                        </span>
                        <StatusBadge tone={STATUS_TONE[v.status] || 'neutral'}>
                          {v.status}
                        </StatusBadge>
                        <StatusBadge tone="accent">{v.detected_format}</StatusBadge>
                      </div>
                      <p className="mt-1 text-[12px] text-[#636773]">
                        Uploaded {formatIstDisplay(v.created_at_ist)}
                        {v.published_at_ist
                          ? ` · Published ${formatIstDisplay(v.published_at_ist)}`
                          : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {v.download_url && (
                        <>
                          {v.detected_format === 'PDF' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                onPreview({
                                  title: subject.name,
                                  filename: v.original_filename,
                                  format: v.detected_format,
                                  url: v.preview_url || v.download_url!,
                                  downloadUrl: v.download_url!,
                                })
                              }
                              leftIcon={<Eye className="h-3.5 w-3.5" />}
                            >
                              Preview
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              const a = document.createElement('a');
                              a.href = v.download_url!;
                              a.download = v.original_filename;
                              document.body.appendChild(a);
                              a.click();
                              a.remove();
                            }}
                            leftIcon={<Download className="h-3.5 w-3.5" />}
                          >
                            Download
                          </Button>
                        </>
                      )}

                      {canPublish && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setPublishTarget(v)}
                          leftIcon={
                            v.status === 'draft' ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" />
                            )
                          }
                        >
                          {v.status === 'draft' ? 'Publish' : 'Republish'}
                        </Button>
                      )}

                      {v.status !== 'removing' && (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => setDeleteTarget(v)}
                          leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Publish / Republish Confirmation */}
      <ConfirmDialog
        open={Boolean(publishTarget)}
        title={
          publishTarget?.status === 'draft'
            ? 'Publish topic allocation?'
            : 'Republish previous version?'
        }
        description={
          publishTarget
            ? `Students will immediately be able to view and download "${publishTarget.original_filename}" for ${subject.name}.${
                currentPublished
                  ? ` The current published version (v${currentPublished.version_number}) will be marked superseded.`
                  : ''
              }`
            : ''
        }
        confirmLabel={
          publishTarget?.status === 'draft'
            ? 'Publish to Students'
            : 'Republish Version'
        }
        loading={acting}
        onConfirm={handleConfirmPublish}
        onCancel={() => setPublishTarget(null)}
      />

      {/* Remove Version Confirmation (Draft vs Published/Superseded rules) */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.status === 'draft'
            ? 'Remove draft allocation?'
            : `Remove ${deleteTarget?.status} allocation?`
        }
        description={
          deleteTarget?.status === 'draft'
            ? `Remove unpublished draft "${deleteTarget.original_filename}"? This will not affect any published version.`
            : `Removing "${deleteTarget?.original_filename}" (${deleteTarget?.status}) requires explicit confirmation and will permanently delete this version from history${
                deleteTarget?.status === 'published'
                  ? ' and remove student access to it'
                  : ''
              }.`
        }
        confirmLabel="Remove Version"
        destructive
        loading={acting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
