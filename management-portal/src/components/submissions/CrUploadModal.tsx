import { transfer } from '@/lib/transfer';
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { FileText, Lock, Trash2, Upload, X } from 'lucide-react';
import { managementApi } from '@/lib/api';
import { formatBytes } from '@/lib/format';
import { generateUuid } from '@/lib/utils';
import type { ManagementStudent, ManagementSubject } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { NoticeBanner } from '@/components/ui/NoticeBanner';

interface CrUploadModalProps {
  open: boolean;
  students: ManagementStudent[];
  subjects: ManagementSubject[];
  onClose: () => void;
  onUploaded: (rollNumber: string, subjectName: string) => void;
}

const ALLOWED_EXTENSIONS = ['.pdf', '.ppt', '.pptx'];

function validatePresentationFile(file: File): string | null {
  const lower = file.name.toLowerCase();
  if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return 'Unsupported format. Please select a PDF, PPT, or PPTX file.';
  }
  if (file.size > 25*1024*1024) return 'Please choose a file up to 25 MB.';
  if (file.size <= 0) return 'Selected file is empty (0 bytes).';
  return null;
}

export function CrUploadModal({
  open,
  students,
  subjects,
  onClose,
  onUploaded,
}: CrUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeStudents = useMemo(
    () => students.filter((s) => s.is_active),
    [students]
  );

  const [studentSearch, setStudentSearch] = useState('');
  const [selectedRoll, setSelectedRoll] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStudentSearch('');
    setSelectedRoll(activeStudents[0]?.roll_number || '');
    setSelectedSubjectId(subjects[0]?.id || '');
    setFile(null);
    setDragging(false);
    setUploading(false);
    setProgressMsg(null);
    setError(null);
  }, [open, activeStudents, subjects]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !uploading) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, uploading, onClose]);

  if (!open) return null;

  const filteredStudents = activeStudents.filter((s) =>
    s.roll_number.includes(studentSearch.trim().toUpperCase())
  );
  const selectedSubject =
    subjects.find((s) => s.id === selectedSubjectId) || null;

  const handleFilePick = (candidate: File) => {
    const err = validatePresentationFile(candidate);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setFile(candidate);
  };

  const handleUpload = async () => {
    if (!selectedRoll || !selectedSubject || !file) return;
    setUploading(true);
    setError(null);
    setProgressMsg(`Uploading for ${selectedRoll}, ${selectedSubject.name}…`);

    try {
      const idempotencyKey = generateUuid();
      const session = await managementApi.createPresentationUploadSession(
        {
          purpose: 'PRESENTATION',
          roll_number: selectedRoll,
          subject_id: selectedSubject.id,
          original_filename: file.name,
          expected_size_bytes: file.size,
        },
        idempotencyKey
      );

      await transfer(session,file);
      onUploaded(selectedRoll, selectedSubject.name);
      onClose();
    } catch (err) {
      setError((err as Error).message || 'CR upload failed.');
    } finally {
      setUploading(false);
      setProgressMsg(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#101014]/45 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cr-upload-title"
      onClick={() => {
        if (!uploading) onClose();
      }}
    >
      <div
        className="w-full max-w-xl max-h-[90dvh] flex flex-col rounded-[24px] bg-white border border-[#D6DBE5] shadow-[0_24px_60px_rgba(16,16,20,0.2)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#E5E9F2] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#636773]">
              Upload on Behalf
            </p>
            <h2
              id="cr-upload-title"
              className="mt-0.5 font-editorial text-[24px] font-medium text-[#1D1D1F]"
            >
              CR Presentation Upload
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

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && <NoticeBanner tone="danger">{error}</NoticeBanner>}
          {progressMsg && <NoticeBanner tone="info">{progressMsg}</NoticeBanner>}

          {/* Step 1: Select Student */}
          <div>
            <label
              htmlFor="cr-student-search"
              className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5"
            >
              1. Select Active Student
            </label>
            <input
              id="cr-student-search"
              type="search"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Filter roll numbers…"
              className="w-full min-h-[40px] px-3 rounded-[10px] bg-[#F4F6FA] border border-[#D6DBE5] text-[13.5px] mb-2"
            />
            <select
              aria-label="Select student roll number"
              value={selectedRoll}
              disabled={uploading || filteredStudents.length === 0}
              onChange={(e) => setSelectedRoll(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F4F6FA] border border-[#D6DBE5] font-mono-code text-[14px] text-[#1D1D1F]"
            >
              {filteredStudents.length === 0 ? (
                <option value="">No matching active students</option>
              ) : (
                filteredStudents.map((s) => (
                  <option key={s.id} value={s.roll_number}>
                    {s.roll_number}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Step 2: Select Subject */}
          <div>
            <label
              htmlFor="cr-subject-select"
              className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5"
            >
              2. Select Subject
            </label>
            <select
              id="cr-subject-select"
              value={selectedSubjectId}
              disabled={uploading || subjects.length === 0}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F4F6FA] border border-[#D6DBE5] text-[14px] font-medium text-[#1D1D1F]"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                  {!sub.student_uploads_enabled ? ' (Student Uploads Locked)' : ''}
                </option>
              ))}
            </select>
            {selectedSubject && !selectedSubject.student_uploads_enabled && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] text-[#9A5B00]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Student uploads are locked for this subject (CR override requires backend CR upload auth).
              </p>
            )}
          </div>

          {/* Step 3: Select File */}
          <div>
            <p className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
              3. Select Presentation (PDF, PPT, PPTX)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.ppt,.pptx"
              onChange={(e) => {
                const chosen = e.target.files?.[0];
                e.target.value = '';
                if (chosen) handleFilePick(chosen);
              }}
              className="sr-only"
            />
            {!file ? (
              <div
                onDragOver={(e: DragEvent) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e: DragEvent) => {
                  e.preventDefault();
                  setDragging(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) handleFilePick(dropped);
                }}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`rounded-[16px] border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
                  dragging
                    ? 'border-[#6D28D9] bg-[#F3EEFF]/60'
                    : 'border-[#D6DBE5] bg-[#FAFBFD] hover:border-[#6D28D9]'
                }`}
              >
                <Upload className="mx-auto h-7 w-7 text-[#6D28D9]" aria-hidden="true" />
                <p className="mt-2 text-[14px] font-medium text-[#1D1D1F]">
                  Drag & drop presentation here, or click to browse
                </p>
              </div>
            ) : (
              <div className="rounded-[14px] bg-[#F4F6FA] border border-[#D6DBE5] p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="h-5 w-5 text-[#6D28D9] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-[#1D1D1F] truncate">
                      {file.name}
                    </p>
                    <p className="text-[12px] text-[#636773]">
                      {formatBytes(file.size)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge tone="accent">Ready</StatusBadge>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => setFile(null)}
                    aria-label="Remove file"
                    className="p-1.5 rounded-full text-[#C92A2A] hover:bg-[#FFF0F0] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#E5E9F2] flex flex-wrap justify-end gap-2.5">
          <Button variant="outline" onClick={onClose} disabled={uploading}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!selectedRoll || !selectedSubject || !file}
            loading={uploading}
            onClick={handleUpload}
          >
            Upload for {selectedRoll || 'Student'}
          </Button>
        </div>
      </div>
    </div>
  );
}
