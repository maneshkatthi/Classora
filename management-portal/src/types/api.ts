export interface ApiMeta {
  request_id: string | null;
  timestamp_ist: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export type ApiResponse<T> =
  | { success: true; data: T; meta: ApiMeta }
  | { success: false; error: ApiErrorPayload; meta: ApiMeta };

export type ManagementRole = 'CR' | 'ADMIN';

export interface ManagementUser {
  id: string;
  role: ManagementRole;
  display_name: string;
  is_active?: boolean;
}

export interface AdminUser extends ManagementUser {
  is_active: boolean;
  created_at_ist: string;
  updated_at_ist: string;
}

export interface CreateAdminUserPayload {
  email: string;
  password: string;
  role: ManagementRole;
  display_name: string;
}

export interface UpdateAdminUserPayload {
  display_name?: string;
  role?: ManagementRole;
  is_active?: boolean;
}

export interface AdminSettingsPayload {
  global_pause: boolean;
  maintenance_enabled: boolean;
  maintenance_message: string | null;
  gate_mode?: 'open' | 'frozen' | 'draining';
  updated_at_ist?: string | null;
}

export interface UpdateAdminSettingsPayload {
  global_pause?: boolean;
  maintenance_enabled?: boolean;
  maintenance_message?: string | null;
}

export interface AdminHealthPayload {
  database: string;
  storage: string;
  gate_mode: 'open' | 'frozen' | 'draining';
  open_upload_sessions: number;
  recent_upload_failures?: number;
}

export type ActivityActorType = 'PUBLIC_PORTAL' | 'CR' | 'ADMIN' | 'SYSTEM';

export interface AdminActivityLogItem {
  sequence_number: number;
  id?: string;
  occurred_at_ist: string;
  actor_type: ActivityActorType | string;
  actor_role_snapshot?: string | null;
  actor_display_snapshot: string;
  action: string;
  category?: string;
  outcome: 'SUCCESS' | 'FAILURE';
  failure_code?: string | null;
  entity_type?: string | null;
  entity_id?: string | null;
  entity_label_snapshot?: string | null;
  roll_number_snapshot?: string | null;
  subject_name_snapshot?: string | null;
  filename_snapshot?: string | null;
  event_data?: Record<string, unknown> | null;
}

export interface AdminActivityLogsQuery {
  limit?: number;
  cursor_seq?: number;
  search?: string;
  category?: string;
  action?: string;
  actor_type?: ActivityActorType;
  outcome?: 'SUCCESS' | 'FAILURE';
  roll_number?: string;
  subject_name?: string;
  startDate?: string;
  endDate?: string;
}

export interface AdminActivityLogsSummary {
  total_events: number;
  admin_actions: number;
  system_events: number;
}

export interface AdminActivityLogsResponse {
  items: AdminActivityLogItem[];
  next_cursor_seq: number | null;
  summary?: AdminActivityLogsSummary;
}

export interface PublicSystemStatus {
  global_pause: boolean;
  maintenance_enabled: boolean;
  maintenance_message: string | null;
  system_reset_in_progress: boolean;
  student_message: string | null;
}

export interface HealthResponse {
  status: string;
}

export interface LoginResponse {
  access_token: string;
  expires_at: string | null;
  user: ManagementUser;
}

export interface ManagementStudent {
  id: string;
  roll_number: string;
  is_active: boolean;
  created_at_ist: string;
  updated_at_ist: string;
}

export interface SubjectProgress {
  total_active_students: number;
  submitted_count: number;
  problem_count: number;
  pending_count: number;
  done_count: number;
}

export interface ManagementSubject {
  has_topic_allocation?:boolean;
  id: string;
  name: string;
  student_uploads_enabled: boolean;
  created_at_ist: string;
  updated_at_ist: string;
  progress: SubjectProgress;
}

export type ReadinessSubmissionState = 'Submitted' | 'Problem' | 'Pending';

export interface SubjectReadinessRow {
  activated_at_ist:string|null;
  topic:string|null;
  revision:number;
  seminar:'pending'|'completed'|'postponed';
  change_id:string|null;
  student_id: string;
  roll_number: string;
  student_is_active: boolean;
  submission_state: ReadinessSubmissionState;
  version_id: string | null;
  original_filename: string | null;
  detected_format: 'PDF' | 'PPT' | 'PPTX' | null;
  uploaded_by_cr: boolean;
  preview_status: 'ready' | 'preparing' | 'problem' | 'not_required';
  is_done: boolean;
  done_at_ist: string | null;
}

export interface SubjectReadinessPayload {
  subject: {
    id: string;
    name: string;
    student_uploads_enabled: boolean;
    created_at_ist: string;
    updated_at_ist: string;
  };
  counts: {
    total_active_students: number;
    submitted: number;
    problem: number;
    pending: number;
    done: number;
  };
  copy_pending: Array<{ roll_number: string; label: string }>;
  rows: SubjectReadinessRow[];
}

export interface CsvImportPreviewResponse {
  valid_new: string[];
  already_existing: string[];
  duplicates_in_file: string[];
  invalid_rows: Array<{ row: number; value: string; reason: string }>;
  empty_rows_skipped: number;
}

export interface CsvImportCommitResponse {
  imported_count: number;
}

export interface SubjectDeletionCheckResponse {
  can_delete: boolean;
  blockers: string[];
  counts: Record<string, number>;
}

export type TopicAllocationStatus =
  | 'draft'
  | 'published'
  | 'superseded'
  | 'unpublished'
  | 'removing';

export interface TopicAllocationPublicInfo {
  version_id: string;
  original_filename: string;
  detected_format: string;
  published_at_ist: string | null;
  download_url: string;
  preview_url?: string | null;
}

export interface TopicAllocationVersion {
  version_id: string;
  subject_id: string;
  version_number: number;
  original_filename: string;
  detected_format: string;
  status: TopicAllocationStatus;
  created_at_ist: string;
  published_at_ist: string | null;
  unpublished_at_ist?: string | null;
  download_url?: string;
  preview_url?: string;
}

export interface TopicUploadSessionResponse {
  upload_session_id: string;
  session_secret?: string;
  status: string;
  session_expires_at: string;
  tus?: {
    endpoint: string;
    bucket: string;
    object_key: string;
    token: string;
    expires_at: string;
    upsert: false;
  };
}

export interface PresentationViewerPayload {
  version_id: string;
  viewer_mode: 'NATIVE_PDF' | 'PDF_PREVIEW' | 'OFFICE_VIEWER' | 'DOWNLOAD_FALLBACK';
  view_url: string | null;
  download_url: string;
  download_filename: string;
  detected_format: 'PDF' | 'PPT' | 'PPTX';
  roll_number: string;
  subject_name: string;
  message: string | null;
}

export type ZipExportStatus =
  | 'queued'
  | 'running'
  | 'ready'
  | 'failed'
  | 'cancelled'
  | 'expired';

export interface ZipExportJob {
  id: string;
  subject_id?: string;
  status: ZipExportStatus;
  expected_file_count?: number;
  actual_file_count?: number;
  skipped_file_count?: number;
  queued_at?: string;
  generated_at?: string | null;
  expires_at?: string | null;
  failure_reason?: string | null;
}

export interface RecoverablePresentationVersion {
  version_id: string;
  student_id: string;
  roll_number: string;
  subject_id: string;
  subject_name: string;
  version_number: number;
  original_filename: string;
  detected_format: 'PDF' | 'PPT' | 'PPTX';
  status: 'deleted' | 'replaced';
  deactivated_at_ist: string;
  purge_after_ist: string;
}

export type ResetOperationSlug =
  | 'submissions'
  | 'topic-allocations'
  | 'subjects'
  | 'full-wipe';

export type ResetOperationType =
  | 'clear_submissions'
  | 'clear_topics'
  | 'delete_subjects'
  | 'full_wipe';

export interface AdminResetActiveOperationSummary {
  id: string;
  operation_type: ResetOperationType;
  status: 'running' | 'interrupted' | 'aborted' | 'completed';
  phase:
    | 'quiescing'
    | 'manifest_built'
    | 'rows_deleted'
    | 'deleting_objects'
    | 'sweeping'
    | 'verified';
  started_at_ist: string;
  updated_at_ist: string;
  point_of_no_return_at_ist: string | null;
  failure_code: string | null;
  failure_message: string | null;
}

export interface AdminResetStatusPayload {
  infrastructure_ready: boolean;
  execution_enabled: boolean;
  secret_configured: boolean;
  gate_mode: 'open' | 'frozen' | 'draining';
  active_operation: AdminResetActiveOperationSummary | null;
  last_completed_operation: {
    id: string;
    operation_type: ResetOperationType;
    finished_at_ist: string;
  } | null;
}

export interface AdminResetPreviewPayload {
  preview_id: string;
  operation: ResetOperationSlug;
  operation_type: ResetOperationType;
  title: string;
  confirmation_phrase: string;
  expires_at_ist: string;
  state_fingerprint: string;
  counts: Record<string, number>;
  storage_object_count: number;
  deletion_scope: string[];
  preservation_scope: string[];
  blockers: Array<{ code: string; message: string }>;
  can_execute: boolean;
}

export interface AdminResetExecuteRequest {
  preview_id: string;
  password: string;
  destructive_secret: string;
  confirmation_phrase: string;
  backup_reference: string;
}

export interface AdminResetExecuteResponse {
  replayed?: boolean;
  operation_id: string;
  operation_type: ResetOperationType;
  status: 'running' | 'interrupted' | 'aborted' | 'completed';
  phase:
    | 'quiescing'
    | 'manifest_built'
    | 'rows_deleted'
    | 'deleting_objects'
    | 'sweeping'
    | 'verified';
  preview_counts: Record<string, number>;
  final_counts: Record<string, number>;
  started_at_ist: string;
  finished_at_ist: string | null;
  failure_code?: string | null;
  failure_message?: string | null;
  remaining_objects?: number;
}

export interface AdminResetOperationDetail {
  id: string;
  operation_type: ResetOperationType;
  status: 'running' | 'interrupted' | 'aborted' | 'completed';
  phase:
    | 'quiescing'
    | 'manifest_built'
    | 'rows_deleted'
    | 'deleting_objects'
    | 'sweeping'
    | 'verified';
  preview_counts: Record<string, number>;
  final_counts: Record<string, number>;
  item_counts: {
    total: number;
    pending: number;
    deleting: number;
    deleted: number;
    failed: number;
  };
  point_of_no_return_at_ist: string | null;
  backup_confirmed_at_ist: string | null;
  started_at_ist: string;
  updated_at_ist: string;
  finished_at_ist: string | null;
  failure_code: string | null;
  failure_message: string | null;
}
