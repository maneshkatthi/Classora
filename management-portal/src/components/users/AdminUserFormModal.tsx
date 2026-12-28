import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import { managementApi } from '@/lib/api';
import type { AdminUser, ManagementRole } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { NoticeBanner } from '@/components/ui/NoticeBanner';

interface AdminUserFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  account?: AdminUser | null;
  currentUserId: string;
  activeAdminCount: number;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AdminUserFormModal({
  open,
  mode,
  account,
  currentUserId,
  activeAdminCount,
  onClose,
  onSaved,
}: AdminUserFormModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<ManagementRole>('CR');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && account) {
      setDisplayName(account.display_name);
      setRole(account.role);
    } else {
      setDisplayName('');
      setEmail('');
      setPassword('');
      setRole('CR');
    }
    setShowPassword(false);
    setError(null);
    setSubmitting(false);
  }, [open, mode, account]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const isEditingSelf = mode === 'edit' && account?.id === currentUserId;
  const isLastActiveAdmin =
    mode === 'edit' &&
    account?.role === 'ADMIN' &&
    account?.is_active &&
    activeAdminCount <= 1;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setError('Display name is required.');
      return;
    }
    if (trimmedName.length > 120) {
      setError('Display name must be 120 characters or fewer.');
      return;
    }

    if (mode === 'create') {
      const trimmedEmail = email.trim();
      if (!trimmedEmail || !EMAIL_RE.test(trimmedEmail)) {
        setError('A valid email address is required.');
        return;
      }
      if (password.length < 8 || password.length > 128) {
        setError('Password must be between 8 and 128 characters.');
        return;
      }

      setSubmitting(true);
      setError(null);
      try {
        const res = await managementApi.createAdminUser({
          email: trimmedEmail,
          password,
          role,
          display_name: trimmedName,
        });
        setPassword('');
        onSaved(
          `Created ${res.user.role === 'ADMIN' ? 'Administrator' : 'Class Representative'} account "${res.user.display_name}".`
        );
        onClose();
      } catch (err) {
        setError((err as Error).message || 'Unable to create account.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!account) return;
    if ((isEditingSelf || isLastActiveAdmin) && role !== 'ADMIN') {
      setError('Cannot change role away from Administrator for this account.');
      return;
    }

    const payload: { display_name?: string; role?: ManagementRole } = {};
    if (trimmedName !== account.display_name) payload.display_name = trimmedName;
    if (role !== account.role) payload.role = role;

    if (Object.keys(payload).length === 0) {
      onClose();
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await managementApi.updateAdminUser(account.id, payload);
      onSaved(`Updated account "${res.user.display_name}".`);
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Unable to update account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#101014]/45 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-user-form-title"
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
              User Management
            </p>
            <h2
              id="admin-user-form-title"
              className="mt-0.5 font-editorial text-[24px] font-medium text-[#1D1D1F]"
            >
              {mode === 'create' ? 'Create Account' : 'Edit Account'}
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error ? <NoticeBanner tone="danger">{error}</NoticeBanner> : null}

          {mode === 'edit' && account ? (
            <div className="rounded-[12px] bg-[#F7F8FC] border border-[#E5E8F0] px-3.5 py-2.5 text-[12px] text-[#636773]">
              Account ID:{' '}
              <span className="font-mono text-[#1D1D1F]">{account.id}</span>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="admin-user-display-name"
              className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5"
            >
              Display Name
            </label>
            <input
              id="admin-user-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              disabled={submitting}
              maxLength={120}
              placeholder="e.g. Class Rep 1"
              className="w-full h-11 rounded-[12px] border border-[#D6DBE5] bg-white px-3.5 text-[14px] text-[#1D1D1F] placeholder:text-[#868A96] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
              required
            />
          </div>

          {mode === 'create' ? (
            <>
              <div>
                <label
                  htmlFor="admin-user-email"
                  className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="admin-user-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={submitting}
                  placeholder="cr@college.edu"
                  className="w-full h-11 rounded-[12px] border border-[#D6DBE5] bg-white px-3.5 text-[14px] text-[#1D1D1F] placeholder:text-[#868A96] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="admin-user-password"
                  className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5"
                >
                  Initial Password
                </label>
                <div className="relative">
                  <input
                    id="admin-user-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={submitting}
                    minLength={8}
                    maxLength={128}
                    placeholder="Minimum 8 characters"
                    className="w-full h-11 rounded-[12px] border border-[#D6DBE5] bg-white pl-3.5 pr-10 text-[14px] text-[#1D1D1F] placeholder:text-[#868A96] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#636773] hover:text-[#1D1D1F] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-[#636773]">
                  Share credentials securely. Passwords are never displayed again after creation.
                </p>
              </div>
            </>
          ) : null}

          <div>
            <label
              htmlFor="admin-user-role"
              className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5"
            >
              Role
            </label>
            <select
              id="admin-user-role"
              value={role}
              onChange={(e) => setRole(e.target.value as ManagementRole)}
              disabled={submitting || isEditingSelf || isLastActiveAdmin}
              className="w-full h-11 rounded-[12px] border border-[#D6DBE5] bg-white px-3.5 text-[14px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9] disabled:bg-[#F3F4F8] disabled:text-[#636773]"
            >
              <option value="CR">Class Representative (CR)</option>
              <option value="ADMIN">Administrator (ADMIN)</option>
            </select>
            {isEditingSelf || isLastActiveAdmin ? (
              <p className="mt-1 text-[11px] text-[#636773]">
                {isEditingSelf
                  ? 'You cannot change your own Administrator role.'
                  : 'At least one active Administrator account must remain.'}
              </p>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {mode === 'create' ? 'Create Account' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
