import type {
  AdminActivityLogsQuery,
  AdminActivityLogsResponse,
  AdminHealthPayload,
  AdminResetExecuteRequest,
  AdminResetExecuteResponse,
  AdminResetOperationDetail,
  AdminResetPreviewPayload,
  AdminResetStatusPayload,
  AdminSettingsPayload,
  AdminUser,
  ApiResponse,
  CreateAdminUserPayload,
  CsvImportCommitResponse,
  CsvImportPreviewResponse,
  HealthResponse,
  LoginResponse,
  ManagementStudent,
  ManagementSubject,
  ManagementUser,
  PresentationViewerPayload,
  PublicSystemStatus,
  RecoverablePresentationVersion,
  ResetOperationSlug,
  SubjectDeletionCheckResponse,
  SubjectReadinessPayload,
  TopicAllocationPublicInfo,
  TopicAllocationVersion,
  TopicUploadSessionResponse,
  UpdateAdminSettingsPayload,
  UpdateAdminUserPayload,
  ZipExportJob,
} from '@/types/api';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || '/api/v1';

const TOKEN_STORAGE_KEY = 'classora.management.token';

export class ApiRequestError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getStoredToken(): string | null {
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

let lastAuthenticatedRequest = 0;
export function lastManagementRequest() { return lastAuthenticatedRequest }

let onUnauthorizedCallback: (() => void) | null = null;
export function setUnauthorizedHandler(cb: (() => void) | null) {
  onUnauthorizedCallback = cb;
}

export async function request<T>(
  path: string,
  options: RequestInit = {},
  requiresAuth = true
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (requiresAuth && token) {
    lastAuthenticatedRequest = Date.now();
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    cache: 'no-store',
    headers,
  });

  let payload: ApiResponse<T> | null = null;
  try {
    payload = (await res.json()) as ApiResponse<T>;
  } catch {
    throw new ApiRequestError(
      res.status,
      'NETWORK_OR_PARSE_ERROR',
      `Server returned an unexpected response (HTTP ${res.status})`
    );
  }

  if (res.status === 401 && requiresAuth) {
    setStoredToken(null);
    onUnauthorizedCallback?.();
  }

  if (!res.ok || !payload.success) {
    const err = !payload.success ? payload.error : null;
    throw new ApiRequestError(
      res.status,
      err?.code || 'REQUEST_FAILED',
      err?.message || `Request failed with status ${res.status}`,
      err?.details
    );
  }

  return payload.data;
}

