import React, { useState } from 'react';
import { Lock, Mail } from 'lucide-react';
import { managementApi, setStoredToken } from '@/lib/api';
import type { ManagementUser } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { BorderBeam } from '@/components/ui/border-beam';
import { NoticeBanner } from '@/components/ui/NoticeBanner';

interface LoginPageProps {
  onSuccess: (user: ManagementUser) => void;
}

export function LoginPage({ onSuccess }: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await managementApi.login(email.trim(), password);
      setStoredToken(res.access_token);
      onSuccess(res.user);
    } catch (err) {
      setError((err as Error).message || 'Sign in failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-dvh flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md workspace-surface relative overflow-hidden rounded-[28px] p-6 sm:p-8">
        <BorderBeam colorFrom="#6D28D9" colorTo="#EC4899" duration={14} borderWidth={1.5} />

        <div className="text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#636773]">
            Classora Management Portal
          </p>
          <h1 className="mt-2 font-editorial text-[32px] font-medium text-[#1D1D1F] leading-tight">
            CR & Admin Sign In
          </h1>
          <p className="mt-2 text-[14px] text-[#636773]">
            Sign in with your Class Representative or Administrator account to monitor submissions.
          </p>
        </div>

        {error && (
          <NoticeBanner tone="danger" className="mt-5">
            {error}
          </NoticeBanner>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="cr-email"
              className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5"
            >
              Email
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#868A96]"
                aria-hidden="true"
              />
              <input
                id="cr-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cr@college.edu"
                className="w-full min-h-[46px] pl-10 pr-4 rounded-[12px] bg-[#F4F6FA] border border-[#D6DBE5] focus:bg-white focus:border-[#6D28D9] text-[14px] text-[#1D1D1F] placeholder:text-[#868A96]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cr-password"
              className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#868A96]"
                aria-hidden="true"
              />
              <input
                id="cr-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full min-h-[46px] pl-10 pr-4 rounded-[12px] bg-[#F4F6FA] border border-[#D6DBE5] focus:bg-white focus:border-[#6D28D9] text-[14px] text-[#1D1D1F] placeholder:text-[#868A96]"
              />
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={loading}
            className="w-full mt-2"
          >
            Sign In to Dashboard
          </Button>
        </form>
      </div>
    </main>
  );
}
