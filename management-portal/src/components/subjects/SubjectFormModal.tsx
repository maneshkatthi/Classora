import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { managementApi } from '@/lib/api';
import type { ManagementSubject } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { NoticeBanner } from '@/components/ui/NoticeBanner';

interface SubjectFormModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  subject?: ManagementSubject | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function validateSubjectName(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return 'Subject name is required.';
  if (trimmed.length > 150) return 'Subject name must be 150 characters or fewer.';
  return null;
}

export function SubjectFormModal({
  open,
  mode,
  subject,
  onClose,
  onSaved,
}: SubjectFormModalProps) {
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(mode === 'edit' && subject ? subject.name : '');
    setError(null);
    setSubmitting(false);
  }, [open, mode, subject]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateSubjectName(name);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    const trimmed = name.trim();
    if (mode === 'edit' && subject && trimmed === subject.name) {
      onClose();
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'add') {
        const res = await managementApi.createSubject(trimmed);
        onSaved(`Added subject "${res.subject.name}".`);
      } else if (subject) {
        const res = await managementApi.updateSubject(subject.id, {
          name: trimmed,
        });
        onSaved(`Renamed subject to "${res.subject.name}".`);
      }
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Unable to save subject.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#101014]/45 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="subject-form-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-[22px] bg-white border border-[#D6DBE5] shadow-[0_20px_50px_rgba(16,16,20,0.18)] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#636773]">
              Subject Directory
            </p>
            <h2
              id="subject-form-title"
              className="mt-0.5 font-editorial text-[24px] font-medium text-[#1D1D1F]"
            >
              {mode === 'add' ? 'Add Subject' : 'Edit Subject'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close dialog"
            className="p-1.5 rounded-full text-[#636773] hover:text-[#1D1D1F] hover:bg-[#EEF1F6] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2 text-[13.5px] text-[#636773]">
          {mode === 'add'
            ? 'Create a new seminar subject. Subject names must be unique (case-insensitive).'
            : `Rename "${subject?.name}". Subsequent downloads and ZIP backups will use the new name.`}
        </p>

        {error && (
          <NoticeBanner tone="danger" className="mt-4">
            {error}
          </NoticeBanner>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <label
              htmlFor="subject-name-input"
              className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5"
            >
              Subject Name
            </label>
            <input
              id="subject-name-input"
              type="text"
              autoFocus
              maxLength={150}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Digital Electronics"
              className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F4F6FA] border border-[#D6DBE5] focus:bg-white focus:border-[#6D28D9] text-[14.5px] text-[#1D1D1F] placeholder:text-[#868A96]"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
            <Button variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {mode === 'add' ? 'Add Subject' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
