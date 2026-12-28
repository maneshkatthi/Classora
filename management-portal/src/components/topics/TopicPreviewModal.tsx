import { useEffect } from 'react';
import { Download, FileSpreadsheet, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface TopicPreviewModalProps {
  info: {
    title: string;
    filename: string;
    format: string;
    url: string;
    downloadUrl?: string;
    canEmbed?: boolean;
  } | null;
  onClose: () => void;
}

export function TopicPreviewModal({ info, onClose }: TopicPreviewModalProps) {
  useEffect(() => {
    if (!info) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [info, onClose]);

  if (!info) return null;

  const canEmbed = info.canEmbed ?? info.format.toUpperCase() === 'PDF';

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = info.downloadUrl || info.url;
    a.download = info.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#101014]/45 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="topic-preview-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-[24px] bg-white border border-[#D6DBE5] shadow-[0_24px_60px_rgba(16,16,20,0.2)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E5E9F2] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2
                id="topic-preview-title"
                className="font-editorial text-[22px] font-medium text-[#1D1D1F] truncate"
              >
                {info.title}
              </h2>
              <StatusBadge tone="accent">{info.format}</StatusBadge>
            </div>
            <p className="text-[13px] text-[#636773] truncate">{info.filename}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="primary"
              size="sm"
              onClick={handleDownload}
              leftIcon={<Download className="h-3.5 w-3.5" />}
            >
              Download Original
            </Button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-2 rounded-full text-[#636773] hover:text-[#1D1D1F] hover:bg-[#EEF1F6] transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {canEmbed ? (
            <div className="rounded-[16px] border border-[#D6DBE5] overflow-hidden bg-[#F4F6FA] h-[58vh] min-h-[360px]">
              <iframe
                src={info.url}
                title={info.filename}
                className="w-full h-full border-0 bg-white"
                allow="fullscreen"
              />
            </div>
          ) : (
            <div className="rounded-[16px] border border-[#E5E9F2] bg-[#F4F6FA] px-6 py-12 text-center">
              <FileSpreadsheet
                className="mx-auto h-8 w-8 text-[#636773]"
                aria-hidden="true"
              />
              <p className="mt-3 text-[15px] font-medium text-[#1D1D1F]">
                In-browser preview is only available for PDF files
              </p>
              <p className="mt-1 text-[13px] text-[#636773]">
                Use <strong>Download Original</strong> above to open this {info.format} file.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
