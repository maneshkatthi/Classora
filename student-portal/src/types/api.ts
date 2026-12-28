/**
 * Shared Classora API & Domain Types
 * Designed to be reusable across both Student Portal and future Management Portal.
 */

export interface ApiMeta {
  request_id: string | null;
  timestamp_ist: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorPayload;
  meta: ApiMeta;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface SystemStatus {
  global_pause: boolean;
  maintenance_enabled: boolean;
  maintenance_message: string | null;
  system_reset_in_progress: boolean;
  student_message: string | null;
}

export interface PublicStudent {
  id: string;
  roll_number: string;
}

export interface PublicSubject {
  id: string;
  name: string;
  student_uploads_enabled: boolean;
  has_topic_allocation: boolean;
  created_at_ist: string;
  updated_at_ist: string;
}

export type SubmissionReadiness = 'Submitted' | 'Problem' | 'Pending';
export type PreviewStatus = 'ready' | 'preparing' | 'problem' | 'not_required';
export type PresentationFormat = 'PDF' | 'PPT' | 'PPTX';

export interface PublicPresentation {
  version_id: string;
  roll_number: string;
  subject_id: string;
  version_number: number;
  original_filename: string;
  detected_format: PresentationFormat;
  file_size_bytes: number | null;
  readiness: 'Submitted' | 'Problem';
  preview_status: PreviewStatus;
  uploaded_by_cr: boolean;
  activated_at_ist: string | null;
}

export interface TopicAllocationInfo {
  version_id: string;
  original_filename: string;
  detected_format: string;
  published_at_ist: string | null;
  download_url: string;
  preview_url?: string | null;
}

export type UploadSessionStatus =
  | 'started'
  | 'uploading'
  | 'completing'
  | 'awaiting_confirmation'
  | 'completed'
  | 'expired'
  | 'failed'
  | 'cancelled';

export interface CreateUploadSessionResponse {
  upload_session_id: string;
  session_secret?: string;
  status: UploadSessionStatus;
  session_expires_at: string;
  reused?: boolean;
  tus?: {
    endpoint: string;
    bucket: string;
    object_key: string;
    token: string;
    expires_at: string;
    upsert: false;
  };
}

export interface CompleteUploadResponse {
  version_id: string;
  status: 'active';
  detected_format: PresentationFormat;
  activated_at_ist: string;
}

export type ViewerMode =
  | 'NATIVE_PDF'
  | 'PDF_PREVIEW'
  | 'OFFICE_VIEWER'
  | 'DOWNLOAD_FALLBACK';

export interface PresentationViewerPayload {
  subject_id?:string;
  version_id: string;
  viewer_mode: ViewerMode;
  view_url: string | null;
  download_url: string;
  download_filename: string;
  detected_format: PresentationFormat;
  roll_number: string;
  subject_name: string;
  message: string | null;
}

export interface PresentationDownloadPayload {
  version_id: string;
  download_url: string;
  filename: string;
}

export interface DeletePresentationPayload {
  version_id: string;
  status: 'deleted';
  purge_after: string | null;
}
