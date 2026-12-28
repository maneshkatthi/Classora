import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { managementApi } from '@/lib/api';
import { formatBytes } from '@/lib/format';
import type { CsvImportPreviewResponse } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { NoticeBanner } from '@/components/ui/NoticeBanner';

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (importedCount: number) => void;
}

type Step = 'upload' | 'preview' | 'result';

export function CsvImportModal({
  open,
  onClose,
  onImported,
}: CsvImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [step, setStep] = useState<Step>('upload');
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    size: number;
    text: string;
  } | null>(null);

  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [preview, setPreview] = useState<CsvImportPreviewResponse | null>(null);
  const [importedCount, setImportedCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep('upload');
    setDragging(false);
    setSelectedFile(null);
    setPreview(null);
    setImportedCount(null);
    setError(null);
    setLoadingPreview(false);
    setCommitting(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loadingPreview && !committing) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, loadingPreview, committing, onClose]);

  if (!open) return null;

  const processFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.txt')) {
      setError('Please upload a .csv file containing roll numbers.');
      return;
    }
    if (file.size === 0) {
      setError('The selected CSV file is empty.');
      return;
    }
    if (file.size > 500_000) {
      setError('CSV file exceeds the 500 KB limit.');
      return;
    }

    setError(null);
    const text = await file.text();
    setSelectedFile({ name: file.name, size: file.size, text });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) await processFile(file);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await processFile(file);
  };

  const handleRunPreview = async () => {
    if (!selectedFile) return;
    setLoadingPreview(true);
    setError(null);
    try {
      const res = await managementApi.previewStudentImport(selectedFile.text);
      setPreview(res);
      setStep('preview');
    } catch (err) {
      setError((err as Error).message || 'Unable to validate CSV file.');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!preview || preview.valid_new.length === 0) return;
    setCommitting(true);
    setError(null);
    try {
      const res = await managementApi.commitStudentImport(preview.valid_new);
      setImportedCount(res.imported_count);
      setStep('result');
      onImported(res.imported_count);
    } catch (err) {
      setError((err as Error).message || 'CSV import failed.');
    } finally {
      setCommitting(false);
    }
  };

  const totalRejectedOrSkipped = preview
    ? preview.invalid_rows.length +
      preview.duplicates_in_file.length +
      preview.already_existing.length
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#101014]/45 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-import-title"
      onClick={() => {
        if (!loadingPreview && !committing) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-[24px] bg-white border border-[#D6DBE5] shadow-[0_24px_60px_rgba(16,16,20,0.2)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E9F2] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#636773]">
              Bulk Roster Import · Step{' '}
              {step === 'upload' ? '1 of 3' : step === 'preview' ? '2 of 3' : '3 of 3'}
            </p>
            <h2
              id="csv-import-title"
              className="mt-0.5 font-editorial text-[24px] font-medium text-[#1D1D1F]"
            >
              Import Students via CSV
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loadingPreview || committing}
            aria-label="Close import modal"
            className="p-2 rounded-full text-[#636773] hover:text-[#1D1D1F] hover:bg-[#EEF1F6] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && <NoticeBanner tone="danger">{error}</NoticeBanner>}

          {step === 'upload' && (
            <>
              <p className="text-[14px] text-[#636773]">
                Upload a CSV file with one roll number per row (first column). Student names are not imported or stored.
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.txt,text/csv"
                onChange={handleFileChange}
                className="sr-only"
                aria-label="Choose CSV file"
              />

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
                className={`rounded-[18px] border-2 border-dashed p-8 text-center transition-colors cursor-pointer ${
                  dragging
                    ? 'border-[#6D28D9] bg-[#F3EEFF]/60'
                    : 'border-[#D6DBE5] bg-[#FAFBFD] hover:border-[#6D28D9]'
                }`}
              >
                <Upload
                  className="mx-auto h-8 w-8 text-[#6D28D9]"
                  aria-hidden="true"
                />
                <p className="mt-3 text-[15px] font-medium text-[#1D1D1F]">
                  Drag & drop your CSV file here, or click to browse
                </p>
                <p className="mt-1 text-[13px] text-[#636773]">
                  Supports .csv up to 500 KB (max 5,000 roll numbers)
                </p>
              </div>

              {selectedFile && (
                <div className="rounded-[14px] bg-[#F4F6FA] border border-[#D6DBE5] px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileSpreadsheet
                      className="h-5 w-5 text-[#6D28D9] shrink-0"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-[#1D1D1F] truncate">
                        {selectedFile.name}
                      </p>
                      <p className="text-[12px] text-[#636773]">
                        {formatBytes(selectedFile.size)}
                      </p>
                    </div>
                  </div>
                  <StatusBadge tone="accent">Selected</StatusBadge>
                </div>
              )}
            </>
          )}

          {step === 'preview' && preview && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-[14px] bg-[#EEF8F1] border border-[#CBEAD4] p-3.5">
                  <p className="text-[12px] font-medium text-[#1D7A3C]">
                    Ready to Import
                  </p>
                  <p className="mt-1 font-editorial text-[26px] font-medium text-[#1D1D1F]">
                    {preview.valid_new.length}
                  </p>
                </div>
                <div className="rounded-[14px] bg-[#F4F6FA] border border-[#D6DBE5] p-3.5">
                  <p className="text-[12px] font-medium text-[#636773]">
                    Already Existing
                  </p>
                  <p className="mt-1 font-editorial text-[26px] font-medium text-[#1D1D1F]">
                    {preview.already_existing.length}
                  </p>
                </div>
                <div className="rounded-[14px] bg-[#FFF7E8] border border-[#F3DDA8] p-3.5">
                  <p className="text-[12px] font-medium text-[#9A5B00]">
                    Duplicates in File
                  </p>
                  <p className="mt-1 font-editorial text-[26px] font-medium text-[#1D1D1F]">
                    {preview.duplicates_in_file.length}
                  </p>
                </div>
                <div className="rounded-[14px] bg-[#FFF0F0] border border-[#F5C2C2] p-3.5">
                  <p className="text-[12px] font-medium text-[#C92A2A]">
                    Invalid Rows
                  </p>
                  <p className="mt-1 font-editorial text-[26px] font-medium text-[#1D1D1F]">
                    {preview.invalid_rows.length}
                  </p>
                </div>
              </div>

              {preview.valid_new.length > 0 && (
                <div>
                  <h3 className="text-[13px] font-semibold text-[#1D1D1F] mb-2">
                    Valid Roll Numbers Ready to Import ({preview.valid_new.length})
                  </h3>
                  <div className="max-h-36 overflow-y-auto rounded-[12px] border border-[#E5E9F2] bg-[#FAFBFD] p-3 flex flex-wrap gap-1.5">
                    {preview.valid_new.map((rn) => (
                      <span
                        key={rn}
                        className="px-2.5 py-1 rounded-full bg-white border border-[#D6DBE5] font-mono-code text-[12px] text-[#1D1D1F]"
                      >
                        {rn}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {preview.invalid_rows.length > 0 && (
                <div>
                  <h3 className="text-[13px] font-semibold text-[#C92A2A] mb-2">
                    Invalid Rows ({preview.invalid_rows.length})
                  </h3>
                  <div className="max-h-36 overflow-y-auto rounded-[12px] border border-[#F5C2C2] bg-[#FFF0F0]/50 divide-y divide-[#F5C2C2] text-[13px]">
                    {preview.invalid_rows.map((r) => (
                      <div
                        key={`${r.row}-${r.value}`}
                        className="px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <span className="font-mono-code text-[#1D1D1F]">
                          Row {r.row}: &ldquo;{r.value}&rdquo;
                        </span>
                        <span className="text-[#C92A2A]">{r.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(preview.already_existing.length > 0 ||
                preview.duplicates_in_file.length > 0) && (
                <div className="rounded-[12px] bg-[#FFF7E8] border border-[#F3DDA8] p-3.5 text-[13px] text-[#9A5B00] flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    {preview.already_existing.length > 0 && (
                      <p>
                        <strong>Already in roster:</strong>{' '}
                        {preview.already_existing.slice(0, 8).join(', ')}
                        {preview.already_existing.length > 8
                          ? ` (+${preview.already_existing.length - 8} more)`
                          : ''}
                      </p>
                    )}
                    {preview.duplicates_in_file.length > 0 && (
                      <p className="mt-1">
                        <strong>Duplicates in CSV:</strong>{' '}
                        {preview.duplicates_in_file.slice(0, 8).join(', ')}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {step === 'result' && (
            <div className="py-6 text-center space-y-3">
              <CheckCircle2
                className="mx-auto h-10 w-10 text-[#1D7A3C]"
                aria-hidden="true"
              />
              <h3 className="font-editorial text-[24px] font-medium text-[#1D1D1F]">
                CSV Import Complete
              </h3>
              <p className="text-[14px] text-[#636773]">
                Successfully imported{' '}
                <strong className="text-[#1D1D1F]">{importedCount ?? 0}</strong>{' '}
                student roll number{importedCount === 1 ? '' : 's'}.
                {totalRejectedOrSkipped > 0
                  ? ` ${totalRejectedOrSkipped} duplicate, existing, or invalid entries were excluded.`
                  : ''}
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#E5E9F2] flex flex-wrap items-center justify-end gap-2.5">
          {step === 'upload' && (
            <>
              <Button variant="outline" onClick={onClose} disabled={loadingPreview}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={!selectedFile}
                loading={loadingPreview}
                onClick={handleRunPreview}
              >
                Preview & Validate
              </Button>
            </>
          )}

          {step === 'preview' && preview && (
            <>
              <Button
                variant="outline"
                onClick={() => setStep('upload')}
                disabled={committing}
              >
                Back
              </Button>
              <Button variant="outline" onClick={onClose} disabled={committing}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={preview.valid_new.length === 0}
                loading={committing}
                onClick={handleConfirmImport}
              >
                Confirm Import ({preview.valid_new.length})
              </Button>
            </>
          )}

          {step === 'result' && (
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
