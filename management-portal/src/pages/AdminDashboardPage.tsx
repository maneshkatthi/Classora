import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  History,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  UserCog,
  Users,
} from 'lucide-react';
import { managementApi } from '@/lib/api';
import { useManagementData } from '@/context/ManagementDataContext';
import type {
  AdminUser,
  ManagementUser,
  PublicSystemStatus,
} from '@/types/api';
import {
  getPlatformNotices,
  getPlatformState,
  getPlatformStateDescription,
  getPlatformStateLabel,
  getPlatformStateTone,
  type PlatformState,
} from '@/lib/systemStatus';
import { Button } from '@/components/ui/Button';
import { BorderBeam } from '@/components/ui/border-beam';
import { StatusBadge, type BadgeTone } from '@/components/ui/StatusBadge';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { EmptyState } from '@/components/ui/EmptyState';

interface AdminDashboardPageProps {
  user: ManagementUser;
}

interface MetricCardProps {
  label: string;
  value: string;
  caption: string;
  icon: ReactNode;
  iconClassName: string;
  unavailable?: boolean;
}

function MetricCard({
  label,
  value,
  caption,
  icon,
  iconClassName,
  unavailable = false,
}: MetricCardProps) {
  return (
    <div className="rounded-[18px] bg-white border border-[#D6DBE5] p-5 min-w-0">
      <div className="flex items-center justify-between gap-2 text-[#636773]">
        <span className="text-[13px] font-medium">{label}</span>
        <span
          className={`h-8 w-8 rounded-[10px] inline-flex items-center justify-center shrink-0 ${iconClassName}`}
        >
          {icon}
        </span>
      </div>
      <p
        className={`mt-2 font-editorial text-[34px] font-medium leading-none ${
          unavailable ? 'text-[#868A96]' : 'text-[#1D1D1F]'
        }`}
      >
        {value}
      </p>
      <p className="mt-2 text-[12px] text-[#636773] leading-relaxed">
        {caption}
      </p>
    </div>
  );
}

interface StatusRowProps {
  label: string;
  value: string;
  tone: BadgeTone;
  detail: string;
}

function StatusRow({ label, value, tone, detail }: StatusRowProps) {
  return (
    <div className="py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-[#1D1D1F]">{label}</span>
        <StatusBadge tone={tone}>{value}</StatusBadge>
      </div>
      <p className="mt-1 text-[12px] text-[#636773] leading-relaxed break-words">
        {detail}
      </p>
    </div>
  );
}

const platformDotClass: Record<PlatformState, string> = {
  operational: 'bg-[#1D7A3C]',
  paused: 'bg-[#9A5B00]',
  degraded: 'bg-[#C92A2A]',
  unknown: 'bg-[#868A96]',
};

type HealthState = 'checking' | 'ok' | 'error';

