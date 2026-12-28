import type { AdminActivityLogItem } from '@/types/api';

export type AuditCategory =
  | 'User Management'
  | 'System Management'
  | 'Subjects'
  | 'Topic Allocations'
  | 'Submissions'
  | 'Authentication'
  | 'System Reset'
  | 'System Event';

export type BadgeTone =
  | 'neutral'
  | 'success'
  | 'warning'
  | 'danger'
  | 'accent';

const ACTION_LABELS: Record<string, string> = {
  GLOBAL_PAUSE_ENABLED: 'Enabled global student upload pause',
  GLOBAL_PAUSE_DISABLED: 'Resumed student uploads (disabled global pause)',
  MAINTENANCE_ENABLED: 'Enabled maintenance notice',
  MAINTENANCE_DISABLED: 'Disabled maintenance notice',
  USER_CREATED: 'Created management account',
  USER_UPDATED: 'Updated management account',
  USER_DEACTIVATED: 'Deactivated management account',
  USER_ACTIVATED: 'Activated management account',
  MANAGEMENT_LOGIN_SUCCESS: 'Signed in to management portal',
  MANAGEMENT_LOGIN_FAILED: 'Failed management portal sign-in',
  MANAGEMENT_LOGOUT: 'Signed out of management portal',
  STUDENT_CREATED: 'Added student record',
  STUDENT_UPDATED: 'Updated student record',
  STUDENT_IMPORT_COMMITTED: 'Imported students via CSV',
  SUBJECT_CREATED: 'Created subject',
  SUBJECT_UPDATED: 'Updated subject settings',
  SUBJECT_DELETED: 'Deleted subject',
  TOPIC_ALLOCATION_PUBLISHED: 'Published topic allocation',
  TOPIC_ALLOCATION_UNPUBLISHED: 'Unpublished topic allocation',
  PRESENTATION_UPLOADED: 'Uploaded presentation',
  PRESENTATION_UPLOAD_FAILED: 'Presentation upload failed',
  PRESENTATION_DELETED: 'Deleted presentation',
  PRESENTATION_RESTORED: 'Restored presentation version',
  SEMINAR_MARKED_DONE: 'Marked seminar as done',
  SEMINAR_DONE_UNDONE: 'Reverted seminar done status',
  SYSTEM_RESET_STARTED: 'Initiated emergency system reset',
  SYSTEM_RESET_COMPLETED: 'Completed emergency system reset',
};

const SENSITIVE_KEY_PATTERN =
  /(password|passwd|token|secret|credential|authorization|cookie|private_key|api_key|session_key)/i;

/**
 * Derive a human-readable action label from the recorded action code without
 * inventing details that are not present in the log record.
 */
