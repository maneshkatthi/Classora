import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  BookX,
  FileX2,
  FolderX,
  History,
  PauseCircle,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
} from 'lucide-react';
import { managementApi } from '@/lib/api';
import { formatIstDisplay } from '@/lib/format';
import type {
  AdminActivityLogItem,
  AdminResetOperationDetail,
  AdminResetStatusPayload,
  AdminSettingsPayload,
  PublicSystemStatus,
} from '@/types/api';
import { Button } from '@/components/ui/Button';
import { BorderBeam } from '@/components/ui/border-beam';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { StatusBadge } from '@/components/ui/StatusBadge';
import {
  ResetConfirmationModal,
  type ResetOperationCardSpec,
} from '@/components/reset/ResetConfirmationModal';

const ORDINARY_OPERATIONS: Array<
  ResetOperationCardSpec & { scopeSummary: string; preservedSummary: string }
> = [
  {
    slug: 'submissions',
    title: 'Clear Student Submissions',
    purpose:
      'Remove student presentation submissions, completion records, ZIP exports, and associated stored files.',
    confirmationPhrase: 'CLEAR SUBMISSIONS',
    scopeSummary:
      'Deletes zip_export_items, zip_exports, presentation_completions, presentation_previews, submission_versions, submission_slots, presentation upload sessions, and presentation/preview/ZIP storage objects.',
    preservedSummary:
      'Preserves students, subjects, topic allocations, Admin/CR accounts, system settings, and audit history.',
  },
  {
    slug: 'topic-allocations',
    title: 'Clear Topic Allocations',
    purpose:
      'Remove topic allocation drafts, published versions, superseded versions, and associated stored files.',
    confirmationPhrase: 'CLEAR TOPICS',
    scopeSummary:
      'Deletes subject_topic_file_versions, subject_topic_files, topic upload sessions, and topic allocation storage objects.',
    preservedSummary:
      'Preserves subjects, students, student presentations, completions, ZIP exports, Admin/CR accounts, system settings, and audit history.',
  },
  {
    slug: 'subjects',
    title: 'Delete All Subjects',
    purpose:
      'Delete all subjects and dependent topic allocations, submissions, completions, and ZIP exports.',
    confirmationPhrase: 'DELETE ALL SUBJECTS',
    scopeSummary:
      'Deletes zip exports, completions, previews, submissions, topic allocations, upload sessions, subjects, and all class storage objects.',
    preservedSummary:
      'Preserves student records, Admin/CR accounts, system settings, and audit history.',
  },
];

const EMERGENCY_WIPE_OPERATION: ResetOperationCardSpec = {
  slug: 'full-wipe',
  title: 'Emergency Full System Wipe',
  purpose:
    'Execute the approved full-wipe operation to remove all subjects, topic allocations, student submissions, completions, ZIP exports, and associated storage objects.',
  confirmationPhrase: 'RESET CLASSORA',
  isEmergencyWipe: true,
};

type StatusLoad = 'loading' | 'ready';