export function AdminDashboardPage({ user }: AdminDashboardPageProps) {
  const navigate = useNavigate();
  const {
    students,
    subjects,
    hasLoadedStudents,
    hasLoadedSubjects,
    refreshingStudents,
    refreshingSubjects,
    studentsError,
    subjectsError,
    ensureStudents,
    ensureSubjects,
  } = useManagementData();

  const [accounts, setAccounts] = useState<AdminUser[] | null>(null);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState<string | null>(null);

  const [systemStatus, setSystemStatus] = useState<PublicSystemStatus | null>(
    null
  );
  const [systemStatusLoading, setSystemStatusLoading] = useState(true);
  const [systemStatusError, setSystemStatusError] = useState<string | null>(
    null
  );
  const [healthState, setHealthState] = useState<HealthState>('checking');

  const [refreshing, setRefreshing] = useState(false);

  const todayDisplay = useMemo(() => {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date());
  }, []);

  const loadAccounts = useCallback(async (signal?: AbortSignal) => {
    setAccountsLoading(true);
    setAccountsError(null);
    try {
      const response = await managementApi.getAdminUsers(signal);
      if (!signal?.aborted) setAccounts(response.users);
    } catch (err) {
      if (signal?.aborted) return;
      setAccounts(null);
      setAccountsError(
        (err as Error).message || 'Unable to load management accounts.'
      );
    } finally {
      if (!signal?.aborted) setAccountsLoading(false);
    }
  }, []);

  const loadSystemState = useCallback(async (signal?: AbortSignal) => {
    setSystemStatusLoading(true);
    setSystemStatusError(null);
    setHealthState('checking');

    const [statusResult, healthResult] = await Promise.allSettled([
      managementApi.getPublicStatus(signal),
      managementApi.getHealth(signal),
    ]);

    if (signal?.aborted) return;

    if (statusResult.status === 'fulfilled') {
      setSystemStatus(statusResult.value);
    } else {
      setSystemStatus(null);
      setSystemStatusError(
        (statusResult.reason as Error)?.message ||
          'Unable to load platform status.'
      );
    }

    setHealthState(healthResult.status === 'fulfilled' ? 'ok' : 'error');
    setSystemStatusLoading(false);
  }, []);

  useEffect(() => {
    ensureStudents(false);
    ensureSubjects(false);
  }, [ensureStudents, ensureSubjects]);

  useEffect(() => {
    const controller = new AbortController();
    loadAccounts(controller.signal);
    loadSystemState(controller.signal);
    return () => controller.abort();
  }, [loadAccounts, loadSystemState]);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([
        ensureStudents(true),
        ensureSubjects(true),
        loadAccounts(),
        loadSystemState(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [ensureStudents, ensureSubjects, loadAccounts, loadSystemState]);

  const studentsLoading = !hasLoadedStudents && !studentsError;
  const subjectsLoading = !hasLoadedSubjects && !subjectsError;

  const activeStudentCount = useMemo(
    () => students.filter((student) => student.is_active).length,
    [students]
  );
  const inactiveStudentCount = students.length - activeStudentCount;

  const crAccounts = useMemo(
    () => (accounts ? accounts.filter((account) => account.role === 'CR') : null),
    [accounts]
  );
  const adminAccounts = useMemo(
    () =>
      accounts
        ? accounts.filter((account) => account.role === 'ADMIN')
        : null,
    [accounts]
  );
  const activeCrCount =
    crAccounts?.filter((account) => account.is_active).length ?? 0;
  const activeAdminCount =
    adminAccounts?.filter((account) => account.is_active).length ?? 0;

  const platformState = useMemo(
    () =>
      getPlatformState(
        systemStatus,
        systemStatusError,
        healthState === 'checking' ? null : healthState === 'ok'
      ),
    [systemStatus, systemStatusError, healthState]
  );

  const platformNotices = useMemo(
    () => getPlatformNotices(systemStatus),
    [systemStatus]
  );

  const platformError =
    systemStatusError ||
    (healthState === 'error'
      ? 'The /health probe did not respond. Platform status may be incomplete.'
      : null);
  const metricsError = studentsError || subjectsError;
  const hasAlerts =
    platformNotices.length > 0 ||
    Boolean(accountsError) ||
    Boolean(metricsError) ||
    Boolean(platformError);

  const pauseValue = systemStatus
    ? systemStatus.global_pause
      ? 'Enabled'
      : 'Disabled'
    : 'Unknown';
  const pauseTone: BadgeTone = systemStatus
    ? systemStatus.global_pause
      ? 'warning'
      : 'success'
    : 'neutral';
  const pauseDetail = systemStatus
    ? systemStatus.global_pause
      ? 'Student uploads and replacements are blocked. Existing presentations remain viewable.'
      : 'Student uploads are currently allowed, subject to each subject upload setting.'
    : 'Pause state could not be loaded from /public/status.';

  const maintenanceValue = systemStatus
    ? systemStatus.maintenance_enabled
      ? 'Active'
      : 'Off'
    : 'Unknown';
  const maintenanceTone: BadgeTone = systemStatus
    ? systemStatus.maintenance_enabled
      ? 'warning'
      : 'neutral'
    : 'neutral';
  const maintenanceDetail = systemStatus
    ? systemStatus.maintenance_enabled
      ? systemStatus.maintenance_message?.trim() ||
        'Maintenance mode is enabled. No message was supplied.'
      : 'No maintenance notice is published.'
    : 'Maintenance state could not be loaded from /public/status.';

  const resetValue = systemStatus
    ? systemStatus.system_reset_in_progress
      ? 'In progress'
      : 'Not in progress'
    : 'Unknown';
  const resetTone: BadgeTone = systemStatus
    ? systemStatus.system_reset_in_progress
      ? 'danger'
      : 'success'
    : 'neutral';
  const resetDetail = systemStatus
    ? systemStatus.system_reset_in_progress
      ? 'The write gate is closed while reset operations run.'
      : 'The system write gate is not reporting an active reset.'
    : 'Reset state could not be loaded from /public/status.';

  const warningValue = systemStatus
    ? platformNotices.length === 0
      ? 'None'
      : `${platformNotices.length} active`
    : 'Unknown';
  const warningTone: BadgeTone = systemStatus
    ? platformNotices.length === 0
      ? 'success'
      : 'warning'
    : 'neutral';

  const quickActions = [
    {
      href: '/admin/users',
      title: 'Manage Users',
      description:
        'Create, update, enable, or disable CR and Admin accounts.',
      icon: <UserCog className="h-5 w-5" aria-hidden="true" />,
      iconClassName: 'bg-[#EEF5FD] text-[#0071E3]',
      hoverClassName: 'hover:border-[#0071E3]',
    },
    {
      href: '/admin/system',
      title: 'System Management',
      description:
        'Review pause, maintenance, and system settings coverage.',
      icon: <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />,
      iconClassName: 'bg-[#F3EEFF] text-[#6D28D9]',
      hoverClassName: 'hover:border-[#6D28D9]',
    },
    {
      href: '/admin/activity',
      title: 'Activity Logs',
      description:
        'Open the audit log workspace and review its API status.',
      icon: <ScrollText className="h-5 w-5" aria-hidden="true" />,
      iconClassName: 'bg-[#F4F6FA] text-[#1D1D1F]',
      hoverClassName: 'hover:border-[#1D1D1F]',
    },
    {
      href: '/admin/reset',
      title: 'Emergency Reset',
      description:
        'Review reset safeguards without triggering a destructive action.',
      icon: <ShieldAlert className="h-5 w-5" aria-hidden="true" />,
      iconClassName: 'bg-[#FFF0F0] text-[#C92A2A]',
      hoverClassName: 'hover:border-[#C92A2A]',
    },
  ];

  return (
    <main className="mx-auto max-w-6xl px-3 sm:px-6 pt-2 sm:pt-3 pb-24 lg:pb-16">
      <div className="workspace-surface relative overflow-hidden rounded-[28px] p-5 sm:p-8 space-y-8">
        <BorderBeam
          colorFrom="#6D28D9"
          colorTo="#EC4899"
          duration={14}
          borderWidth={1.5}
        />

        {/* A. Admin dashboard header */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#E5E9F2]">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-[#636773]">
              Platform Administration
            </p>
            <h1 className="mt-1 font-editorial text-[32px] sm:text-[38px] font-medium text-[#1D1D1F] leading-tight">
              Admin Dashboard
            </h1>
            <p className="mt-1.5 text-[15px] text-[#636773]">
              Monitor and manage your Classora platform.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full bg-[#F4F6FA] border border-[#D6DBE5] text-[13px] text-[#636773]">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              {todayDisplay}
            </span>

            <StatusBadge
              tone={getPlatformStateTone(platformState)}
              className="min-h-[32px] px-3"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${platformDotClass[platformState]}`}
                aria-hidden="true"
              />
              Platform {getPlatformStateLabel(platformState)}
            </StatusBadge>

            <span className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-full bg-white border border-[#D6DBE5] text-[13px] text-[#1D1D1F] max-w-full">
              <ShieldCheck
                className="h-3.5 w-3.5 text-[#6D28D9] shrink-0"
                aria-hidden="true"
              />
              <span className="truncate max-w-[150px]">
                {user.display_name}
              </span>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-[#F3EEFF] text-[#4C1D95] border border-[#DDD6FE]">
                ADMIN
              </span>
            </span>

            <Button
              variant="outline"
              size="sm"
              onClick={refreshAll}
              disabled={refreshing || refreshingStudents || refreshingSubjects}
              leftIcon={
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    refreshing || refreshingStudents || refreshingSubjects
                      ? 'animate-spin'
                      : ''
                  }`}
                />
              }
            >
              Refresh
            </Button>
          </div>
        </section>

        {/* B. Active alerts from real backend signals */}
        {hasAlerts && (
          <section aria-label="Active platform alerts" className="space-y-3">
            <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
              Active Alerts
            </h2>

            {platformNotices.map((notice) => (
              <NoticeBanner
                key={notice.key}
                tone={notice.tone}
                title={notice.title}
              >
                <div className="space-y-1.5">
                  <p>{notice.body}</p>
                  <Link
                    to={notice.href}
                    className="inline-flex items-center gap-1 text-[12.5px] font-medium underline underline-offset-2"
                  >
                    {notice.linkLabel}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </NoticeBanner>
            ))}

            {accountsError && (
              <NoticeBanner tone="warning" title="Account metrics unavailable">
                <div className="space-y-2">
                  <p>{accountsError}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => loadAccounts()}
                  >
                    Retry
                  </Button>
                </div>
              </NoticeBanner>
            )}

            {metricsError && (
              <NoticeBanner
                tone="danger"
                title="Some platform metrics could not be loaded"
              >
                <div className="space-y-2">
                  <p>{metricsError}</p>
                  <Button variant="outline" size="sm" onClick={refreshAll}>
                    Retry
                  </Button>
                </div>
              </NoticeBanner>
            )}

            {platformError && (
              <NoticeBanner
                tone="warning"
                title="Platform status partially unavailable"
              >
                <div className="space-y-2">
                  <p>{platformError}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => loadSystemState()}
                  >
                    Retry
                  </Button>
                </div>
              </NoticeBanner>
            )}
          </section>
        )}

        {/* C. Summary cards — real backend data only */}
        <section aria-label="Platform summary metrics">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Total Students"
              value={studentsLoading || studentsError ? '—' : String(activeStudentCount)}
              caption={
                studentsError
                  ? 'Backend unavailable'
                  : studentsLoading
                    ? 'Loading roster…'
                    : `${students.length} roster records · ${inactiveStudentCount} inactive`
              }
              icon={<Users className="h-4 w-4" aria-hidden="true" />}
              iconClassName="bg-[#EEF5FD] text-[#0071E3]"
              unavailable={Boolean(studentsError)}
            />

            <MetricCard
              label="Total Subjects"
              value={subjectsLoading || subjectsError ? '—' : String(subjects.length)}
              caption={
                subjectsError
                  ? 'Backend unavailable'
                  : subjectsLoading
                    ? 'Loading subjects…'
                    : 'Configured seminar subjects'
              }
              icon={<BookOpen className="h-4 w-4" aria-hidden="true" />}
              iconClassName="bg-[#F3EEFF] text-[#6D28D9]"
              unavailable={Boolean(subjectsError)}
            />

            <MetricCard
              label="CR Accounts"
              value={
                accountsLoading || accountsError || !crAccounts
                  ? '—'
                  : String(crAccounts.length)
              }
              caption={
                accountsError
                  ? 'Backend unavailable'
                  : accountsLoading || !crAccounts
                    ? 'Loading accounts…'
                    : `${activeCrCount} active · ${crAccounts.length} total`
              }
              icon={<UserCog className="h-4 w-4" aria-hidden="true" />}
              iconClassName="bg-[#F4F6FA] text-[#1D1D1F]"
              unavailable={Boolean(accountsError)}
            />

            <MetricCard
              label="Admin Accounts"
              value={
                accountsLoading || accountsError || !adminAccounts
                  ? '—'
                  : String(adminAccounts.length)
              }
              caption={
                accountsError
                  ? 'Backend unavailable'
                  : accountsLoading || !adminAccounts
                    ? 'Loading accounts…'
                    : `${activeAdminCount} active · ${adminAccounts.length} total`
              }
              icon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
              iconClassName="bg-[#EEF8F1] text-[#1D7A3C]"
              unavailable={Boolean(accountsError)}
            />
          </div>
        </section>

        {/* D. Recent activity + system status */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
          <section
            aria-label="Recent administrative activity"
            className="rounded-[20px] bg-white border border-[#D6DBE5] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EEF1F6]">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
                    Recent Administrative Activity
                  </h2>
                  <StatusBadge tone="neutral">API unavailable</StatusBadge>
                </div>
                <p className="text-[13px] text-[#636773]">
                  Latest audit events from the backend
                </p>
              </div>
              <Link
                to="/admin/activity"
                className="inline-flex items-center gap-1 text-[13px] font-medium text-[#0071E3] hover:underline"
              >
                Activity &amp; Audit Logs
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-4">
              <EmptyState
                icon={<History className="h-5 w-5" />}
                title="Audit log endpoint unavailable"
                description="The backend does not mount GET /api/v1/admin/activity-logs in this build. Recent administrative events are not displayed because A01 must not fabricate audit records."
                actionLabel="Open Activity Logs"
                onAction={() => navigate('/admin/activity')}
              />
            </div>
          </section>

          {/* E. Quick actions */}
          <section aria-label="Admin quick actions">
            <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F] mb-3">
              Quick Actions
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {quickActions.map((action) => (
                <Link
                  key={action.href}
                  to={action.href}
                  className={`group text-left rounded-[18px] bg-white border border-[#D6DBE5] p-5 transition-colors ${action.hoverClassName}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`h-10 w-10 rounded-[12px] inline-flex items-center justify-center shrink-0 ${action.iconClassName}`}
                    >
                      {action.icon}
                    </span>
                    <ArrowRight
                      className="h-4 w-4 text-[#868A96] group-hover:text-[#1D1D1F] transition-colors"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="mt-3.5 text-[15px] font-semibold text-[#1D1D1F]">
                    {action.title}
                  </h3>
                  <p className="mt-1 text-[13px] text-[#636773] leading-relaxed">
                    {action.description}
                  </p>
                </Link>
              ))}
            </div>
          </section>
          </div>

          <section
            aria-label="System status"
            className="rounded-[20px] bg-white border border-[#D6DBE5] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#EEF1F6]">
              <div>
                <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
                  System Status
                </h2>
                <p className="text-[13px] text-[#636773]">
                  Backend signals only
                </p>
              </div>
              <button
                type="button"
                onClick={() => loadSystemState()}
                disabled={systemStatusLoading}
                aria-label="Refresh system status"
                className="h-9 w-9 rounded-full hover:bg-[#F5F5F7] inline-flex items-center justify-center text-[#636773] transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <RefreshCw
                  className={`h-4 w-4 ${
                    systemStatusLoading ? 'animate-spin' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {systemStatusLoading && !systemStatus ? (
              <div className="mt-4 space-y-3" aria-live="polite">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-12 rounded-[10px] bg-[#F4F6FA] animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="mt-4 divide-y divide-[#EEF1F6]">
                <StatusRow
                  label="Platform"
                  value={getPlatformStateLabel(platformState)}
                  tone={getPlatformStateTone(platformState)}
                  detail={getPlatformStateDescription(platformState, systemStatus)}
                />
                <StatusRow
                  label="Global upload pause"
                  value={pauseValue}
                  tone={pauseTone}
                  detail={pauseDetail}
                />
                <StatusRow
                  label="Maintenance notice"
                  value={maintenanceValue}
                  tone={maintenanceTone}
                  detail={maintenanceDetail}
                />
                <StatusRow
                  label="System reset"
                  value={resetValue}
                  tone={resetTone}
                  detail={resetDetail}
                />
                <StatusRow
                  label="Auth"
                  value="Session verified"
                  tone="success"
                  detail="The current Admin session was validated by /auth/me. A 401 response clears the session immediately."
                />
                <StatusRow
                  label="Storage & uploads"
                  value="Not reported"
                  tone="neutral"
                  detail="No /api/v1/admin/health route is mounted in this build, so storage and upload-session health cannot be verified."
                />
                <StatusRow
                  label="Warnings"
                  value={warningValue}
                  tone={warningTone}
                  detail="Derived only from global pause, maintenance, and reset fields returned by /public/status."
                />
              </div>
            )}

            <div className="mt-4 rounded-[14px] border border-[#E5E9F2] bg-[#FAFBFD] p-4">
              <div className="flex items-start gap-2">
                <ShieldAlert
                  className="h-4 w-4 shrink-0 mt-0.5 text-[#9A5B00]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[#1D1D1F]">
                    Pause control is read-only in A01
                  </p>
                  <p className="mt-1 text-[12.5px] text-[#636773] leading-relaxed">
                    The current backend does not mount{' '}
                    <code className="font-mono-code text-[11.5px]">
                      PATCH /api/v1/admin/settings
                    </code>
                    , so this dashboard does not render a pause switch and never
                    blocks uploads locally. A future control must require
                    confirmation, explain the effect on student submissions, and
                    refresh backend state after saving.
                  </p>
                  <Link
                    to="/admin/system"
                    className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-medium text-[#0071E3] hover:underline"
                  >
                    Open System Management
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </div>

        <p className="text-[11.5px] text-[#868A96] leading-relaxed border-t border-[#E5E9F2] pt-4">
          Admin data is read from the existing management APIs. Missing audit,
          settings, and health contracts are documented in
          A01_ADMIN_DASHBOARD_API_GAPS.md rather than simulated in the UI.
        </p>
      </div>
    </main>
  );
}