export function formatActionTitle(item: AdminActivityLogItem): string {
  if (ACTION_LABELS[item.action]) {
    return ACTION_LABELS[item.action];
  }
  return item.action
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/**
 * Build a concise factual summary line from recorded snapshot fields only.
 */
export function formatEventSummary(item: AdminActivityLogItem): string {
  const parts: string[] = [];
  if (item.subject_name_snapshot) {
    parts.push(`Subject: ${item.subject_name_snapshot}`);
  }
  if (item.roll_number_snapshot) {
    parts.push(`Roll: ${item.roll_number_snapshot}`);
  }
  if (item.filename_snapshot) {
    parts.push(`File: ${item.filename_snapshot}`);
  }
  if (
    item.entity_label_snapshot &&
    item.entity_label_snapshot !== item.subject_name_snapshot &&
    item.entity_label_snapshot !== item.roll_number_snapshot
  ) {
    parts.push(item.entity_label_snapshot);
  }
  if (item.failure_code) {
    parts.push(`Code: ${item.failure_code}`);
  }
  return parts.join(' • ');
}

export function getModuleLabel(item: AdminActivityLogItem): string {
  const entity = (item.entity_type || '').toUpperCase();
  const action = (item.action || '').toUpperCase();

  if (entity === 'SYSTEM' || action.includes('GLOBAL_PAUSE') || action.includes('MAINTENANCE')) {
    return 'System Settings';
  }
  if (entity === 'USER' || entity === 'MANAGEMENT_USER' || action.startsWith('USER_')) {
    return 'User Management';
  }
  if (entity === 'SUBJECT' || action.startsWith('SUBJECT_')) {
    return 'Subjects';
  }
  if (entity === 'TOPIC_ALLOCATION' || action.includes('TOPIC_')) {
    return 'Topic Allocations';
  }
  if (
    entity === 'PRESENTATION' ||
    entity === 'UPLOAD_SESSION' ||
    action.includes('PRESENTATION') ||
    action.includes('SEMINAR')
  ) {
    return 'Submissions';
  }
  if (entity === 'STUDENT' || action.startsWith('STUDENT_')) {
    return 'Students';
  }
  if (action.includes('LOGIN') || action.includes('LOGOUT') || action.includes('AUTH')) {
    return 'Authentication';
  }
  if (action.includes('RESET') || action.includes('WIPE')) {
    return 'System Reset';
  }
  return item.entity_type || 'System';
}

export function getAuditCategory(item: AdminActivityLogItem): AuditCategory {
  const entity = (item.entity_type || '').toUpperCase();
  const action = (item.action || '').toUpperCase();

  if (action.includes('RESET') || action.includes('WIPE')) {
    return 'System Reset';
  }
  if (action.includes('LOGIN') || action.includes('LOGOUT') || action.includes('AUTH')) {
    return 'Authentication';
  }
  if (entity === 'USER' || entity === 'MANAGEMENT_USER' || action.startsWith('USER_')) {
    return 'User Management';
  }
  if (entity === 'SYSTEM' || action.includes('GLOBAL_PAUSE') || action.includes('MAINTENANCE')) {
    return 'System Management';
  }
  if (entity === 'TOPIC_ALLOCATION' || action.includes('TOPIC_')) {
    return 'Topic Allocations';
  }
  if (entity === 'SUBJECT' || action.startsWith('SUBJECT_')) {
    return 'Subjects';
  }
  if (
    entity === 'PRESENTATION' ||
    entity === 'UPLOAD_SESSION' ||
    action.includes('PRESENTATION') ||
    action.includes('SEMINAR')
  ) {
    return 'Submissions';
  }
  return 'System Event';
}

export function getCategoryTone(category: AuditCategory): BadgeTone {
  switch (category) {
    case 'User Management':
      return 'accent';
    case 'System Management':
      return 'warning';
    case 'System Reset':
      return 'danger';
    case 'Submissions':
    case 'Topic Allocations':
      return 'success';
    default:
      return 'neutral';
  }
}

export function getActorRoleLabel(item: AdminActivityLogItem): string {
  const role = (item.actor_role_snapshot || item.actor_type || '').toUpperCase();
  if (role === 'ADMIN') return 'Admin';
  if (role === 'CR') return 'CR';
  if (role === 'PUBLIC_PORTAL') return 'Student Portal';
  if (role === 'SYSTEM') return 'System';
  return role || 'Unknown';
}

export function getRoleTone(item: AdminActivityLogItem): BadgeTone {
  const role = (item.actor_role_snapshot || item.actor_type || '').toUpperCase();
  if (role === 'ADMIN') return 'accent';
  if (role === 'CR') return 'neutral';
  if (role === 'SYSTEM') return 'warning';
  return 'neutral';
}

export interface ValueTransition {
  field: string;
  previousValue: string;
  newValue: string;
}

function formatMetadataValue(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number' || typeof value === 'string') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * Extract genuine previous_* / new_* pairs recorded in event_data.
 * Never infers or fabricates transitions.
 */
export function extractValueTransitions(
  eventData: Record<string, unknown> | null | undefined
): ValueTransition[] {
  if (!eventData || typeof eventData !== 'object') return [];
  const transitions: ValueTransition[] = [];

  for (const key of Object.keys(eventData)) {
    if (!key.startsWith('previous_') || SENSITIVE_KEY_PATTERN.test(key)) continue;
    const base = key.slice('previous_'.length);
    const newKey = `new_${base}`;
    if (Object.prototype.hasOwnProperty.call(eventData, newKey)) {
      transitions.push({
        field: base.replace(/_/g, ' '),
        previousValue: formatMetadataValue(eventData[key]),
        newValue: formatMetadataValue(eventData[newKey]),
      });
    }
  }

  return transitions;
}

/**
 * Return safe metadata entries from event_data, stripping any sensitive keys
 * and excluding previous_/new_ keys already shown as transitions.
 */
export function extractSafeMetadata(
  eventData: Record<string, unknown> | null | undefined
): Array<{ key: string; value: string }> {
  if (!eventData || typeof eventData !== 'object') return [];

  const transitionKeys = new Set<string>();
  for (const key of Object.keys(eventData)) {
    if (key.startsWith('previous_')) {
      const base = key.slice('previous_'.length);
      if (Object.prototype.hasOwnProperty.call(eventData, `new_${base}`)) {
        transitionKeys.add(key);
        transitionKeys.add(`new_${base}`);
      }
    }
  }

  return Object.entries(eventData)
    .filter(([k]) => !SENSITIVE_KEY_PATTERN.test(k) && !transitionKeys.has(k))
    .map(([key, value]) => ({
      key,
      value: formatMetadataValue(value),
    }));
}
