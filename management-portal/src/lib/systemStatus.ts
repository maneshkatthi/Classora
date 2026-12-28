import type { PublicSystemStatus } from '@/types/api';

export type PlatformState = 'operational' | 'paused' | 'degraded' | 'unknown';
export type PlatformTone = 'success' | 'warning' | 'danger' | 'neutral';

export interface PlatformNotice {
  key: string;
  tone: 'info' | 'warning' | 'danger';
  title: string;
  body: string;
  href: string;
  linkLabel: string;
}

/**
 * Derives a single platform state from the only backend signals currently
 * available: GET /public/status and GET /health.
 *
 * Pause, maintenance, and reset take precedence over probe failures because
 * they are explicit backend states. A failed public-status request makes the
 * state unknown rather than assuming uploads are open.
 */
export function getPlatformState(
  status: PublicSystemStatus | null,
  statusError: string | null,
  healthOk: boolean | null
): PlatformState {
  if (status?.system_reset_in_progress) return 'degraded';
  if (status?.global_pause) return 'paused';
  if (status?.maintenance_enabled) return 'degraded';
  if (statusError) return 'unknown';
  if (healthOk === false) return 'degraded';
  if (!status || healthOk === null) return 'unknown';
  return 'operational';
}

export function getPlatformStateLabel(state: PlatformState): string {
  switch (state) {
    case 'operational':
      return 'Operational';
    case 'paused':
      return 'Paused';
    case 'degraded':
      return 'Degraded';
    default:
      return 'Unknown';
  }
}

export function getPlatformStateTone(state: PlatformState): PlatformTone {
  switch (state) {
    case 'operational':
      return 'success';
    case 'paused':
      return 'warning';
    case 'degraded':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function getPlatformStateDescription(
  state: PlatformState,
  status: PublicSystemStatus | null
): string {
  switch (state) {
    case 'operational':
      return 'Public status and health probes responded normally.';
    case 'paused':
      return 'Global upload pause is active. Student uploads and replacements are blocked.';
    case 'degraded':
      if (status?.system_reset_in_progress) {
        return 'System reset is in progress and the write gate is closed.';
      }
      if (status?.maintenance_enabled) {
        return 'Maintenance mode is enabled.';
      }
      return 'The health probe did not respond normally.';
    default:
      return 'Platform state could not be verified from the backend.';
  }
}

/**
 * Only creates notices from explicit backend fields. An unavailable status
 * endpoint produces an error state elsewhere, never an invented notice.
 */
export function getPlatformNotices(
  status: PublicSystemStatus | null
): PlatformNotice[] {
  if (!status) return [];

  const notices: PlatformNotice[] = [];

  if (status.system_reset_in_progress) {
    notices.push({
      key: 'system-reset',
      tone: 'danger',
      title: 'System reset in progress',
      body: 'The system write gate is closed while reset operations run. Avoid administrative writes until the reset completes.',
      href: '/admin/reset',
      linkLabel: 'Open System Reset',
    });
  }

  if (status.global_pause) {
    notices.push({
      key: 'global-pause',
      tone: 'warning',
      title: 'Global upload pause is active',
      body: 'Student uploads and replacements are blocked across every subject. CR and Admin on-behalf uploads remain available.',
      href: '/admin/system',
      linkLabel: 'Open System Management',
    });
  }

  if (status.maintenance_enabled) {
    notices.push({
      key: 'maintenance',
      tone: 'warning',
      title: 'Maintenance notice is published',
      body:
        status.maintenance_message?.trim() ||
        'Maintenance mode is enabled. A student-facing notice may be visible.',
      href: '/admin/system',
      linkLabel: 'Open System Management',
    });
  }

  return notices;
}
