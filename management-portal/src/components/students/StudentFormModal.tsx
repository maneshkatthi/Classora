import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { managementApi } from '@/lib/api';
import type { ManagementStudent } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { NoticeBanner } from '@/components/ui/NoticeBanner';

interface StudentFormModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  student?: ManagementStudent | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function validateRollInput(raw: string): string | null {
  const normalized = raw.trim().toUpperCase();
  if (!normalized) return 'Roll number is required.';
  if (normalized.length > 32) return 'Roll number must be 32 characters or fewer.';
  if (/\s/.test(normalized)) return 'Roll number cannot contain spaces.';
  return null;
}

export function StudentFormModal({
  open,
  mode,
  student,
  onClose,
  onSaved,
}: StudentFormModalProps) {
  const [rollNumber, setRollNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setRollNumber(mode === 'edit' && student ? student.roll_number : '');
    setError(null);
    setSubmitting(false);
  }, [open, mode, student]);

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
    const validationErr = validateRollInput(rollNumber);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    const normalized = rollNumber.trim().toUpperCase();
    if (mode === 'edit' && student && normalized === student.roll_number) {
      onClose();
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'add') {
        const res = await managementApi.createStudent(normalized);
        onSaved(`Added student ${res.student.roll_number}.`);
      } else if (student) {
        const res = await managementApi.updateStudent(student.id, {
          roll_number: normalized,
        });
        onSaved(`Updated roll number to ${res.student.roll_number}.`);
      }
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Unable to save student.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#101014]/45 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-form-title"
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
              Class Roster
            </p>
            <h2
              id="student-form-title"
              className="mt-0.5 font-editorial text-[24px] font-medium text-[#1D1D1F]"
            >
              {mode === 'add' ? 'Add Student' : 'Edit Student'}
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
            ? 'Enter the student roll number. It will be normalized to uppercase automatically.'
            : `Update the roll number for ${student?.roll_number}.`}
        </p>

        {error && (
          <NoticeBanner tone="danger" className="mt-4">
            {error}
          </NoticeBanner>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <label
              htmlFor="student-roll-input"
              className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5"
            >
              Roll Number
            </label>
            <input
              id="student-roll-input"
              type="text"
              autoFocus
              maxLength={32}
              value={rollNumber}
              onChange={(e) => setRollNumber(e.target.value.toUpperCase())}
              placeholder="e.g. 23H91A04B2"
              className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F4F6FA] border border-[#D6DBE5] focus:bg-white focus:border-[#6D28D9] font-mono-code text-[15px] text-[#1D1D1F] placeholder:text-[#868A96]"
            />
            <p className="mt-1.5 text-[12px] text-[#636773]">
              1–32 characters, no spaces. Student names are not stored.
            </p>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
            <Button
              variant="outline"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {mode === 'add' ? 'Add Student' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
