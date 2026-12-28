import { transfer } from '@/lib/transfer';
import React, { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, Trash2, Upload, X } from 'lucide-react';
import { managementApi } from '@/lib/api';
import { formatBytes } from '@/lib/format';
import { generateUuid } from '@/lib/utils';
import type { ManagementSubject } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { NoticeBanner } from '@/components/ui/NoticeBanner';

interface TopicUploadModalProps {
  open: boolean;
  subjects: ManagementSubject[];
  initialSubjectId?: string | null;
  onClose: () => void;
  onUploaded: (subjectName: string) => void;
}

const ALLOWED_EXTENSIONS = ['.pdf', '.xls', '.xlsx', '.doc', '.docx'];

function validateTopicFile(file: File): string | null {
  const lower = file.name.toLowerCase();
  if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return 'Unsupported format. Please upload a PDF, XLS, XLSX, DOC, or DOCX file.';
  }
  if (file.size > 25*1024*1024) return 'Please choose a file up to 25 MB.';
  if (file.size <= 0) {
    return 'The selected file is empty (0 bytes).';
  }
  return null;
}

export function TopicUploadModal({
  open,
  subjects,
  initialSubjectId,
  onClose,
  onUploaded,
}: TopicUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedSubjectId(
      initialSubjectId || (subjects.length > 0 ? subjects[0].id : '')
    );
    setFile(null);
    setDragging(false);
    setUploading(false);
    setProgressMsg(null);
    setError(null);
  }, [open, initialSubjectId, subjects]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !uploading) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, uploading, onClose]);

  if (!open) return null;

  const selectedSubject = subjects.find((s) => s.id === selectedSubjectId) || null;

  const handleSelectFile = (candidate: File) => {
    const err = validateTopicFile(candidate);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setFile(candidate);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) handleSelectFile(dropped);
  };

  const handleUploadDraft = async () => {
    if (!selectedSubject || !file) return;
    setUploading(true);
    setError(null);
    setProgressMsg('Creating topic allocation upload session…');

    try {
      const idempotencyKey = generateUuid();
      const session = await managementApi.createTopicUploadSession(
        selectedSubject.id,
        {
          original_filename: file.name,
          expected_size_bytes: file.size,
        },
        idempotencyKey
      );

      await transfer(session,file);
      onUploaded(selectedSubject.name);
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Unable to upload topic allocation draft.');
    } finally {
      setUploading(false);
      setProgressMsg(null);
    }
  };

  const ext = file ? file.name.split('.').pop()?.toUpperCase() || 'FILE' : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#101014]/45 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="topic-upload-title"
      onClick={() => {
        if (!uploading) onClose();
      }}
    >
      <div
        className="w-full max-w-xl rounded-[24px] bg-white border border-[#D6DBE5] shadow-[0_24px_60px_rgba(16,16,20,0.2)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E5E9F2] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#636773]">
              Saved as Private Draft · Not Published Automatically
            </p>
            <h2
              id="topic-upload-title"
              className="mt-0.5 font-editorial text-[24px] font-medium text-[#1D1D1F]"
            >
              Upload Topic Allocation
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            aria-label="Close upload modal"
            className="p-2 rounded-full text-[#636773] hover:text-[#1D1D1F] hover:bg-[#EEF1F6] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && <NoticeBanner tone="danger">{error}</NoticeBanner>}
          {progressMsg && <NoticeBanner tone="info">{progressMsg}</NoticeBanner>}

          {/* Step 1: Select Subject */}
          <div>
            <label
              htmlFor="topic-subject-select"
              className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5"
            >
              1. Select Subject
            </label>
            <select
              id="topic-subject-select"
              value={selectedSubjectId}
              disabled={uploading || subjects.length === 0}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F4F6FA] border border-[#D6DBE5] focus:bg-white focus:border-[#6D28D9] text-[14px] font-medium text-[#1D1D1F]"
            >
              {subjects.length === 0 ? (
                <option value="">No subjects available</option>
              ) : (
                subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Step 2: Select File */}
          <div>
            <p className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
              2. Select Allocation File (PDF, XLS, XLSX, DOC, DOCX)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.xls,.xlsx,.doc,.docx"
              onChange={(e) => {
                const chosen = e.target.files?.[0];
                e.target.value = '';
                if (chosen) handleSelectFile(chosen);
              }}
              className="sr-only"
            />

            {!file ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`rounded-[16px] border-2 border-dashed p-7 text-center transition-colors cursor-pointer ${
                  dragging
                    ? 'border-[#6D28D9] bg-[#F3EEFF]/60'
                    : 'border-[#D6DBE5] bg-[#FAFBFD] hover:border-[#6D28D9]'
                }`}
              >
                <Upload className="mx-auto h-7 w-7 text-[#6D28D9]" aria-hidden="true" />
                <p className="mt-2.5 text-[14px] font-medium text-[#1D1D1F]">
                  Drag & drop allocation file here, or click to browse
                </p>
                <p className="mt-1 text-[12.5px] text-[#636773]">
                  Original file is preserved unchanged and saved as a Draft.
                </p>
              </div>
            ) : (
              <div className="rounded-[14px] bg-[#F4F6FA] border border-[#D6DBE5] p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileSpreadsheet
                    className="h-5 w-5 text-[#6D28D9] shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-[14px] font-medium text-[#1D1D1F] truncate">
                        {file.name}
                      </p>
                      <StatusBadge tone="accent">{ext}</StatusBadge>
                    </div>
                    <p className="text-[12px] text-[#636773]">
                      {formatBytes(file.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setFile(null)}
                  aria-label="Remove selected file"
                  className="p-2 rounded-full text-[#C92A2A] hover:bg-[#FFF0F0] transition-colors cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#E5E9F2] flex flex-wrap items-center justify-end gap-2.5">
          <Button variant="outline" onClick={onClose} disabled={uploading}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!selectedSubject || !file}
            loading={uploading}
            onClick={handleUploadDraft}
          >
            Upload as Draft
          </Button>
        </div>
      </div>
    </div>
  );
}
