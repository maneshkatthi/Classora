# Classora — Shared API Contracts

> **Admin scope override** — [Four-card requirements](../docs/FEATURES.md#admin), [API restrictions](../docs/API_PLAN.md#admin-boundaries) and [implementation and acceptance plan](../docs/ROADMAP.md#admin-implementation-plan) supersede all conflicting Admin instructions below. Broader Admin features, APIs and release checks are historical only. No additional Admin feature is authorized.

This document is the shared API contract reference for **Antigravity** (Backend), **OpenCode** (Frontends), and **Cursor** (Independent QA). It is derived from the actual mounted routes in `backend/src/` and the frontend API clients in `student-portal/` and `management-portal/`.

---

## A. Purpose and Rules

- **Purpose:** Prevent backend and frontend agents from introducing incompatible request shapes, response envelopes, auth headers, or error-handling assumptions.
- **Primary Reference for Current Behavior:** Actual mounted Express routes (`backend/src/app.js` and `backend/src/routes/*.js`) are the source of truth for what is currently implemented. [docs/API_DOCUMENTATION.md](../docs/API_DOCUMENTATION.md) (`v1.0`) is a pre-implementation design specification and differs in several places (see Section H).
- **Coordination Rule:** Never silently change an endpoint path, request/response shape, status code, or error code. Follow the Contract Change Protocol in Section G.

---

## B. API Architecture

- **Base Path:** `/api/v1` (mounted in [backend/src/app.js](../backend/src/app.js)).
- **Local Development Proxy:** Both [student-portal/vite.config.ts](../student-portal/vite.config.ts) and [management-portal/vite.config.ts](../management-portal/vite.config.ts) proxy `/api/v1` to `http://localhost:4000` when `VITE_API_BASE_URL` is empty.
- **Production Configuration:** Frontends set `VITE_API_BASE_URL` (e.g., `https://<backend>.onrender.com/api/v1`). Backend enforces strict origin allowlisting via `STUDENT_PORTAL_ORIGIN` and `MANAGEMENT_PORTAL_ORIGIN` (`backend/src/middleware/cors.js`).
- **Responsibilities:**
  - **Backend (`backend/`):** Validates inputs (`zod`), enforces auth/roles/write-gate, executes short `service_role` DB transactions (`withServiceRoleTx`), issues TUS upload capabilities and signed URLs, and returns standardized envelopes.
  - **Frontends (`student-portal/`, `management-portal/`):** Call `/api/v1/*` via `studentApi` / `managementApi`, handle `ApiRequestError`, and never connect directly to PostgreSQL or hold `service_role` keys.

---

## C. Authentication and Authorization

| Role / Context | Mechanism | Enforcement |
|---|---|---|
| **Public / Student** | Roll-number selection (`students.is_active = true`); no password/PIN/OTP | Public routes (`/api/v1/public/*`, `/api/v1/health`, `/api/v1/presentations/:versionId/view`, `/download`, `/preview-status`). |
| **CR** | `Authorization: Bearer <supabase_jwt>` | `requireManagementAuth()` verifies JWT via `supabaseAdmin.auth.getUser(token)`, extracts `session_id`, and calls `public.authorize_management_session(session_id, null)` (enforces `CR` or `ADMIN`, `is_active = true`, `revoked_at IS NULL`, and 30-minute inactivity timeout). |
| **ADMIN** | `Authorization: Bearer <supabase_jwt>` | `requireManagementAuth('ADMIN')` enforces `role === 'ADMIN'` in addition to active session and 30-minute inactivity checks. |
| **Optional Management Auth** | `Authorization: Bearer <supabase_jwt>` (when present) | `resolveOptionalManagementAuth(req)` on `POST /api/v1/uploads/sessions` and `DELETE /api/v1/presentations/:versionId` distinguishes CR/Admin actions from Student actions. |
| **Upload Session Secret** | `X-Upload-Session-Secret: <secret>` | Required on student upload session `heartbeat`, `complete`, `cancel`, and `GET /:sessionId` when not authenticated as CR/Admin. |

- **Frontend Token Storage:** `management-portal/src/lib/api.ts` stores the bearer token in `sessionStorage` (`classora.management.token`) and clears it automatically on HTTP `401`.

---

## D. Standard Request and Response

- **Request Headers:**
  - `Content-Type: application/json` (for JSON bodies)
  - `Authorization: Bearer <token>` (CR/Admin endpoints)
  - `Idempotency-Key: <key>` (upload session creation, System Reset execution)
  - `X-Upload-Session-Secret: <secret>` (student upload session mutations/status)
  - `X-Request-Id: <uuid>` (optional; generated/echoed by `requestIdMiddleware`)
- **Success Envelope (`backend/src/utils/response.js`):**
  ```json
  {
    "success": true,
    "data": {},
    "meta": {
      "request_id": "uuid-or-null",
      "timestamp_ist": "2026-12-05T17:30:00.000+05:30"
    }
  }
  ```
- **Error Envelope (`backend/src/middleware/errorHandler.js`):**
  ```json
  {
    "success": false,
    "error": {
      "code": "ERROR_CODE",
      "message": "Human-readable message",
      "details": {}
    },
    "meta": {
      "request_id": "uuid-or-null",
      "timestamp_ist": "2026-12-05T17:30:00.000+05:30"
    }
  }
  ```
- **Validation & Common Error Codes:**
  - Zod validation (`middleware/validate.js`) → `400 VALIDATION_ERROR` with `details.issues`.
  - Unmatched route → `404 ROUTE_NOT_FOUND`.
  - Malformed JSON → `400 INVALID_JSON`.
  - Auth/session errors (`middleware/auth.js`) → `401 AUTH_REQUIRED`, `401 INVALID_TOKEN`, `401 MANAGEMENT_SESSION_EXPIRED`, `401 MANAGEMENT_SESSION_REVOKED`, `403 ACCOUNT_DISABLED`, `403 INSUFFICIENT_ROLE`, `403 ACCOUNT_NOT_PROVISIONED`.
  - PostgreSQL constraint mappings (`errorHandler.js`) → `409 DUPLICATE_CONFLICT` (`23505`), `409 REFERENCE_CONFLICT` (`23503`), `403 INSUFFICIENT_PRIVILEGE` (`42501`), `500 INTERNAL_SERVER_ERROR`.

---

## E. Endpoint Contract Register

All paths below are prefixed with `/api/v1`.

### 1. Authentication & Health (`auth.routes.js`, `health.routes.js`)

| Method | Mounted Path | Access | Request / Notes | Frontend Client (`managementApi`) |
|---|---|---|---|---|
| `GET` | `/health` | Public | Liveness & DB check | `getHealth` (and `studentApi` proxy) |
| `POST` | `/auth/login` | Public | Body: `{ email, password }` → `{ access_token, user }` | `login` |
| `POST` | `/auth/logout` | CR / Admin | Revokes active `management_sessions` row | `logout` |
| `GET` | `/auth/me` | CR / Admin | Returns current `ManagementUser` | `getMe` |

### 2. Students (`students.routes.js`)

| Method | Mounted Path | Access | Request / Notes | Frontend Client (`managementApi`) |
|---|---|---|---|---|
| `GET` | `/management/students` | CR / Admin | Query: `?active=true\|false` | `getStudents` |
| `POST` | `/management/students` | CR / Admin | Body: `{ roll_number }` | `createStudent` |
| `PATCH` | `/management/students/:studentId` | CR / Admin | Body: `{ roll_number?, is_active? }` | `updateStudent` |
| `POST` | `/management/students/import/preview` | CR / Admin | Body: `{ csv_text }` | `previewStudentImport` |
| `POST` | `/management/students/import/commit` | CR / Admin | Body: `{ roll_numbers: string[] }` | `commitStudentImport` |

### 3. Subjects (`subjects.routes.js`)

| Method | Mounted Path | Access | Request / Notes | Frontend Client (`managementApi`) |
|---|---|---|---|---|
| `GET` | `/management/subjects` | CR / Admin | Lists subjects with progress counts | `getSubjects` |
| `POST` | `/management/subjects` | CR / Admin | Body: `{ name }` | `createSubject` |
| `PATCH` | `/management/subjects/:subjectId` | CR / Admin | Body: `{ name?, student_uploads_locked? }` | `updateSubject` |
| `GET` | `/management/subjects/:subjectId/deletion-check` | CR / Admin | Checks blockers before subject deletion | `checkSubjectDeletion` |
| `DELETE` | `/management/subjects/:subjectId` | CR / Admin | Deletes subject (blocked if allocations exist) | `deleteSubject` |

### 4. Public Endpoints (`public.routes.js`)

| Method | Mounted Path | Access | Request / Notes | Frontend Client |
|---|---|---|---|---|
| `GET` | `/public/status` | Public | Returns `global_pause`, `maintenance_enabled`, `maintenance_message`, `system_reset_in_progress` | `studentApi.getStatus`, `managementApi.getPublicStatus` |
| `GET` | `/public/students` | Public | Active students (`roll_number` list) | `studentApi.getStudents` |
| `GET` | `/public/subjects` | Public | Subjects list | `studentApi.getSubjects` |
| `GET` | `/public/subjects/:subjectId/presentations` | Public | Query: `?roll_number=...` (optional filter) | `studentApi.getSubjectPresentations` |
| `GET` | `/public/subjects/:subjectId/topic-allocation` | Public | Published topic allocation PDF info | `studentApi.getTopicAllocation`, `managementApi.getPublishedTopicAllocation` |

### 5. Upload Sessions (`uploads.routes.js`)

| Method | Mounted Path | Access | Request / Notes | Frontend Client |
|---|---|---|---|---|
| `POST` | `/uploads/sessions` | Public or CR/Admin | Body: `subject_id`, `roll_number`, `original_filename`, `mime_type`, `file_size_bytes`, `idempotency_key` (or `Idempotency-Key` header) | `studentApi.createUploadSession`, `managementApi.createPresentationUploadSession` |
| `POST` | `/uploads/sessions/:sessionId/heartbeat` | Secret / CR/Admin | Header: `X-Upload-Session-Secret`; body: `{ bytes_uploaded }` | `studentApi.sendUploadHeartbeat` |
| `POST` | `/uploads/sessions/:sessionId/complete` | Secret / CR/Admin | Header: `X-Upload-Session-Secret`; magic-byte check + atomic commit | `studentApi.completeUploadSession` *(Management modals call `fetch` directly — F-07)* |
| `POST` | `/uploads/sessions/:sessionId/cancel` | Secret / CR/Admin | Header: `X-Upload-Session-Secret` | `studentApi.cancelUploadSession` |
| `GET` | `/uploads/sessions/:sessionId` | Secret / CR/Admin | Returns upload session status | — |

### 6. Presentations and Recovery (`presentations.routes.js`)

| Method | Mounted Path | Access | Request / Notes | Frontend Client |
|---|---|---|---|---|
| `GET` | `/presentations/:versionId/view` | Public | Returns viewer mode (`NATIVE_PDF`, `PDF_PREVIEW`, `OFFICE_VIEWER`, `DOWNLOAD_FALLBACK`) + signed URL | `studentApi.getPresentationView`, `managementApi.getPresentationView` |
| `GET` | `/presentations/:versionId/download` | Public | Returns signed download URL + readable filename | `studentApi.getPresentationDownload`, `managementApi.getPresentationDownload` |
| `GET` | `/presentations/:versionId/preview-status` | Public | Returns preview conversion status | — |
| `DELETE` | `/presentations/:versionId` | Public (with `roll_number`) or CR/Admin | Soft-deletes active presentation version | `studentApi.deletePresentation` |
| *(Unmounted)* | `/management/presentations/recoverable` & `/:versionId/restore` | — | **Called by `managementApi`, not mounted in `backend/src/app.js`** (see Section H) | `managementApi.listRecoverablePresentations`, `restorePresentation` |

### 7. Topic Allocations (`topicAllocations.routes.js`)

| Method | Mounted Path | Access | Request / Notes | Frontend Client (`managementApi`) |
|---|---|---|---|---|
| `GET` | `/management/subjects/:subjectId/topic-allocations` | CR / Admin | Lists all topic allocation versions for subject | `getTopicAllocationVersions` |
| `POST` | `/management/subjects/:subjectId/topic-allocations/upload-sessions` | CR / Admin | Reserves TUS upload for topic PDF | `createTopicUploadSession` |
| `POST` | `/management/topic-allocations/:versionId/publish` | CR / Admin | Publishes or republishes a topic allocation version | `publishTopicAllocation` |
| `POST` | `/management/topic-allocations/:versionId/unpublish` | CR / Admin | Unpublishes active topic allocation | `unpublishTopicAllocation` |
| `DELETE` | `/management/topic-allocations/:versionId` | CR / Admin | Deletes draft or confirmed version | `deleteTopicAllocationVersion` |

### 8. Seminar Completion (`subjects.routes.js`)

| Method | Mounted Path | Access | Request / Notes | Frontend Client (`managementApi`) |
|---|---|---|---|---|
| `GET` | `/management/subjects/:subjectId/readiness` | CR / Admin | Returns per-student submission & completion readiness rows | `getSubjectReadiness` |
| `PUT` | `/management/subjects/:subjectId/students/:studentId/completion` | CR / Admin | Marks seminar presentation Done | `markSeminarDone` |
| `DELETE` | `/management/subjects/:subjectId/students/:studentId/completion` | CR / Admin | Undoes seminar Done status | `undoSeminarDone` |

### 9. ZIP Exports (`zipExports.routes.js`)

| Method | Mounted Path | Access | Request / Notes | Frontend Client (`managementApi`) |
|---|---|---|---|---|
| `POST` | `/management/subjects/:subjectId/zip-exports` | CR / Admin | Queues async subject ZIP export job | `queueZipExport` |
| `GET` | `/management/subjects/:subjectId/zip-exports` | CR / Admin | Lists ZIP export jobs for subject | `listZipExports` |
| `GET` | `/management/zip-exports/:zipId` | CR / Admin | Polls ZIP job status (`queued`, `running`, `ready`, `failed`) | `getZipExportStatus` |
| `GET` | `/management/zip-exports/:zipId/download` | CR / Admin | Returns signed ZIP download URL | `downloadZipExport` |

### 10. Activity Logs (`adminActivityLogs.routes.js`)

| Method | Mounted Path | Access | Request / Notes | Frontend Client (`managementApi`) |
|---|---|---|---|---|
| `GET` | `/admin/activity-logs` | Admin | Cursor-paginated logs (`cursor_seq`, `limit`, `action`, `actor_type`, `outcome`, `roll_number`, `subject_name`) | `getAdminActivityLogs` |
| `GET` | `/admin/activity-logs/export` | Admin | Streams CSV export of filtered activity logs | `exportAdminActivityLogsCsv` |

### 11. Admin Users (`adminUsers.routes.js`)

| Method | Mounted Path | Access | Request / Notes | Frontend Client (`managementApi`) |
|---|---|---|---|---|
| `GET` | `/admin/users` | Admin | Lists CR and Admin accounts | `getAdminUsers` |
| `POST` | `/admin/users` | Admin | Body: `CreateAdminUserPayload` | `createAdminUser` |
| `PATCH` | `/admin/users/:userId` | Admin | Body: `UpdateAdminUserPayload` (`is_active`, `role`, etc.) | `updateAdminUser` |

### 12. Admin System Settings & Health (`adminSystem.routes.js`)

| Method | Mounted Path | Access | Request / Notes | Frontend Client (`managementApi`) |
|---|---|---|---|---|
| `GET` | `/admin/settings` | Admin | Returns `AdminSettingsPayload` | `getAdminSettings` |
| `PATCH` | `/admin/settings` | Admin | Updates `global_pause`, `maintenance_enabled`, `maintenance_message` | `updateAdminSettings` |
| `GET` | `/admin/health` | Admin | Returns DB, storage, `gate_mode`, open upload sessions, failures | `getAdminHealth` |

### 13. System Reset (`adminReset.routes.js`)

| Method | Mounted Path | Access | Request / Notes | Frontend Client (`managementApi`) |
|---|---|---|---|---|
| `GET` | `/admin/reset/status` | Admin | Returns `AdminResetStatusPayload` (`infrastructure_ready`, `execution_enabled`, `secret_configured`, `gate_mode`, `last_completed_operation`) | `getAdminResetStatus` |
| `POST` | `/admin/reset/:operation/preview` | Admin | `:operation` ∈ `submissions \| topic-allocations \| subjects \| full-wipe` | `previewAdminReset` |
| `POST` | `/admin/reset/:operation` | Admin | Requires `Idempotency-Key`, `preview_id`, `password`, `destructive_secret`, `confirmation_phrase`, `backup_reference` | `executeAdminReset` |
| `GET` | `/admin/reset/operations/:operationId` | Admin | Returns `AdminResetOperationDetail` | `getAdminResetOperation` |
| `POST` | `/admin/reset/operations/:operationId/retry-storage` | Admin | Retries post-PNR storage cleanup | `retryAdminResetStorage` |

---

## F. Shared Data Types

- **Envelopes (both portals):** `ApiMeta`, `ApiErrorPayload`, `ApiResponse<T>`.
- **Student Portal (`student-portal/src/types/api.ts`):** `SystemStatus`, `PublicStudent`, `PublicSubject`, `SubmissionReadiness` (`'Submitted' | 'Problem' | 'Pending'`), `PreviewStatus`, `PresentationFormat` (`'PDF' | 'PPT' | 'PPTX'`), `PublicPresentation`, `TopicAllocationInfo`, `UploadSessionStatus`, `CreateUploadSessionResponse`, `CompleteUploadResponse`, `ViewerMode` (`'NATIVE_PDF' | 'PDF_PREVIEW' | 'OFFICE_VIEWER' | 'DOWNLOAD_FALLBACK'`), `PresentationViewerPayload`, `PresentationDownloadPayload`, `DeletePresentationPayload`.
- **Management Portal (`management-portal/src/types/api.ts`):** `ManagementRole` (`'CR' | 'ADMIN'`), `ManagementUser`, `AdminUser`, `AdminSettingsPayload`, `AdminHealthPayload`, `AdminActivityLogItem`, `AdminActivityLogsResponse`, `ManagementStudent`, `ManagementSubject`, `SubjectReadinessRow`, `SubjectReadinessPayload`, `TopicAllocationVersion`, `ZipExportJob`, `RecoverablePresentationVersion`, `ResetOperationSlug`, `AdminResetStatusPayload`, `AdminResetPreviewPayload`, `AdminResetExecuteRequest`, `AdminResetExecuteResponse`, `AdminResetOperationDetail`.

---

## G. Contract Change Protocol

1. Identify the required contract change.
2. Backend owner (**Antigravity**) proposes the change (route, payload, status/error codes, DB impact).
3. Frontend owner (**OpenCode**) reviews integration impact across `student-portal/` and `management-portal/`.
4. **Project Owner** approves any breaking or architectural changes.
5. Backend and frontend implementations are coordinated.
6. Tests verify both sides (`backend/tests/*.test.js` + frontend `typecheck`/`build`/tests).
7. This document (`project-management/API_CONTRACTS.md`) and `docs/API_DOCUMENTATION.md` are updated to match.

---

## H. Known Contract Discrepancies

| Discrepancy | Evidence | Status |
|---|---|---|
| **Recoverable presentations endpoints unmounted** | `management-portal/src/lib/api.ts:478-500` calls `GET /management/presentations/recoverable` and `POST /management/presentations/:versionId/restore`, which are **not mounted** in `backend/src/app.js` or `presentations.routes.js`. | **Requires investigation / decision** (implement backend routes or remove unused client calls). |
| **Reset route path & UI disconnect** | `docs/API_DOCUMENTATION.md` & `A01_ADMIN_DASHBOARD_API_GAPS.md` cite `/admin/wipe/*`; `backend/src/app.js` mounts `/api/v1/admin/reset/*`; `managementApi` has reset methods, but `AdminSystemResetPage.tsx` hardcodes `RESET_SERVICE_AVAILABLE = false` (Audit F-01). | **Pending** (`FE-M-001` on `TASK_BOARD.md`). |
| **Reset activity log action name mismatch** | `AdminSystemResetPage.tsx:117-120` queries `action: 'SYSTEM_RESET_COMPLETED'`, while `resetExecution.service.js:287` writes `WIPE_COMPLETED` (Audit F-06). | **Pending** (`FE-M-001` on `TASK_BOARD.md`). |
| **Stale "API unavailable" UI claims** | `AdminDashboardPage.tsx` and `AdminSystemPage.tsx` state `/admin/activity-logs`, `/admin/health`, and `PATCH /admin/settings` are unmounted, contradicting mounted routes in `app.js` (Audit F-02, F-05). | **Pending** (`FE-M-002` on `TASK_BOARD.md`). |
| **Management TUS upload bypass** | `CrUploadModal.tsx` and `TopicUploadModal.tsx` bypass `managementApi` for upload completion (`fetch` + manual single-PATCH TUS) instead of `tus-js-client` + central API client (Audit F-07). | **Pending** (`FE-M-003` on `TASK_BOARD.md`). |

---

## I. Verification Status

- **Verified Implementation (code inspected):** Route mounts in `backend/src/app.js`, handlers in `backend/src/routes/*.js`, response/error envelopes in `utils/response.js` & `middleware/errorHandler.js`, and client methods/types in `student-portal/src/lib/api.ts` and `management-portal/src/lib/api.ts`.
- **Documented but Not Runtime-Verified Here:** Live HTTP execution of all 8 suites in `backend/tests/*.test.js` (`BE-001` on `TASK_BOARD.md`) and live browser E2E flows across both portals.
- **Known Mismatches:** Listed in Section H above.
- **Planned / Conditional Functionality:** Server-side PPT/PPTX-to-PDF conversion (`PDF_PREVIEW`) remains conditional on `REL-001` (Teachmint X field validation).