export function AdminSystemResetPage() {
  const [statusLoad, setStatusLoad] = useState<StatusLoad>('loading');
  const [refreshing, setRefreshing] = useState(false);

  const [backendAvailable, setBackendAvailable] = useState<boolean | null>(null);
  const [settings, setSettings] = useState<AdminSettingsPayload | null>(null);
  const [publicStatus, setPublicStatus] = useState<PublicSystemStatus | null>(
    null
  );
  const [resetStatus, setResetStatus] =
    useState<AdminResetStatusPayload | null>(null);
  const [activeOperationDetail, setActiveOperationDetail] =
    useState<AdminResetOperationDetail | null>(null);
  const [retryingActive, setRetryingActive] = useState(false);
  const [recoveryFeedback, setRecoveryFeedback] = useState<{
    tone: 'success' | 'danger' | 'warning';
    message: string;
  } | null>(null);

  const [lastResetLog, setLastResetLog] = useState<AdminActivityLogItem | null>(
    null
  );
  const [lastResetStatus, setLastResetStatus] = useState<
    'loading' | 'found' | 'none' | 'unavailable'
  >('loading');

  const [selectedOperation, setSelectedOperation] =
    useState<ResetOperationCardSpec | null>(null);

  const loadSafetyStatus = useCallback(
    async (isRefresh = false, signal?: AbortSignal) => {
      if (isRefresh) setRefreshing(true);
      else setStatusLoad('loading');

      const [healthRes, settingsRes, publicRes, resetRes, resetLogsRes] =
        await Promise.allSettled([
          managementApi.getHealth(signal),
          managementApi.getAdminSettings(signal),
          managementApi.getPublicStatus(signal),
          managementApi.getAdminResetStatus(signal),
          managementApi.getAdminActivityLogs(
            { action: 'WIPE_COMPLETED', limit: 1 },
            signal
          ),
        ]);

      if (signal?.aborted) return;

      setBackendAvailable(healthRes.status === 'fulfilled');
      setSettings(settingsRes.status === 'fulfilled' ? settingsRes.value : null);
      setPublicStatus(publicRes.status === 'fulfilled' ? publicRes.value : null);

      const resolvedResetStatus =
        resetRes.status === 'fulfilled' ? resetRes.value : null;
      setResetStatus(resolvedResetStatus);

      if (resolvedResetStatus?.active_operation?.id) {
        try {
          const detail = await managementApi.getAdminResetOperation(
            resolvedResetStatus.active_operation.id,
            signal
          );
          if (!signal?.aborted) setActiveOperationDetail(detail);
        } catch {
          if (!signal?.aborted) setActiveOperationDetail(null);
        }
      } else {
        setActiveOperationDetail(null);
      }

      if (resetLogsRes.status === 'fulfilled') {
        const first = resetLogsRes.value.items?.[0] ?? null;
        setLastResetLog(first);
        setLastResetStatus(first ? 'found' : 'none');
      } else {
        setLastResetLog(null);
        setLastResetStatus('unavailable');
      }

      setStatusLoad('ready');
      setRefreshing(false);
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    loadSafetyStatus(false, controller.signal);
    return () => controller.abort();
  }, [loadSafetyStatus]);

  const handleRetryActiveStorage = async () => {
    const opId = resetStatus?.active_operation?.id;
    if (!opId || retryingActive) return;
    setRetryingActive(true);
    setRecoveryFeedback(null);
    try {
      const res = await managementApi.retryAdminResetStorage(opId);
      setRecoveryFeedback({
        tone: res.status === 'completed' ? 'success' : 'warning',
        message:
          res.status === 'completed'
            ? `Operation ${opId} completed storage cleanup and reopened the write gate.`
            : res.failure_message ||
              `Storage cleanup incomplete (${res.remaining_objects ?? '?'} remaining).`,
      });
      await loadSafetyStatus(true);
    } catch (err) {
      setRecoveryFeedback({
        tone: 'danger',
        message:
          (err as Error).message ||
          'Unable to retry storage cleanup. Inspect operation status.',
      });
    } finally {
      setRetryingActive(false);
    }
  };

  const resolvedGlobalPause: boolean | null =
    settings !== null
      ? settings.global_pause
      : publicStatus !== null
        ? publicStatus.global_pause
        : null;

  const executionEnabled = Boolean(
    resetStatus?.infrastructure_ready && resetStatus?.execution_enabled
  );
  const secretConfigured = Boolean(resetStatus?.secret_configured);
  const hasActiveOperation = Boolean(resetStatus?.active_operation);
  const gateOpen = resetStatus?.gate_mode === 'open';
  const canTriggerOperation =
    executionEnabled && secretConfigured && !hasActiveOperation && gateOpen;

  const operationIcons: Record<string, React.ReactNode> = {
    submissions: <FileX2 className="h-4 w-4 text-[#C92A2A]" />,
    'topic-allocations': <FolderX className="h-4 w-4 text-[#C92A2A]" />,
    subjects: <BookX className="h-4 w-4 text-[#C92A2A]" />,
  };

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-28 pb-16 space-y-6 overflow-x-hidden">
      {/* Header */}
      <section className="relative overflow-hidden rounded-[20px] border border-[#D6DBE5] bg-white/95 p-5 sm:p-6 shadow-sm">
        <BorderBeam size={180} duration={14} borderWidth={1.5} />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[#C92A2A]">
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Destructive Operations Control Center</span>
            </div>
            <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-tight text-[#1D1D1F]">
              System Reset
            </h1>
            <p className="text-[14px] text-[#6E6E73]">
              Manage destructive maintenance operations and emergency system
              resets.
            </p>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => loadSafetyStatus(true)}
            loading={refreshing}
            disabled={statusLoad === 'loading'}
            className="shrink-0 self-start sm:self-auto"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
            />
            <span>Refresh Status</span>
          </Button>
        </div>

        <div className="mt-4">
          <NoticeBanner tone="danger" title="Permanent Data Removal Warning">
            System reset operations are destructive and permanently remove
            targeted database records and stored files. Every operation requires
            a fresh backend preview, Admin backup attestation, Admin password
            reauthentication, the server destructive wipe secret, and an explicit
            confirmation phrase.
          </NoticeBanner>
        </div>
      </section>

      {/* System Safety Status */}
      <section
        aria-label="System safety status"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <SafetyCard
          title="Global Upload Pause"
          icon={<PauseCircle className="h-4 w-4 text-[#6D28D9]" />}
          loading={statusLoad === 'loading'}
          badge={
            resolvedGlobalPause === null ? (
              <StatusBadge tone="neutral">Unavailable</StatusBadge>
            ) : resolvedGlobalPause ? (
              <StatusBadge tone="warning">Paused</StatusBadge>
            ) : (
              <StatusBadge tone="success">Active</StatusBadge>
            )
          }
          detail={
            resolvedGlobalPause === null
              ? 'Unable to verify global pause state.'
              : resolvedGlobalPause
                ? 'Student uploads are currently paused.'
                : 'Student uploads are currently allowed.'
          }
        />

        <SafetyCard
          title="Backend Availability"
          icon={<Server className="h-4 w-4 text-[#059669]" />}
          loading={statusLoad === 'loading'}
          badge={
            backendAvailable === null ? (
              <StatusBadge tone="neutral">Unknown</StatusBadge>
            ) : backendAvailable ? (
              <StatusBadge tone="success">Operational</StatusBadge>
            ) : (
              <StatusBadge tone="danger">Unavailable</StatusBadge>
            )
          }
          detail={
            backendAvailable
              ? 'Core API is reachable.'
              : 'Core API health check failed.'
          }
        />

        <SafetyCard
          title="Reset Service"
          icon={<ShieldAlert className="h-4 w-4 text-[#C92A2A]" />}
          loading={statusLoad === 'loading'}
          badge={
            !resetStatus ? (
              <StatusBadge tone="neutral">Unavailable</StatusBadge>
            ) : !executionEnabled ? (
              <StatusBadge tone="warning">Disabled</StatusBadge>
            ) : !secretConfigured ? (
              <StatusBadge tone="warning">Secret Unset</StatusBadge>
            ) : hasActiveOperation ? (
              <StatusBadge tone="danger">Operation Active</StatusBadge>
            ) : (
              <StatusBadge tone="success">Ready</StatusBadge>
            )
          }
          detail={
            !resetStatus
              ? 'Unable to reach /api/v1/admin/reset/status.'
              : !secretConfigured
                ? 'Server DESTRUCTIVE_WIPE_SECRET is not configured.'
                : `Write gate: ${resetStatus.gate_mode}.`
          }
        />

        <SafetyCard
          title="Last Successful Reset"
          icon={<History className="h-4 w-4 text-[#6E6E73]" />}
          loading={statusLoad === 'loading'}
          badge={
            lastResetStatus === 'found' ? (
              <StatusBadge tone="neutral">Recorded</StatusBadge>
            ) : lastResetStatus === 'none' ? (
              <StatusBadge tone="neutral">None</StatusBadge>
            ) : (
              <StatusBadge tone="neutral">Unavailable</StatusBadge>
            )
          }
          detail={
            lastResetStatus === 'found' && lastResetLog
              ? `${formatIstDisplay(lastResetLog.occurred_at_ist)} by ${lastResetLog.actor_display_snapshot}`
              : resetStatus?.last_completed_operation
                ? `${resetStatus.last_completed_operation.operation_type} at ${resetStatus.last_completed_operation.finished_at_ist}`
                : lastResetStatus === 'none'
                  ? 'No successful reset recorded in audit logs.'
                  : 'Unable to retrieve reset history.'
          }
        />
      </section>

      {recoveryFeedback && (
        <NoticeBanner
          tone={recoveryFeedback.tone}
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRecoveryFeedback(null)}
            >
              Dismiss
            </Button>
          }
        >
          {recoveryFeedback.message}
        </NoticeBanner>
      )}

      {/* Active / Interrupted Operation Recovery Banner */}
      {resetStatus?.active_operation && (
        <section className="rounded-[18px] border-2 border-[#F3DDA8] bg-[#FFFDF7] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                  Active / Interrupted Operation:{' '}
                  {resetStatus.active_operation.operation_type}
                </h2>
                <StatusBadge tone="warning">
                  {resetStatus.active_operation.status}
                </StatusBadge>
                <StatusBadge tone="neutral">
                  Phase: {resetStatus.active_operation.phase}
                </StatusBadge>
              </div>
              <p className="text-[12px] font-mono text-[#6E6E73] break-all">
                Operation ID: {resetStatus.active_operation.id}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => loadSafetyStatus(true)}
                loading={refreshing}
              >
                Refresh Status
              </Button>
              {resetStatus.active_operation.point_of_no_return_at_ist && (
                <Button
                  variant="primary"
                  size="sm"
                  loading={retryingActive}
                  onClick={handleRetryActiveStorage}
                >
                  Resume Storage Cleanup
                </Button>
              )}
            </div>
          </div>

          {activeOperationDetail && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[12px]">
              <StatPill
                label="Total Objects"
                value={activeOperationDetail.item_counts.total}
              />
              <StatPill
                label="Deleted"
                value={activeOperationDetail.item_counts.deleted}
              />
              <StatPill
                label="Pending"
                value={activeOperationDetail.item_counts.pending}
              />
              <StatPill
                label="Deleting"
                value={activeOperationDetail.item_counts.deleting}
              />
              <StatPill
                label="Failed"
                value={activeOperationDetail.item_counts.failed}
              />
            </div>
          )}

          {resetStatus.active_operation.failure_message && (
            <p className="text-[13px] text-[#9A5B00]">
              {resetStatus.active_operation.failure_message}
            </p>
          )}
        </section>
      )}

      {resetStatus && !secretConfigured && (
        <NoticeBanner
          tone="warning"
          title="Destructive secret not configured on server"
        >
          <code>DESTRUCTIVE_WIPE_SECRET</code> is not configured in the backend
          environment. Destructive reset execution remains disabled until it is
          set.
        </NoticeBanner>
      )}

      {/* Ordinary Reset Operations (1-3) */}
      <section className="space-y-3">
        <h2 className="text-[15px] font-semibold text-[#1D1D1F]">
          Scoped Maintenance Resets
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {ORDINARY_OPERATIONS.map((op) => (
            <article
              key={op.slug}
              className="rounded-[18px] border border-[#D6DBE5] bg-white/95 p-5 shadow-sm flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#F5C2C2] bg-[#FFF0F0] shrink-0">
                    {operationIcons[op.slug]}
                  </div>
                  <StatusBadge tone={canTriggerOperation ? 'warning' : 'neutral'}>
                    {canTriggerOperation ? 'Admin Verified' : 'Blocked'}
                  </StatusBadge>
                </div>

                <div>
                  <h3 className="text-[16px] font-semibold text-[#1D1D1F]">
                    {op.title}
                  </h3>
                  <p className="mt-1 text-[13px] text-[#4B5563] leading-relaxed">
                    {op.purpose}
                  </p>
                </div>

                <div className="rounded-[10px] border border-[#E5EAF2] bg-[#FAFBFD] p-3 text-[12px] text-[#4B5563] space-y-1.5">
                  <p>{op.scopeSummary}</p>
                  <p className="text-[#6E6E73]">{op.preservedSummary}</p>
                </div>
              </div>

              <div className="pt-1">
                <Button
                  variant="destructive"
                  size="sm"
                  className="w-full"
                  disabled={!canTriggerOperation}
                  aria-disabled={!canTriggerOperation}
                  onClick={() => setSelectedOperation(op)}
                >
                  {canTriggerOperation
                    ? 'Preview & Configure Reset'
                    : hasActiveOperation
                      ? 'Blocked (Operation Active)'
                      : 'Unavailable'}
                </Button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Emergency Full System Wipe (4) — Visually Separated */}
      <section className="rounded-[20px] border-2 border-[#F5C2C2] bg-[#FFF9F9] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[#F5C2C2] bg-[#FFF0F0] shrink-0 mt-0.5">
              <AlertOctagon className="h-5 w-5 text-[#C92A2A]" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[18px] font-semibold text-[#1D1D1F]">
                  {EMERGENCY_WIPE_OPERATION.title}
                </h2>
                <StatusBadge tone="danger">
                  Most Destructive Operation
                </StatusBadge>
              </div>
              <p className="text-[14px] text-[#374151] leading-relaxed">
                {EMERGENCY_WIPE_OPERATION.purpose}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[13px]">
          <div className="rounded-[12px] border border-[#F5C2C2] bg-white p-3.5 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#C92A2A]">
              Preserved Data Scope
            </p>
            <p className="text-[#4B5563]">
              Preserves student records, Admin and CR accounts, authentication
              identities, audit history, and system settings.
            </p>
          </div>
          <div className="rounded-[12px] border border-[#E5EAF2] bg-white p-3.5 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73]">
              Post-Wipe Global Pause Policy
            </p>
            <p className="text-[#4B5563]">
              After Emergency Full System Wipe succeeds, global student uploads
              remain paused until explicitly resumed in{' '}
              <Link
                to="/admin/system"
                className="font-medium text-[#6D28D9] underline"
              >
                System Management
              </Link>
              .
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
          <p className="text-[12px] text-[#6E6E73]">
            Requires preview, backup attestation, Admin password, destructive
            secret, and typing{' '}
            <code className="rounded bg-[#FFF0F0] px-1.5 py-0.5 font-mono font-semibold text-[#C92A2A]">
              {EMERGENCY_WIPE_OPERATION.confirmationPhrase}
            </code>
            .
          </p>
          <Button
            variant="destructive"
            size="sm"
            disabled={!canTriggerOperation}
            aria-disabled={!canTriggerOperation}
            onClick={() => setSelectedOperation(EMERGENCY_WIPE_OPERATION)}
            className="shrink-0"
          >
            {canTriggerOperation
              ? 'Preview Emergency Full Wipe'
              : hasActiveOperation
                ? 'Blocked (Operation Active)'
                : 'Unavailable'}
          </Button>
        </div>
      </section>

      <ResetConfirmationModal
        open={Boolean(selectedOperation)}
        operation={selectedOperation}
        executionEnabled={executionEnabled}
        secretConfigured={secretConfigured}
        onCompletedOrChanged={() => loadSafetyStatus(true)}
        onClose={() => setSelectedOperation(null)}
      />
    </main>
  );
}

function SafetyCard({
  title,
  icon,
  loading,
  badge,
  detail,
}: {
  title: string;
  icon: React.ReactNode;
  loading: boolean;
  badge: React.ReactNode;
  detail: string;
}) {
  return (
    <div className="rounded-[16px] border border-[#D6DBE5] bg-white/95 p-4 shadow-sm space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold uppercase tracking-wide text-[#6E6E73]">
          {title}
        </span>
        {icon}
      </div>
      {loading ? (
        <div className="h-6 w-24 rounded bg-[#F2F4F8] animate-pulse" />
      ) : (
        <div>{badge}</div>
      )}
      <p className="text-[12px] text-[#6E6E73] leading-relaxed">{detail}</p>
    </div>
  );
}

function StatPill({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-[10px] border border-[#E5EAF2] bg-white px-3 py-2">
      <span className="block text-[11px] text-[#6E6E73]">{label}</span>
      <span className="font-mono text-[14px] font-semibold text-[#1D1D1F]">
        {value}
      </span>
    </div>
  );
}
