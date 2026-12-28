import { useCallback, useEffect, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  X,
  AlertCircle,
} from 'lucide-react';
import { ApiRequestError, studentApi } from '@/lib/api';
import { formatIstDisplay } from '@/lib/format';
import type { PublicSubject, TopicAllocationInfo } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface TopicAllocationModalProps {
  subject: PublicSubject | null;
  onClose: () => void;
}

export function TopicAllocationModal({
  subject,
  onClose,
}: TopicAllocationModalProps) {
  const [allocation, setAllocation] = useState<TopicAllocationInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAllocation = useCallback(
    async (subjectId: string, signal?: AbortSignal) => {
      setLoading(true);
      setNotFound(false);
      setError(null);
      setAllocation(null);

      try {
        const data = await studentApi.getTopicAllocation(subjectId, signal);
        setAllocation(data);
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        if (err instanceof ApiRequestError && err.status === 404) {
          setNotFound(true);
        } else {
          setError(
            (err as Error).message ||
              'Unable to load the published topic allocation.'
          );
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
    loadAllocation(subject.id, controller.signal);
    return () => controller.abort();
  }, [subject, loadAllocation]);

  useEffect(() => {
    if (!subject) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [subject, onClose]);

  if (!subject) return null;

  const handleDownload = () => {
    if (!allocation) return;
    const a = document.createElement('a');
    a.href = allocation.download_url;
    a.download = allocation.original_filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const isPdf = allocation?.detected_format?.toUpperCase() === 'PDF';

  return (
    <div
      className="motion-backdrop-enter fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#101014]/45 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="topic-modal-title"
      onClick={onClose}
    >
      <div
        className="motion-panel-enter w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-[24px] bg-white border border-[#D6DBE5] shadow-[0_24px_60px_rgba(16,16,20,0.2)] overflow-hidden"
        style={{ transformOrigin: 'center center' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E5E9F2] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#636773]">
              Published PPT Topic Allocation
            </p>
            <h2
              id="topic-modal-title"
              className="mt-0.5 font-editorial text-[22px] sm:text-[25px] font-medium text-[#1D1D1F] truncate"
            >
              {subject.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close topic allocation viewer"
            className="min-h-[40px] min-w-[40px] rounded-full text-[#636773] hover:text-[#1D1D1F] hover:bg-[#EEF1F6] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {loading ? (
            <div className="py-16 text-center">
              <div className="mx-auto h-8 w-8 rounded-full border-2 border-[#D6DBE5] border-t-[#1D1D1F] animate-spin" />
              <p className="mt-3 text-[14px] text-[#636773]">
                Loading published topic allocation…
              </p>
            </div>
          ) : notFound ? (
            <div className="rounded-[18px] bg-[#F4F6FA] border border-[#E5E9F2] px-6 py-12 text-center">
              <FileSpreadsheet
                className="mx-auto h-8 w-8 text-[#868A96]"
                aria-hidden="true"
              />
              <h3 className="mt-3 font-editorial text-[20px] font-medium text-[#1D1D1F]">
                No topic allocation published
              </h3>
              <p className="mt-1.5 mx-auto max-w-md text-[14px] text-[#636773]">
                Your CR has not published a PPT topic allocation file for{' '}
                <span className="font-medium text-[#1D1D1F]">{subject.name}</span>{' '}
                yet.
              </p>
            </div>
          ) : error ? (
            <div className="rounded-[18px] bg-[#FFF0F0] border border-[#F5C2C2] px-6 py-10 text-center">
              <AlertCircle
                className="mx-auto h-8 w-8 text-[#C92A2A]"
                aria-hidden="true"
              />
              <h3 className="mt-3 font-editorial text-[20px] font-medium text-[#1D1D1F]">
                Could not load topic allocation
              </h3>
              <p className="mt-1.5 text-[14px] text-[#C92A2A]">{error}</p>
              <div className="mt-5">
                <Button
                  variant="outline"
                  onClick={() => loadAllocation(subject.id)}
                  leftIcon={<RefreshCw className="h-4 w-4" />}
                >
                  Retry
                </Button>
              </div>
            </div>
          ) : allocation ? (
            <div className="space-y-4">
              {/* File metadata bar */}
              <div className="rounded-[16px] bg-[#F4F6FA] border border-[#E5E9F2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileText
                      className="h-4 w-4 text-[#1D1D1F] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-[14px] font-medium text-[#1D1D1F] truncate">
                      {allocation.original_filename}
                    </span>
                    <StatusBadge tone="accent">
                      {allocation.detected_format}
                    </StatusBadge>
                  </div>
                  {allocation.published_at_ist && (
                    <p className="mt-1 text-[12px] text-[#636773]">
                      Published {formatIstDisplay(allocation.published_at_ist)}
                    </p>
                  )}
                </div>

                <Button
                  variant="primary"
                  size="md"
                  onClick={handleDownload}
                  leftIcon={<Download className="h-4 w-4" />}
                >
                  Download Original File
                </Button>
              </div>

              {/* Preview area */}
              {isPdf ? (
                <div className="rounded-[16px] border border-[#D6DBE5] overflow-hidden bg-[#F4F6FA] h-[52vh] min-h-[340px]">
                  <iframe
                    src={allocation.preview_url || allocation.download_url}
                    title={allocation.original_filename}
                    className="w-full h-full border-0 bg-white"
                  />
                </div>
              ) : (
                <div className="rounded-[16px] border border-[#E5E9F2] bg-[#F4F6FA] px-6 py-10 text-center">
                  <FileSpreadsheet
                    className="mx-auto h-8 w-8 text-[#636773]"
                    aria-hidden="true"
                  />
                  <p className="mt-3 text-[15px] font-medium text-[#1D1D1F]">
                    Preview not available for {allocation.detected_format} files
                  </p>
                  <p className="mt-1 text-[13px] text-[#636773]">
                    Use <strong>Download Original File</strong> above to open this topic list on your device.
                  </p>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
