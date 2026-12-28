import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Database,
  HardDrive,
  History,
  Info,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  UploadCloud,
} from 'lucide-react';
import { ApiRequestError, managementApi } from '@/lib/api';
import { formatIstDisplay } from '@/lib/format';
import {
  getPlatformState,
  getPlatformStateDescription,
  getPlatformStateLabel,
  getPlatformStateTone,
} from '@/lib/systemStatus';
import type {
  AdminActivityLogItem,
  AdminHealthPayload,
  AdminSettingsPayload,
  PublicSystemStatus,
} from '@/types/api';
import { Button } from '@/components/ui/Button';
import { BorderBeam } from '@/components/ui/border-beam';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { NoticeBanner } from '@/components/ui/NoticeBanner';
import { StatusBadge } from '@/components/ui/StatusBadge';

type EndpointAvailability = 'loading' | 'available' | 'unimplemented' | 'error';

export function AdminSystemPage() {
  const [publicStatus, setPublicStatus] = useState<PublicSystemStatus | null>(null);
  const [publicStatusError, setPublicStatusError] = useState<string | null>(null);
  const [healthOk, setHealthOk] = useState<boolean | null>(null);
  const [lastCheckedIso, setLastCheckedIso] = useState<string | null>(null);

  const [settings, setSettings] = useState<AdminSettingsPayload | null>(null);
  const [settingsAvailability, setSettingsAvailability] =
    useState<EndpointAvailability>('loading');
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [adminHealth, setAdminHealth] = useState<AdminHealthPayload | null>(null);
  const [adminHealthAvailability, setAdminHealthAvailability] =
    useState<EndpointAvailability>('loading');
  const [adminHealthError, setAdminHealthError] = useState<string | null>(null);

  const [historyItems, setHistoryItems] = useState<AdminActivityLogItem[]>([]);
  const [historyAvailability, setHistoryAvailability] =
    useState<EndpointAvailability>('loading');
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  // Maintenance form state
  const [maintenanceEnabled, setMaintenanceEnabled] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [maintenanceConfirmOpen, setMaintenanceConfirmOpen] = useState(false);
  const [savingMaintenance, setSavingMaintenance] = useState(false);

  // Global pause confirmation state
  const [pauseDialogAction, setPauseDialogAction] = useState<'pause' | 'resume' | null>(
    null
  );
  const [togglingPause, setTogglingPause] = useState(false);

  const loadAll = useCallback(async (isRefresh = false, signal?: AbortSignal) => {
    if (isRefresh) setRefreshing(true);

    const [pubRes, healthRes, settingsRes, adminHealthRes, logsRes] =
      await Promise.allSettled([
        managementApi.getPublicStatus(signal),
        managementApi.getHealth(signal),
        managementApi.getAdminSettings(signal),
        managementApi.getAdminHealth(signal),
        managementApi.getAdminActivityLogs({ limit: 8 }, signal),
      ]);

    if (signal?.aborted) return;

    setLastCheckedIso(new Date().toISOString());

    if (pubRes.status === 'fulfilled') {
      setPublicStatus(pubRes.value);
      setPublicStatusError(null);
    } else {
      setPublicStatus(null);
      setPublicStatusError(
        (pubRes.reason as Error)?.message || 'Unable to load public system status.'
      );
    }

    setHealthOk(healthRes.status === 'fulfilled');

    if (settingsRes.status === 'fulfilled') {
      setSettings(settingsRes.value);
      setSettingsAvailability('available');
      setSettingsError(null);
      setMaintenanceEnabled(Boolean(settingsRes.value.maintenance_enabled));
      setMaintenanceMessage(settingsRes.value.maintenance_message || '');
    } else {
      setSettings(null);
      const err = settingsRes.reason;
      if (err instanceof ApiRequestError && err.status === 404) {
        setSettingsAvailability('unimplemented');
        setSettingsError(null);
      } else {
        setSettingsAvailability('error');
        setSettingsError((err as Error)?.message || 'Unable to load admin settings.');
      }
      // Mirror read-only values from publicStatus if available
      if (pubRes.status === 'fulfilled') {
        setMaintenanceEnabled(Boolean(pubRes.value.maintenance_enabled));
        setMaintenanceMessage(pubRes.value.maintenance_message || '');
      }
    }

    if (adminHealthRes.status === 'fulfilled') {
      setAdminHealth(adminHealthRes.value);
      setAdminHealthAvailability('available');
      setAdminHealthError(null);
    } else {
      setAdminHealth(null);
      const err = adminHealthRes.reason;
      if (err instanceof ApiRequestError && err.status === 404) {
        setAdminHealthAvailability('unimplemented');
        setAdminHealthError(null);
      } else {
        setAdminHealthAvailability('error');
        setAdminHealthError((err as Error)?.message || 'Unable to load admin health.');
      }
    }

    if (logsRes.status === 'fulfilled') {
      const configActions = new Set([
        'GLOBAL_PAUSE_ENABLED',
        'GLOBAL_PAUSE_DISABLED',
        'MAINTENANCE_ENABLED',
        'MAINTENANCE_DISABLED',
      ]);
      setHistoryItems(
        (logsRes.value.items || []).filter((item) => configActions.has(item.action))
      );
      setHistoryAvailability('available');
      setHistoryError(null);
    } else {
      setHistoryItems([]);
      const err = logsRes.reason;
      if (err instanceof ApiRequestError && err.status === 404) {
        setHistoryAvailability('unimplemented');
        setHistoryError(null);
      } else {
        setHistoryAvailability('error');
        setHistoryError((err as Error)?.message || 'Unable to load configuration history.');
      }
    }

    setRefreshing(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadAll(false, controller.signal);
    return () => controller.abort();
  }, [loadAll]);

  const platformState = useMemo(
    () => getPlatformState(publicStatus, publicStatusError, healthOk),
    [publicStatus, publicStatusError, healthOk]
  );

  const effectiveGlobalPause =
    settings?.global_pause ?? publicStatus?.global_pause ?? null;

  const isResetActive = Boolean(publicStatus?.system_reset_in_progress);
  const canMutateSettings =
    settingsAvailability === 'available' && !isResetActive;

  const handleConfirmPauseToggle = async () => {
    if (!pauseDialogAction || togglingPause || !canMutateSettings) return;
    setTogglingPause(true);
    setFeedback(null);
    const nextPause = pauseDialogAction === 'pause';
    try {
      await managementApi.updateAdminSettings({ global_pause: nextPause });
      setFeedback({
        tone: 'success',
        message: nextPause
          ? 'Global upload pause enabled. Student uploads and replacements are now blocked across all subjects.'
          : 'Global upload pause disabled. Student uploads have resumed according to each subject lock.',
      });
      setPauseDialogAction(null);
      await loadAll(true);
    } catch (err) {
      setFeedback({
        tone: 'danger',
        message: (err as Error).message || 'Unable to update global pause state.',
      });
      setPauseDialogAction(null);
    } finally {
      setTogglingPause(false);
    }
  };

  const handleMaintenanceFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutateSettings) return;
    if (maintenanceMessage.trim().length > 500) {
      setFeedback({
        tone: 'danger',
        message: 'Maintenance message must be 500 characters or fewer.',
      });
      return;
    }
    setMaintenanceConfirmOpen(true);
  };

  const handleConfirmMaintenanceSave = async () => {
    if (savingMaintenance || !canMutateSettings) return;
    setSavingMaintenance(true);
    setFeedback(null);
    try {
      await managementApi.updateAdminSettings({
        maintenance_enabled: maintenanceEnabled,
        maintenance_message: maintenanceMessage.trim() || null,
      });
      setFeedback({
        tone: 'success',
        message: 'Maintenance notice settings saved.',
      });
      setMaintenanceConfirmOpen(false);
      await loadAll(true);
    } catch (err) {
      setFeedback({
        tone: 'danger',
        message: (err as Error).message || 'Unable to save maintenance settings.',
      });
      setMaintenanceConfirmOpen(false);
    } finally {
      setSavingMaintenance(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 pt-6 pb-24 lg:pb-12 space-y-6">
      {/* Page Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#636773]">
            Administration
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-3">
            <h1 className="font-editorial text-[32px] sm:text-[36px] font-medium leading-tight text-[#1D1D1F]">
              System Management
            </h1>
            <StatusBadge tone={getPlatformStateTone(platformState)}>
              {getPlatformStateLabel(platformState)}
            </StatusBadge>
          </div>
          <p className="mt-1 text-[14px] text-[#636773]">
            Monitor and control Classora platform operations.
          </p>
        </div>

        <Button
          variant="secondary"
          size="md"
          loading={refreshing}
          onClick={() => loadAll(true)}
          leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
        >
          Refresh
        </Button>
      </header>

      {feedback ? (
        <NoticeBanner
          tone={feedback.tone}
          action={
            <Button size="sm" variant="ghost" onClick={() => setFeedback(null)}>
              Dismiss
            </Button>
          }
        >
          {feedback.message}
        </NoticeBanner>
      ) : null}

      {isResetActive ? (
        <NoticeBanner
          tone="danger"
          title="System reset in progress"
          action={
            <Link to="/admin/reset">
              <Button size="sm" variant="destructive">
                Open System Reset
              </Button>
            </Link>
          }
        >
          The system write gate is closed while an emergency wipe is active. Normal settings mutations are blocked.
        </NoticeBanner>
      ) : null}

      {/* Global System Status */}
      <section className="relative overflow-hidden rounded-[22px] bg-white border border-[#D6DBE5] p-5 sm:p-6">
        <BorderBeam size={240} duration={14} borderWidth={1.5} colorFrom="#6D28D9" colorTo="#8B5CF6" />

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
              Global System Status
            </h2>
            <p className="mt-1 text-[13px] text-[#636773]">
              {getPlatformStateDescription(platformState, publicStatus)}
            </p>
          </div>
          <div className="text-right text-[12px] text-[#636773]">
            Last checked:{' '}
            <span className="font-medium text-[#1D1D1F]">
              {lastCheckedIso ? formatIstDisplay(lastCheckedIso) : 'Checking…'}
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-[16px] border border-[#E5E8F0] bg-[#FAFBFD] p-4">
            <p className="text-[12px] font-medium text-[#636773]">Overall Platform</p>
            <div className="mt-2">
              <StatusBadge tone={getPlatformStateTone(platformState)}>
                {getPlatformStateLabel(platformState)}
              </StatusBadge>
            </div>
            <p className="mt-2 text-[11px] text-[#636773]">
              Derived from /public/status & /health
            </p>
          </div>

          <div className="rounded-[16px] border border-[#E5E8F0] bg-[#FAFBFD] p-4">
            <p className="text-[12px] font-medium text-[#636773]">Global Upload Pause</p>
            <div className="mt-2">
              {effectiveGlobalPause === null ? (
                <StatusBadge tone="neutral">Unknown</StatusBadge>
              ) : effectiveGlobalPause ? (
                <StatusBadge tone="warning">Paused</StatusBadge>
              ) : (
                <StatusBadge tone="success">Open</StatusBadge>
              )}
            </div>
            <p className="mt-2 text-[11px] text-[#636773]">
              {effectiveGlobalPause
                ? 'Student uploads & replacements blocked'
                : 'Follows per-subject upload locks'}
            </p>
          </div>

          <div className="rounded-[16px] border border-[#E5E8F0] bg-[#FAFBFD] p-4">
            <p className="text-[12px] font-medium text-[#636773]">Student Operations</p>
            <div className="mt-2">
              {isResetActive ? (
                <StatusBadge tone="danger">Frozen</StatusBadge>
              ) : effectiveGlobalPause ? (
                <StatusBadge tone="warning">View & Delete Only</StatusBadge>
              ) : publicStatus ? (
                <StatusBadge tone="success">Available</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">Unknown</StatusBadge>
              )}
            </div>
            <p className="mt-2 text-[11px] text-[#636773]">
              CR/Admin on-behalf uploads remain permitted during pause
            </p>
          </div>

          <div className="rounded-[16px] border border-[#E5E8F0] bg-[#FAFBFD] p-4">
            <p className="text-[12px] font-medium text-[#636773]">Write Gate</p>
            <div className="mt-2">
              {adminHealth?.gate_mode ? (
                <StatusBadge
                  tone={adminHealth.gate_mode === 'open' ? 'success' : 'danger'}
                >
                  {adminHealth.gate_mode.toUpperCase()}
                </StatusBadge>
              ) : isResetActive ? (
                <StatusBadge tone="danger">FROZEN</StatusBadge>
              ) : publicStatus ? (
                <StatusBadge tone="success">OPEN</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">Unknown</StatusBadge>
              )}
            </div>
            <p className="mt-2 text-[11px] text-[#636773]">
              Controls seminar-data writes
            </p>
          </div>
        </div>
      </section>

      {/* Global Pause / Resume & Platform Configuration */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Global Pause / Resume */}
        <section className="rounded-[22px] bg-white border border-[#D6DBE5] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
                Global Pause / Resume
              </h2>
              <span className="h-9 w-9 rounded-[11px] bg-[#FFF4E5] text-[#9A5B00] inline-flex items-center justify-center shrink-0">
                {effectiveGlobalPause ? (
                  <PauseCircle className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <PlayCircle className="h-5 w-5" aria-hidden="true" />
                )}
              </span>
            </div>
            <p className="mt-1 text-[13px] text-[#636773] leading-relaxed">
              Temporarily block all student presentation uploads and replacements across every subject without altering individual subject upload locks.
            </p>

            {settingsAvailability === 'unimplemented' ? (
              <div className="mt-4">
                <NoticeBanner tone="warning" title="Settings mutation endpoint not mounted">
                  <p className="text-[12px]">
                    <code>GET</code> and <code>PATCH /api/v1/admin/settings</code> are not mounted on the backend yet. Current pause state is read-only from <code>GET /api/v1/public/status</code>.
                  </p>
                </NoticeBanner>
              </div>
            ) : settingsAvailability === 'error' && settingsError ? (
              <div className="mt-4">
                <NoticeBanner tone="danger">{settingsError}</NoticeBanner>
              </div>
            ) : null}

            <ul className="mt-4 space-y-1.5 text-[12px] text-[#636773] list-disc pl-4">
              <li>Students can still view, download, and delete existing presentations.</li>
              <li>CR and Admin on-behalf uploads and topic allocations remain permitted.</li>
              <li>Subject-level upload locks remain preserved when global pause is lifted.</li>
            </ul>
          </div>

          <div className="pt-3 border-t border-[#EEF1F6] flex flex-wrap items-center justify-between gap-3">
            <span className="text-[12px] text-[#636773]">
              Current state:{' '}
              <strong className="text-[#1D1D1F]">
                {effectiveGlobalPause === null
                  ? 'Unknown'
                  : effectiveGlobalPause
                    ? 'Paused'
                    : 'Active (Open)'}
              </strong>
            </span>

            {effectiveGlobalPause ? (
              <Button
                variant="primary"
                disabled={!canMutateSettings}
                loading={togglingPause}
                onClick={() => setPauseDialogAction('resume')}
                leftIcon={<PlayCircle className="h-4 w-4" aria-hidden="true" />}
              >
                Resume Student Uploads
              </Button>
            ) : (
              <Button
                variant="destructive"
                disabled={!canMutateSettings}
                loading={togglingPause}
                onClick={() => setPauseDialogAction('pause')}
                leftIcon={<PauseCircle className="h-4 w-4" aria-hidden="true" />}
              >
                Pause All Student Uploads
              </Button>
            )}
          </div>
        </section>

        {/* Platform Configuration (Maintenance Notice) */}
        <section className="rounded-[22px] bg-white border border-[#D6DBE5] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
              Platform Configuration
            </h2>
            <span className="h-9 w-9 rounded-[11px] bg-[#F3EFFE] text-[#6D28D9] inline-flex items-center justify-center shrink-0">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-1 text-[13px] text-[#636773]">
            Configure the student-facing maintenance banner stored in <code>system_settings</code>.
          </p>

          <form onSubmit={handleMaintenanceFormSubmit} className="mt-4 space-y-4">
            <label className="flex items-start gap-3 rounded-[14px] border border-[#E5E8F0] bg-[#FAFBFD] p-3.5 text-[13px] text-[#1D1D1F] cursor-pointer">
              <input
                type="checkbox"
                checked={maintenanceEnabled}
                onChange={(e) => setMaintenanceEnabled(e.target.checked)}
                disabled={!canMutateSettings || savingMaintenance}
                className="mt-0.5 h-4 w-4 rounded border-[#D6DBE5]"
              />
              <span>
                <strong>Enable Maintenance Notice</strong>
                <span className="block text-[12px] text-[#636773] mt-0.5">
                  Displays a banner on the Student Portal without blocking access to existing presentations.
                </span>
              </span>
            </label>

            <div>
              <label
                htmlFor="admin-maintenance-msg"
                className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5"
              >
                Maintenance Message
              </label>
              <textarea
                id="admin-maintenance-msg"
                rows={3}
                maxLength={500}
                value={maintenanceMessage}
                onChange={(e) => setMaintenanceMessage(e.target.value)}
                disabled={!canMutateSettings || savingMaintenance}
                placeholder="Example: Uploads are temporarily paused until 2:00 PM."
                className="w-full rounded-[12px] border border-[#D6DBE5] bg-white p-3 text-[13px] text-[#1D1D1F] placeholder:text-[#868A96] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/25 focus:border-[#6D28D9] disabled:bg-[#F3F4F8] disabled:text-[#636773]"
              />
            </div>

            <div className="flex items-center justify-end">
              <Button
                type="submit"
                variant="primary"
                disabled={!canMutateSettings}
                loading={savingMaintenance}
                leftIcon={<Save className="h-4 w-4" aria-hidden="true" />}
              >
                Save Maintenance Settings
              </Button>
            </div>
          </form>
        </section>
      </div>

      {/* Upload Configuration & Operational Information */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upload Configuration (Informational) */}
        <section className="rounded-[22px] bg-white border border-[#D6DBE5] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
                Upload Configuration
              </h2>
              <p className="mt-0.5 text-[12px] text-[#636773]">
                Informational platform rules (read-only)
              </p>
            </div>
            <StatusBadge tone="neutral">Read-only</StatusBadge>
          </div>

          <dl className="mt-4 divide-y divide-[#EEF1F6] text-[13px]">
            <div className="py-3 flex flex-wrap items-center justify-between gap-2">
              <dt className="text-[#636773] flex items-center gap-2">
                <UploadCloud className="h-4 w-4" aria-hidden="true" />
                Presentation formats
              </dt>
              <dd className="font-medium text-[#1D1D1F]">PDF, PPT, PPTX</dd>
            </div>
            <div className="py-3 flex flex-wrap items-center justify-between gap-2">
              <dt className="text-[#636773]">Topic allocation formats</dt>
              <dd className="font-medium text-[#1D1D1F]">PDF, XLS, XLSX, DOC, DOCX</dd>
            </div>
            <div className="py-3 flex flex-wrap items-center justify-between gap-2">
              <dt className="text-[#636773]">Upload mechanism</dt>
              <dd className="font-medium text-[#1D1D1F]">Supabase TUS Resumable (x-upsert: false)</dd>
            </div>
            <div className="py-3 flex flex-wrap items-center justify-between gap-2">
              <dt className="text-[#636773]">Session & stall timers</dt>
              <dd className="font-medium text-[#1D1D1F]">2h absolute / 30m stalled / 72h recovery</dd>
            </div>
            <div className="py-3 flex flex-wrap items-center justify-between gap-2">
              <dt className="text-[#636773]">Maximum upload size</dt>
              <dd className="text-[#636773]">Infrastructure-governed (no fixed app cap)</dd>
            </div>
          </dl>
        </section>

        {/* Operational Information */}
        <section className="rounded-[22px] bg-white border border-[#D6DBE5] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
                Operational Information
              </h2>
              <p className="mt-0.5 text-[12px] text-[#636773]">
                Live service probes from backend health endpoints
              </p>
            </div>
            <span className="h-9 w-9 rounded-[11px] bg-[#EEF1F6] text-[#1D1D1F] inline-flex items-center justify-center shrink-0">
              <Activity className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>

          <dl className="mt-4 divide-y divide-[#EEF1F6] text-[13px]">
            <div className="py-3 flex items-center justify-between gap-2">
              <dt className="text-[#636773] flex items-center gap-2">
                <Server className="h-4 w-4" aria-hidden="true" />
                Backend API (/health)
              </dt>
              <dd>
                {healthOk === null ? (
                  <StatusBadge tone="neutral">Checking</StatusBadge>
                ) : healthOk ? (
                  <StatusBadge tone="success">Reachable</StatusBadge>
                ) : (
                  <StatusBadge tone="danger">Unavailable</StatusBadge>
                )}
              </dd>
            </div>

            <div className="py-3 flex items-center justify-between gap-2">
              <dt className="text-[#636773] flex items-center gap-2">
                <Database className="h-4 w-4" aria-hidden="true" />
                Database connectivity (/admin/health)
              </dt>
              <dd>
                {adminHealthAvailability === 'available' ? (
                  <StatusBadge
                    tone={adminHealth?.database === 'ok' ? 'success' : 'danger'}
                  >
                    {adminHealth?.database || 'Unknown'}
                  </StatusBadge>
                ) : adminHealthAvailability === 'unimplemented' ? (
                  <StatusBadge tone="neutral">Endpoint not mounted</StatusBadge>
                ) : (
                  <StatusBadge tone="danger">Failed</StatusBadge>
                )}
              </dd>
            </div>

            <div className="py-3 flex items-center justify-between gap-2">
              <dt className="text-[#636773] flex items-center gap-2">
                <HardDrive className="h-4 w-4" aria-hidden="true" />
                Storage service (/admin/health)
              </dt>
              <dd>
                {adminHealthAvailability === 'available' ? (
                  <StatusBadge
                    tone={adminHealth?.storage === 'ok' ? 'success' : 'danger'}
                  >
                    {adminHealth?.storage || 'Unknown'}
                  </StatusBadge>
                ) : adminHealthAvailability === 'unimplemented' ? (
                  <StatusBadge tone="neutral">Endpoint not mounted</StatusBadge>
                ) : (
                  <StatusBadge tone="danger">Failed</StatusBadge>
                )}
              </dd>
            </div>

            <div className="py-3 flex items-center justify-between gap-2">
              <dt className="text-[#636773] flex items-center gap-2">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Open upload sessions
              </dt>
              <dd className="font-medium text-[#1D1D1F]">
                {adminHealthAvailability === 'available'
                  ? adminHealth?.open_upload_sessions ?? 0
                  : 'Unavailable'}
              </dd>
            </div>
          </dl>

          {adminHealthError ? (
            <div className="mt-3">
              <NoticeBanner tone="danger">{adminHealthError}</NoticeBanner>
            </div>
          ) : adminHealthAvailability === 'unimplemented' ? (
            <p className="mt-3 text-[11px] text-[#636773] flex items-start gap-1.5">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <code>GET /api/v1/admin/health</code> is not mounted yet. Basic API liveness is verified via <code>GET /api/v1/health</code>.
              </span>
            </p>
          ) : null}
        </section>
      </div>

      {/* Configuration History */}
      <section className="rounded-[22px] bg-white border border-[#D6DBE5] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-[22px] font-medium text-[#1D1D1F]">
              Configuration History
            </h2>
            <p className="mt-0.5 text-[13px] text-[#636773]">
              Recent global pause and maintenance notice changes.
            </p>
          </div>
          <Link to="/admin/activity">
            <Button variant="secondary" size="sm">
              Open Activity Logs
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        </div>

        <div className="mt-4">
          {historyAvailability === 'unimplemented' ? (
            <EmptyState
              icon={<History className="h-6 w-6" aria-hidden="true" />}
              title="Configuration history unavailable"
              description="GET /api/v1/admin/activity-logs is not mounted on the backend yet. No history records are fabricated."
            />
          ) : historyAvailability === 'error' && historyError ? (
            <NoticeBanner tone="danger">{historyError}</NoticeBanner>
          ) : historyItems.length === 0 ? (
            <EmptyState
              icon={<History className="h-6 w-6" aria-hidden="true" />}
              title="No recent configuration changes"
              description="Global pause and maintenance changes will appear here once recorded."
            />
          ) : (
            <div className="divide-y divide-[#EEF1F6]">
              {historyItems.map((item) => (
                <div
                  key={item.sequence_number}
                  className="py-3 flex flex-wrap items-center justify-between gap-2 text-[13px]"
                >
                  <div>
                    <span className="font-semibold text-[#1D1D1F]">{item.action}</span>
                    <span className="ml-2 text-[#636773]">by {item.actor_display_snapshot}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge tone={item.outcome === 'SUCCESS' ? 'success' : 'danger'}>
                      {item.outcome}
                    </StatusBadge>
                    <span className="text-[12px] text-[#636773]">
                      {formatIstDisplay(item.occurred_at_ist)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Pause / Resume Confirmation */}
      <ConfirmDialog
        open={Boolean(pauseDialogAction)}
        title={
          pauseDialogAction === 'pause'
            ? 'Pause All Student Uploads'
            : 'Resume Student Uploads'
        }
        description={
          pauseDialogAction === 'pause'
            ? 'Are you sure you want to enable Global Upload Pause across the platform?'
            : 'Are you sure you want to disable Global Upload Pause?'
        }
        warningText={
          pauseDialogAction === 'pause'
            ? 'Students will be blocked from uploading or replacing presentations across all subjects. Existing presentations remain viewable, and CR/Admin on-behalf uploads remain permitted. Individual subject locks will not be altered.'
            : 'Students will be able to upload and replace presentations again for subjects whose individual upload lock is open.'
        }
        confirmLabel={
          pauseDialogAction === 'pause' ? 'Pause Student Uploads' : 'Resume Uploads'
        }
        destructive={pauseDialogAction === 'pause'}
        loading={togglingPause}
        onConfirm={handleConfirmPauseToggle}
        onCancel={() => {
          if (!togglingPause) setPauseDialogAction(null);
        }}
      />

      {/* Maintenance Notice Confirmation */}
      <ConfirmDialog
        open={maintenanceConfirmOpen}
        title="Update Maintenance Notice"
        description={
          maintenanceEnabled
            ? 'Publish this maintenance notice on the Student Portal?'
            : 'Disable the Student Portal maintenance notice?'
        }
        warningText={
          maintenanceEnabled
            ? `Displayed message: "${maintenanceMessage.trim() || '(No message text)'}"`
            : 'The maintenance notice banner will be hidden from students.'
        }
        confirmLabel="Save Settings"
        loading={savingMaintenance}
        onConfirm={handleConfirmMaintenanceSave}
        onCancel={() => {
          if (!savingMaintenance) setMaintenanceConfirmOpen(false);
        }}
      />
    </main>
  );
}