const liveManagementApi = {
  login(email: string, password: string) {
    return request<LoginResponse>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      false
    );
  },

  getMe(signal?: AbortSignal) {
    return request<{ user: ManagementUser }>('/auth/me', { signal });
  },

  logout() {
    return request<{ logged_out: boolean }>('/auth/logout', { method: 'POST' });
  },

  getAdminUsers(signal?: AbortSignal) {
    return request<{ users: AdminUser[] }>('/admin/users', { signal });
  },

  createAdminUser(payload: CreateAdminUserPayload) {
    return request<{ user: AdminUser }>('/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateAdminUser(userId: string, payload: UpdateAdminUserPayload) {
    return request<{ user: AdminUser }>(
      `/admin/users/${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  getPublicStatus(signal?: AbortSignal) {
    return request<PublicSystemStatus>('/public/status', { signal }, false);
  },

  getHealth(signal?: AbortSignal) {
    return request<HealthResponse>('/health', { signal }, false);
  },

  getAdminSettings(signal?: AbortSignal) {
    return request<AdminSettingsPayload>('/admin/settings', { signal });
  },

  updateAdminSettings(payload: UpdateAdminSettingsPayload) {
    return request<AdminSettingsPayload>('/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getAdminHealth(signal?: AbortSignal) {
    return request<AdminHealthPayload>('/admin/health', { signal });
  },

  getAdminResetStatus(signal?: AbortSignal) {
    return request<AdminResetStatusPayload>('/admin/reset/status', { signal });
  },

  previewAdminReset(operation: ResetOperationSlug) {
    return request<AdminResetPreviewPayload>(
      `/admin/reset/${encodeURIComponent(operation)}/preview`,
      { method: 'POST' }
    );
  },

  executeAdminReset(
    operation: ResetOperationSlug,
    payload: AdminResetExecuteRequest,
    idempotencyKey: string
  ) {
    return request<AdminResetExecuteResponse>(
      `/admin/reset/${encodeURIComponent(operation)}`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(payload),
      }
    );
  },

  getAdminResetOperation(operationId: string, signal?: AbortSignal) {
    return request<AdminResetOperationDetail>(
      `/admin/reset/operations/${encodeURIComponent(operationId)}`,
      { signal }
    );
  },

  retryAdminResetStorage(operationId: string) {
    return request<AdminResetExecuteResponse>(
      `/admin/reset/operations/${encodeURIComponent(operationId)}/retry-storage`,
      { method: 'POST' }
    );
  },

  getAdminActivityLogs(
    params?: AdminActivityLogsQuery,
    signal?: AbortSignal
  ) {
    const query = new URLSearchParams();
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.cursor_seq) query.set('cursor_seq', String(params.cursor_seq));
    if (params?.search) query.set('search', params.search);
    if (params?.category) query.set('category', params.category);
    if (params?.action) query.set('action', params.action);
    if (params?.actor_type) query.set('actor_type', params.actor_type);
    if (params?.outcome) query.set('outcome', params.outcome);
    if (params?.roll_number) query.set('roll_number', params.roll_number);
    if (params?.subject_name) query.set('subject_name', params.subject_name);
    if (params?.startDate) query.set('startDate', params.startDate);
    if (params?.endDate) query.set('endDate', params.endDate);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return request<AdminActivityLogsResponse>(
      `/admin/activity-logs${suffix}`,
      { signal }
    );
  },

  async exportAdminActivityLogsCsv(
    params?: Omit<AdminActivityLogsQuery, 'limit' | 'cursor_seq'>
  ): Promise<{ blob: Blob; filename: string }> {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.category) query.set('category', params.category);
    if (params?.action) query.set('action', params.action);
    if (params?.actor_type) query.set('actor_type', params.actor_type);
    if (params?.outcome) query.set('outcome', params.outcome);
    if (params?.roll_number) query.set('roll_number', params.roll_number);
    if (params?.subject_name) query.set('subject_name', params.subject_name);
    if (params?.startDate) query.set('startDate', params.startDate);
    if (params?.endDate) query.set('endDate', params.endDate);
    const suffix = query.toString() ? `?${query.toString()}` : '';

    const token = getStoredToken();
    const res = await fetch(`${API_BASE_URL}/admin/activity-logs/export${suffix}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      if (res.status === 401 && onUnauthorizedCallback) onUnauthorizedCallback();
      let msg = `Export failed (HTTP ${res.status})`;
      try {
        const json = await res.json();
        if (json?.error?.message) msg = json.error.message;
      } catch {
        // ignore JSON parse error
      }
      throw new ApiRequestError(res.status, 'EXPORT_FAILED', msg);
    }
    const disposition = res.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/i);
    const filename = match?.[1] || 'classora-activity-logs.csv';
    const blob = await res.blob();
    return { blob, filename };
  },

  getStudents(active?: boolean, signal?: AbortSignal) {
    const query =
      active !== undefined ? `?active=${active ? 'true' : 'false'}` : '';
    return request<{ students: ManagementStudent[] }>(
      `/management/students${query}`,
      { signal }
    );
  },

  createStudent(rollNumber: string) {
    return request<{ student: ManagementStudent }>('/management/students', {
      method: 'POST',
      body: JSON.stringify({ roll_number: rollNumber }),
    });
  },

  updateStudent(
    studentId: string,
    payload: { roll_number?: string; is_active?: boolean }
  ) {
    return request<{ student: ManagementStudent }>(
      `/management/students/${encodeURIComponent(studentId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  previewStudentImport(csvText: string) {
    return request<CsvImportPreviewResponse>(
      '/management/students/import/preview',
      {
        method: 'POST',
        body: JSON.stringify({ csv_text: csvText }),
      }
    );
  },

  commitStudentImport(rollNumbers: string[]) {
    return request<CsvImportCommitResponse>(
      '/management/students/import/commit',
      {
        method: 'POST',
        body: JSON.stringify({ roll_numbers: rollNumbers }),
      }
    );
  },

  getSubjects(signal?: AbortSignal) {
    return request<{ subjects: ManagementSubject[] }>('/management/subjects', {
      signal,
    });
  },

  createSubject(name: string) {
    return request<{
      subject: Omit<ManagementSubject, 'progress'>;
    }>('/management/subjects', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  },

  updateSubject(
    subjectId: string,
    payload: { name?: string; student_uploads_enabled?: boolean }
  ) {
    return request<{
      subject: Omit<ManagementSubject, 'progress'>;
    }>(`/management/subjects/${encodeURIComponent(subjectId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  checkSubjectDeletion(subjectId: string, signal?: AbortSignal) {
    return request<SubjectDeletionCheckResponse>(
      `/management/subjects/${encodeURIComponent(subjectId)}/deletion-check`,
      { signal }
    );
  },

  deleteSubject(subjectId: string) {
    return request<{ deleted: boolean; subject_id: string }>(
      `/management/subjects/${encodeURIComponent(subjectId)}`,
      { method: 'DELETE' }
    );
  },

  getClassReadiness() {
    return request<{items:SubjectReadinessPayload[]}>('/management/readiness');
  },

  getSubjectReadiness(subjectId: string, signal?: AbortSignal) {
    return request<SubjectReadinessPayload>(
      `/management/subjects/${encodeURIComponent(subjectId)}/readiness`,
      { signal }
    );
  },

  getPresentationView(versionId: string, signal?: AbortSignal) {
    return request<PresentationViewerPayload>(
      `/presentations/${encodeURIComponent(versionId)}/view`,
      { signal },
      false
    );
  },

  getPresentationDownload(versionId: string) {
    return request<{ version_id: string; download_url: string; filename: string }>(
      `/presentations/${encodeURIComponent(versionId)}/download`,
      {},
      false
    );
  },

  completeUpload(id:string, secret:string) {
    return request('/uploads/sessions/'+encodeURIComponent(id)+'/complete',{method:'POST', headers:{'X-Upload-Session-Secret':secret}});
  },

  createPresentationUploadSession(
    body: {
      purpose: 'PRESENTATION';
      roll_number: string;
      subject_id: string;
      original_filename: string;
      expected_size_bytes: number;
    },
    idempotencyKey: string
  ) {
    return request<TopicUploadSessionResponse>('/uploads/sessions', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(body),
    });
  },

  listZipExports(subjectId: string, signal?: AbortSignal) {
    return request<{ exports: ZipExportJob[] }>(
      `/management/subjects/${encodeURIComponent(subjectId)}/zip-exports`,
      { signal }
    );
  },

  queueZipExport(subjectId: string) {
    return request<{ zip_export_id: string; status: 'queued'; queued_at: string }>(
      `/management/subjects/${encodeURIComponent(subjectId)}/zip-exports`,
      { method: 'POST' }
    );
  },

  getZipExportStatus(zipId: string, signal?: AbortSignal) {
    return request<ZipExportJob>(
      `/management/zip-exports/${encodeURIComponent(zipId)}`,
      { signal }
    );
  },

  downloadZipExport(zipId: string) {
    return request<{ download_url: string; filename: string; expires_at: string }>(
      `/management/zip-exports/${encodeURIComponent(zipId)}/download`
    );
  },

  listRecoverablePresentations(subject:string,student:string,signal?: AbortSignal) {
    return request<{ versions: RecoverablePresentationVersion[] }>(
      '/management/presentations/recoverable?subject_id='+subject+'&student_id='+student,
      { signal }
    );
  },

  restorePresentation(
    versionId: string,
    expectedActiveVersionId: string | null,
    confirmReplace = true
  ) {
    return request<{ version_id: string; status: 'active' }>(
      `/management/presentations/${encodeURIComponent(versionId)}/restore`,
      {
        method: 'POST',
        body: JSON.stringify({
          expected_active_version_id: expectedActiveVersionId,
          confirm_replace: confirmReplace,
        }),
      }
    );
  },

  getPublishedTopicAllocation(subjectId: string, signal?: AbortSignal) {
    return request<TopicAllocationPublicInfo>(
      `/public/subjects/${encodeURIComponent(subjectId)}/topic-allocation`,
      { signal },
      false
    );
  },

  getTopicAllocationVersions(subjectId: string, signal?: AbortSignal) {
    return request<{ versions: TopicAllocationVersion[] }>(
      `/management/subjects/${encodeURIComponent(subjectId)}/topic-allocations`,
      { signal }
    );
  },

  createTopicUploadSession(
    subjectId: string,
    body: { original_filename: string; expected_size_bytes: number },
    idempotencyKey: string
  ) {
    return request<TopicUploadSessionResponse>(
      `/management/subjects/${encodeURIComponent(subjectId)}/topic-allocations/upload-sessions`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(body),
      }
    );
  },

  publishTopicAllocation(
    versionId: string,
    expectedPublishedVersionId: string | null
  ) {
    return request<{ version_id: string; status: 'published'; published_at: string }>(
      `/management/topic-allocations/${encodeURIComponent(versionId)}/publish`,
      {
        method: 'POST',
        body: JSON.stringify({
          expected_published_version_id: expectedPublishedVersionId,
        }),
      }
    );
  },

  unpublishTopicAllocation(versionId: string) {
    return request<{ version_id: string; status: 'unpublished'; unpublished_at: string }>(
      `/management/topic-allocations/${encodeURIComponent(versionId)}/unpublish`,
      { method: 'POST' }
    );
  },

  deleteTopicAllocationVersion(versionId: string, confirm = true) {
    return request<{ removed_count: number }>(
      `/management/topic-allocations/${encodeURIComponent(versionId)}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ confirm }),
      }
    );
  },
};

export const managementApi = liveManagementApi;
