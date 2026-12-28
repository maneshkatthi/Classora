import { formatIstDisplay } from '@/lib/format';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  FolderKanban,
  NotebookTabs,
  RefreshCw,
  Users,
} from 'lucide-react';
import { managementApi } from '@/lib/api';
import { useManagementData } from '@/context/ManagementDataContext';
import type { SubjectReadinessRow } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { BorderBeam } from '@/components/ui/border-beam';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { EmptyState } from '@/components/ui/EmptyState';

interface DashboardPageProps {
  onPendingCountChange?: (count: number) => void;
}

interface SubmissionEntry {
  key: string;
  subjectId: string;
  subjectName: string;
  row: SubjectReadinessRow;
}

type SubjectFilter = 'all' | 'unlocked' | 'locked';

export function DashboardPage({ onPendingCountChange }: DashboardPageProps) {
  const navigate = useNavigate();
  const {
    students,
    subjects,
    readinessBySubject,
    hasLoadedStudents,
    hasLoadedSubjects,
    hasLoadedReadiness,
    refreshingDashboard,
    dashboardError: error,
    ensureDashboard,
  } = useManagementData();

  const [actionError, setActionError] = useState<string | null>(null);
  const [subjectFilter, setSubjectFilter] = useState<SubjectFilter>('all');

  const todayDisplay = useMemo(() => {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date());
  }, []);

  useEffect(() => {
    ensureDashboard(false);
  }, [ensureDashboard]);

  const entries = useMemo<SubmissionEntry[]>(() => {
    const combined: SubmissionEntry[] = [];
    for (const payload of Object.values(readinessBySubject)) {
      for (const row of payload.rows) {
        combined.push({
          key: `${payload.subject.id}:${row.student_id}`,
          subjectId: payload.subject.id,
          subjectName: payload.subject.name,
          row,
        });
      }
    }
    return combined;
  }, [readinessBySubject]);

  const loadingSummary = !hasLoadedStudents || !hasLoadedSubjects;
  const loadingReadiness = !hasLoadedReadiness;
  const loading = loadingSummary;

  // Compute real KPIs from backend APIs
  const totalStudents = useMemo(
    () => students.filter((s) => s.is_active).length,
    [students]
  );
  const activeSubjectsCount = subjects.length;

  const { submittedTotal, awaitingTotal, submittedPct, awaitingPct } = useMemo(() => {
    const subSum = subjects.reduce((acc, s) => acc + s.progress.submitted_count, 0);
    const awaitSum = entries.filter(e=>e.row.student_is_active && e.row.topic && !e.row.version_id).length;
    const denom = subSum + awaitSum;
    return {
      submittedTotal: subSum,
      awaitingTotal: awaitSum,
      submittedPct: denom > 0 ? Math.round((subSum / denom) * 100) : 0,
      awaitingPct: denom > 0 ? Math.round((awaitSum / denom) * 100) : 0,
    };
  }, [subjects,entries]);

  // Real pending attention list (active students with Pending or Problem status)
  const pendingEntries = useMemo(() => {
    return entries.filter(
      (e) => e.row.student_is_active && e.row.topic && !e.row.version_id
    );
  }, [entries]);

  useEffect(() => {
    onPendingCountChange?.(pendingEntries.length);
  }, [pendingEntries.length, onPendingCountChange]);

  // Real submitted/problem entries for Recent Submissions table
  const submittedEntries = useMemo(() => {
    return entries
      .filter(
        (e) =>
          e.row.student_is_active &&
          (e.row.submission_state === 'Submitted' ||
            e.row.submission_state === 'Problem') &&
          e.row.version_id
      )
      .slice(0, 8);
  }, [entries]);

  const filteredSubjects = useMemo(() => {
    if (subjectFilter === 'unlocked') {
      return subjects.filter((s) => s.student_uploads_enabled);
    }
    if (subjectFilter === 'locked') {
      return subjects.filter((s) => !s.student_uploads_enabled);
    }
    return subjects;
  }, [subjects, subjectFilter]);

  const handleDownload = async (versionId: string) => {
    setActionError(null);
    try {
      const { download_url, filename } =
        await managementApi.getPresentationDownload(versionId);
      const a = document.createElement('a');
      a.href = download_url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setActionError((err as Error).message || 'Unable to download presentation.');
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-3 sm:px-6 pt-2 sm:pt-3 pb-24 lg:pb-16">
      <div className="workspace-surface relative overflow-hidden rounded-[28px] p-5 sm:p-8 space-y-8">
        <BorderBeam
          colorFrom="#6D28D9"
          colorTo="#EC4899"
          duration={14}
          borderWidth={1.5}
        />

        {/* A. Dashboard Header */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#E5E9F2]">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-[#636773]">
              Class Representative Overview
            </p>
            <h1 className="mt-1 font-editorial text-[32px] sm:text-[38px] font-medium text-[#1D1D1F] leading-tight">
              Good afternoon, CR
            </h1>
            <p className="mt-1.5 text-[15px] text-[#636773]">
              Here&apos;s the latest submission activity across your class.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full bg-[#F4F6FA] border border-[#D6DBE5] text-[13px] font-medium text-[#1D1D1F]">
              Class Roster · Active Term
            </span>
            <span className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full bg-[#F4F6FA] border border-[#D6DBE5] text-[13px] text-[#636773]">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              {todayDisplay}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => ensureDashboard(true)}
              disabled={refreshingDashboard}
              leftIcon={
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshingDashboard ? 'animate-spin' : ''}`}
                />
              }
            >
              Refresh
            </Button>
          </div>
        </section>

        {error && (
          <NoticeBanner
            tone="danger"
            title="Unable to load dashboard"
            action={
              <Button variant="outline" size="sm" onClick={() => ensureDashboard(true)}>
                Retry
              </Button>
            }
          >
            {error}
          </NoticeBanner>
        )}

        {actionError && <NoticeBanner tone="danger">{actionError}</NoticeBanner>}

        {/* B. KPI Cards */}
        <section aria-label="Key submission metrics">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Total Students</span>
                <Users className="h-4 w-4 text-[#0071E3]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loading ? '—' : totalStudents}
              </p>
              <p className="mt-2 text-[12px] text-[#636773]">
                Active roster students
              </p>
            </div>

            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Submitted</span>
                <CheckCircle2 className="h-4 w-4 text-[#1D7A3C]" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <p className="font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                  {loading ? '—' : submittedTotal}
                </p>
                {!loading && (
                  <span className="text-[13px] font-medium text-[#1D7A3C]">
                    {submittedPct}%
                  </span>
                )}
              </div>
              <p className="mt-2 text-[12px] text-[#636773]">
                Across all active subjects
              </p>
            </div>

            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Awaiting Submission</span>
                <Clock className="h-4 w-4 text-[#9A5B00]" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <p className="font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                  {loading ? '—' : awaitingTotal}
                </p>
                {!loading && (
                  <span className="text-[13px] font-medium text-[#9A5B00]">
                    {awaitingPct}%
                  </span>
                )}
              </div>
              <p className="mt-2 text-[12px] text-[#636773]">
                Pending or needs re-upload
              </p>
            </div>

            <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5">
              <div className="flex items-center justify-between text-[#636773]">
                <span className="text-[13px] font-medium">Active Subjects</span>
                <BookOpen className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-editorial text-[34px] font-medium text-[#1D1D1F] leading-none">
                {loading ? '—' : activeSubjectsCount}
              </p>
              <p className="mt-2 text-[12px] text-[#636773]">
                Configured seminar subjects
              </p>
            </div>
          </div>
        </section>

        {/* D. Quick Actions */}
        <section aria-label="Quick actions">
          <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F] mb-3">
            Quick Actions
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => navigate('/topics')}
              className="group text-left rounded-[18px] bg-white border border-[#D6DBE5] hover:border-[#6D28D9] p-5 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="h-10 w-10 rounded-[12px] bg-[#F3EEFF] text-[#6D28D9] inline-flex items-center justify-center">
                  <NotebookTabs className="h-5 w-5" aria-hidden="true" />
                </span>
                <ArrowRight
                  className="h-4 w-4 text-[#868A96] group-hover:text-[#6D28D9] transition-colors"
                  aria-hidden="true"
                />
              </div>
              <h3 className="mt-3.5 text-[15px] font-semibold text-[#1D1D1F]">
                Upload Topic Allocation
              </h3>
              <p className="mt-1 text-[13px] text-[#636773]">
                Publish or update subject-wise PPT topic lists.
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/submissions')}
              className="group text-left rounded-[18px] bg-white border border-[#D6DBE5] hover:border-[#0071E3] p-5 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="h-10 w-10 rounded-[12px] bg-[#EEF5FD] text-[#0071E3] inline-flex items-center justify-center">
                  <FolderKanban className="h-5 w-5" aria-hidden="true" />
                </span>
                <ArrowRight
                  className="h-4 w-4 text-[#868A96] group-hover:text-[#0071E3] transition-colors"
                  aria-hidden="true"
                />
              </div>
              <h3 className="mt-3.5 text-[15px] font-semibold text-[#1D1D1F]">
                View All Submissions
              </h3>
              <p className="mt-1 text-[13px] text-[#636773]">
                Inspect files, download backups, or upload on behalf.
              </p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/students')}
              className="group text-left rounded-[18px] bg-white border border-[#D6DBE5] hover:border-[#1D1D1F] p-5 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="h-10 w-10 rounded-[12px] bg-[#F4F6FA] text-[#1D1D1F] inline-flex items-center justify-center">
                  <Users className="h-5 w-5" aria-hidden="true" />
                </span>
                <ArrowRight
                  className="h-4 w-4 text-[#868A96] group-hover:text-[#1D1D1F] transition-colors"
                  aria-hidden="true"
                />
              </div>
              <h3 className="mt-3.5 text-[15px] font-semibold text-[#1D1D1F]">
                Manage Students
              </h3>
              <p className="mt-1 text-[13px] text-[#636773]">
                Add roll numbers, import CSVs, or update roster status.
              </p>
            </button>
          </div>
        </section>

        {/* C. Submission Overview (by Subject) + F. Pending Attention */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Submission Overview by Subject */}
          <section
            aria-label="Submission overview by subject"
            className="lg:col-span-2 rounded-[20px] bg-white border border-[#D6DBE5] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EEF1F6]">
              <div>
                <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
                  Submission Overview
                </h2>
                <p className="text-[13px] text-[#636773]">
                  Subject-wise student presentation progress
                </p>
              </div>

              <select
                aria-label="Filter subjects by upload status"
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value as SubjectFilter)}
                className="min-h-[38px] px-3 rounded-[10px] bg-[#F4F6FA] border border-[#D6DBE5] text-[13px] font-medium text-[#1D1D1F]"
              >
                <option value="all">All Subjects</option>
                <option value="unlocked">Uploads Open</option>
                <option value="locked">Uploads Locked</option>
              </select>
            </div>

            <div className="mt-4 space-y-4">
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-14 rounded-[12px] bg-[#F4F6FA] animate-pulse"
                  />
                ))
              ) : filteredSubjects.length === 0 ? (
                <EmptyState
                  icon={<BookOpen className="h-5 w-5" />}
                  title="No subjects match this filter"
                  description="Create a subject in Subject Management or adjust the filter."
                />
              ) : (
                filteredSubjects.map((sub) => {
                  const total = sub.progress.total_active_students;
                  const submitted = sub.progress.submitted_count;
                  const pct = total > 0 ? Math.round((submitted / total) * 100) : 0;

                  return (
                    <div
                      key={sub.id}
                      className="rounded-[14px] border border-[#EEF1F6] bg-[#FAFBFD] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[15px] font-medium text-[#1D1D1F] truncate">
                            {sub.name}
                          </span>
                          {!sub.student_uploads_enabled && (
                            <StatusBadge tone="warning">Locked</StatusBadge>
                          )}
                        </div>
                        <div className="text-[13px] text-[#636773] font-mono-code">
                          <span className="font-medium text-[#1D1D1F]">
                            {submitted}
                          </span>
                          /{total} ({pct}%)
                        </div>
                      </div>

                      <div className="mt-2.5 h-2 w-full rounded-full bg-[#E5E9F2] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#6D28D9] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* F. Pending Attention */}
          <section
            aria-label="Pending attention"
            className="rounded-[20px] bg-white border border-[#D6DBE5] p-5 sm:p-6 flex flex-col"
          >
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#EEF1F6]">
              <div className="flex items-center gap-2">
                <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
                  Pending Attention
                </h2>
                <StatusBadge tone="warning">{pendingEntries.length}</StatusBadge>
              </div>
              <Link
                to="/readiness"
                className="text-[13px] font-medium text-[#0071E3] hover:underline"
              >
                View All
              </Link>
            </div>

            <div className="mt-4 flex-1 space-y-2.5">
              {loadingReadiness ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-12 rounded-[12px] bg-[#F4F6FA] animate-pulse"
                  />
                ))
              ) : pendingEntries.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="h-5 w-5 text-[#1D7A3C]" />}
                  title="All caught up"
                  description="Every active student has submitted across all subjects."
                />
              ) : (
                pendingEntries.slice(0, 6).map((item) => (
                  <div
                    key={item.key}
                    className="rounded-[12px] border border-[#EEF1F6] bg-[#FAFBFD] px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-mono-code text-[13.5px] font-medium text-[#1D1D1F]">
                        {item.row.roll_number}
                      </p>
                      <p className="text-[12px] text-[#636773] truncate">
                        {item.subjectName}
                      </p>
                    </div>
                    <StatusBadge
                      tone={
                        item.row.submission_state === 'Problem'
                          ? 'danger'
                          : 'neutral'
                      }
                    >
                      {item.row.submission_state === 'Problem'
                        ? 'Needs Re-upload'
                        : 'Not Submitted'}
                    </StatusBadge>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* E. Recent Submissions Table */}
        <section
          aria-label="Recent submissions"
          className="rounded-[20px] bg-white border border-[#D6DBE5] p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EEF1F6]">
            <div>
              <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
                Recent Submissions
              </h2>
              <p className="text-[13px] text-[#636773]">
                Active student presentations from subject readiness records
              </p>
            </div>
            <Link
              to="/submissions"
              className="inline-flex items-center gap-1 text-[13px] font-medium text-[#0071E3] hover:underline"
            >
              <span>View All Submissions</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {loadingReadiness ? (
            <div className="mt-4 space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-12 rounded-[10px] bg-[#F4F6FA] animate-pulse"
                />
              ))}
            </div>
          ) : submittedEntries.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="No submissions yet"
                description="Student presentation uploads will appear here as soon as they are committed."
              />
            </div>
          ) : (
            <>
              {/* Mobile (< 768px): Compact Submission Cards */}
              <div className="mt-4 space-y-3 md:hidden">
                {submittedEntries.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-[14px] border border-[#EEF1F6] bg-[#FAFBFD] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-code text-[14px] font-semibold text-[#1D1D1F]">
                        {item.row.roll_number}
                      </span>
                      <StatusBadge
                        tone={
                          item.row.submission_state === 'Submitted'
                            ? 'success'
                            : 'danger'
                        }
                      >
                        {item.row.submission_state === 'Submitted'
                          ? 'Submitted'
                          : 'Problem'}
                      </StatusBadge>
                    </div>
                    <div className="text-[13px] text-[#636773]">
                      <p className="font-medium text-[#1D1D1F]">
                        {item.subjectName}
                      </p>
                      <p className="truncate">{item.row.original_filename || '—'}</p>
                    </div>
                    {item.row.version_id && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => handleDownload(item.row.version_id!)}
                        leftIcon={<Download className="h-3.5 w-3.5" />}
                      >
                        Download
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              {/* Tablet & Desktop (>= 768px): Compact Table */}
              <div className="hidden md:block mt-4 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EEF1F6] text-[12px] font-semibold uppercase tracking-[0.06em] text-[#636773]">
                    <th className="py-2.5 pr-4">Roll Number</th>
                    <th className="py-2.5 pr-4">Subject</th>
                    <th className="py-2.5 pr-4">File Name</th>
                    <th className="py-2.5 pr-4">Submitted</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF1F6] text-[13.5px]">
                  {submittedEntries.map((item) => (
                    <tr key={item.key} className="hover:bg-[#FAFBFD]">
                      <td className="py-3 pr-4 font-mono-code font-medium text-[#1D1D1F] whitespace-nowrap">
                        {item.row.roll_number}
                      </td>
                      <td className="py-3 pr-4 text-[#1D1D1F] whitespace-nowrap">
                        {item.subjectName}
                      </td>
                      <td className="py-3 pr-4 text-[#636773] max-w-[240px] truncate">
                        {item.row.original_filename || '—'}
                      </td>
                      <td
                        className="py-3 pr-4 text-[#636773] whitespace-nowrap"
                      >
                        {formatIstDisplay(item.row.activated_at_ist)}
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <StatusBadge
                          tone={
                            item.row.submission_state === 'Submitted'
                              ? 'success'
                              : 'danger'
                          }
                        >
                          {item.row.submission_state === 'Submitted'
                            ? 'Submitted'
                            : 'Problem'}
                        </StatusBadge>
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        {item.row.version_id && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDownload(item.row.version_id!)}
                            leftIcon={<Download className="h-3.5 w-3.5" />}
                          >
                            Download
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
