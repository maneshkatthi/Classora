import { useEffect, useMemo, useState } from 'react';
import { Search, RefreshCw, ArrowRight, Users } from 'lucide-react';
import { studentApi } from '@/lib/api';
import type { PublicStudent, SystemStatus } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { BorderBeam } from '@/components/ui/border-beam';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { EmptyState } from '@/components/ui/EmptyState';

interface RollSelectionPageProps {
  systemStatus: SystemStatus | null;
  onSelectRoll: (rollNumber: string, id: string) => void;
}

export function RollSelectionPage({
  systemStatus,
  onSelectRoll,
}: RollSelectionPageProps) {
  const [students, setStudents] = useState<PublicStudent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const loadStudents = async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const data = await studentApi.getStudents(signal);
      setStudents(data.students);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setError((err as Error).message || 'Unable to load roll numbers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    loadStudents(controller.signal);
    return () => controller.abort();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    if (!q) return students;
    return students.filter((s) => s.roll_number.endsWith(q));
  }, [students, query]);

  return (
    <main className="motion-page-enter mx-auto max-w-4xl px-4 sm:px-6 pt-4 pb-16">
      <div className="workspace-surface relative overflow-hidden rounded-[28px] p-5 sm:p-8">
        <BorderBeam colorFrom="#6D28D9" colorTo="#EC4899" duration={14} borderWidth={1.5} />
      {/* System-wide notices */}
      {systemStatus?.system_reset_in_progress && (
        <NoticeBanner tone="danger" title="System reset in progress" className="mb-6">
          {systemStatus.student_message ||
            'The system is temporarily paused for maintenance.'}
        </NoticeBanner>
      )}
      {!systemStatus?.system_reset_in_progress &&
        (systemStatus?.maintenance_enabled || systemStatus?.global_pause) && (
          <NoticeBanner tone="warning" title="Notice" className="mb-6">
            {systemStatus.maintenance_message ||
              'Student uploads are temporarily paused. You can still view and download existing presentations.'}
          </NoticeBanner>
        )}

      <section className="max-w-2xl">
        <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-[#6E6E73]">
          Student Seminar Portal
        </p>
        <h1 className="mt-2 font-editorial text-[34px] sm:text-[42px] font-medium text-[#1D1D1F] leading-[1.12]">
          Select your roll number
        </h1>
        <p className="mt-3 text-[15px] text-[#6E6E73] leading-relaxed">
          Choose your roll number to upload, replace, or present your seminar slides on the classroom Smart Board. No password is required.
        </p>
      </section>

      {/* Search bar */}
      <div className="mt-8 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#86868B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search roll number (e.g. 23H91A04B2)"
            aria-label="Search roll number"
            className="w-full min-h-[48px] pl-10 pr-4 rounded-[14px] bg-[#F5F5F7] border border-transparent focus:bg-white focus:border-[#0071E3] text-[15px] text-[#1D1D1F] placeholder:text-[#86868B] transition-colors"
          />
        </div>
        <Button
          variant="outline"
          size="md"
          onClick={() => loadStudents()}
          disabled={loading}
          leftIcon={<RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />}
        >
          Refresh
        </Button>
      </div>

      {/* Content */}
      <div className="mt-8">
        {loading ? (
          <div
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3"
            aria-label="Loading roll numbers"
          >
            {Array.from({ length: 12 }).map((_, idx) => (
              <div
                key={idx}
                className="motion-skeleton h-[54px] rounded-[14px] bg-[#EEF1F6]"
              />
            ))}
          </div>
        ) : error ? (
          <NoticeBanner
            tone="danger"
            title="Could not load roll numbers"
            action={
              <Button variant="outline" size="sm" onClick={() => loadStudents()}>
                Retry
              </Button>
            }
          >
            {error}
          </NoticeBanner>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title={query ? 'No matching roll number' : 'No active roll numbers'}
            description={
              query
                ? `No active student roll number matched "${query.trim()}".`
                : 'The class roster has not been published yet. Please check with your CR.'
            }
            actionLabel={query ? 'Clear search' : undefined}
            onAction={query ? () => setQuery('') : undefined}
          />
        ) : (
          <div
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3"
            role="list"
            aria-label="Active student roll numbers"
          >
            {filtered.map((student) => (
              <button
                key={student.id}
                type="button"
                role="listitem"
                onClick={() => onSelectRoll(student.roll_number, student.id)}
                className="motion-card motion-card-interactive group min-h-[54px] px-4 rounded-[14px] bg-white border border-[#D2D2D7] hover:border-[#0071E3] hover:bg-[#F5F5F7]/60 active:bg-[#E8E8ED] flex items-center justify-between gap-2 cursor-pointer text-left"
              >
                <span className="font-mono-code text-[14px] font-medium text-[#1D1D1F] tracking-tight truncate">
                  {student.roll_number}
                </span>
                <ArrowRight
                  className="h-4 w-4 text-[#86868B] group-hover:text-[#0071E3] shrink-0 transition-colors"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        )}
      </div>
      </div>
    </main>
  );
}
