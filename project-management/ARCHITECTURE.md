# Classora — Agent Technical Architecture Reference

> **Admin scope override** — [Four-card requirements](../docs/FEATURES.md#admin), [API restrictions](../docs/API_PLAN.md#admin-boundaries) and [implementation and acceptance plan](../docs/ROADMAP.md#admin-implementation-plan) supersede all conflicting Admin instructions below. Broader Admin features, APIs and release checks are historical only. No additional Admin feature is authorized.

This document is a concise technical reference for AI coding agents working in the **Classora** (`class ppt/`) repository. It complements [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) with operational details, data flows, code-level boundaries, and verified vs. unverified status.

---

## 1. System Overview

**Classora** (Class Seminar Upload & Management System) is a centralized web application for a single college class to manage individual student seminar presentations (`PDF`, `PPT`, `PPTX`), enabling direct browser presentation on a classroom smart board (Teachmint X + Chrome) without USB transfers.

It consists of three application components sharing one PostgreSQL database, private object storage, and authentication service:

1. **`backend/` (`seminar-system-backend`)** — Express.js REST API acting as the privileged gateway to PostgreSQL, Supabase Storage, and Supabase Auth.
2. **`student-portal/` (`classora-student-portal`)** — Public Student & Smart Board React SPA for roll-number selection, subject-wise TUS uploads, class browsing, and fullscreen presentation viewing.
3. **`management-portal/` (`classora-management-portal`)** — Authenticated CR & Admin React SPA for roster/subject management, topic allocations, submission & readiness tracking, async ZIP exports, activity logs, system settings, and 4-mode System Reset.

---

## 2. Repository Structure

```text
class ppt/
├── backend/
│   ├── src/
│   │   ├── app.js                 # Express app, Helmet, CORS, Request ID, /api/v1 mounts
│   │   ├── server.js              # HTTP server entrypoint (default PORT=4000)
│   │   ├── config/                # env.js (startup validation), db.js (pg pool + withServiceRoleTx), supabase.js
│   │   ├── middleware/            # auth.js, cors.js, errorHandler.js, requestId.js, validate.js
│   │   ├── routes/                # 13 modular /api/v1 route files
│   │   ├── services/              # resetInfrastructure.service.js, resetExecution.service.js
│   │   └── utils/                 # errors.js, pgErrors.js, response.js (sendSuccess/IST), zipBuilder.js
│   ├── tests/                     # 8 Node test suites (node --test --test-concurrency=1 tests/*.test.js)
│   └── .env.example               # Backend env template
├── student-portal/
│   ├── src/
│   │   ├── pages/                 # RollSelectionPage, DashboardPage, BrowseClassPage, PresentationViewerPage
│   │   ├── components/            # ClassoraHeader, SubjectUploadControl, TopicAllocationModal, ui/
│   │   ├── lib/                   # api.ts, uploadManager.ts (tus-js-client), format.ts, utils.ts
│   │   ├── styles/tokens.css      # Design tokens
│   │   └── types/api.ts           # Shared Student Portal API types
│   └── vite.config.ts             # Dev server :5173, proxies /api/v1 -> http://localhost:4000
├── management-portal/
│   ├── src/
│   │   ├── pages/                 # Login, CR pages (Dashboard, Students, Subjects, Topics, Submissions, Readiness)
│   │   │                          # & Admin pages (AdminDashboard, AdminUsers, AdminSystem, AdminActivityLogs, AdminSystemReset)
│   │   ├── components/            # Feature modals/drawers (reset/, students/, subjects/, submissions/, topics/, users/, ui/)
│   │   ├── context/               # ManagementDataContext.tsx
│   │   ├── lib/                   # api.ts, activityFormat.ts, format.ts, systemStatus.ts, utils.ts
│   │   ├── styles/tokens.css      # Design tokens
│   │   └── types/api.ts           # Shared Management Portal API types
│   └── vite.config.ts             # Dev server :5174, proxies /api/v1 -> http://localhost:4000
├── docs/                          # Authoritative specs, API docs, DB architecture, audits, migrations 001–011, DB tests
├── project-management/            # Agent governance: TEAM_ROLES.md, TASK_BOARD.md, ARCHITECTURE.md
└── AGENTS.md                      # Root AI agent instruction manual
```

---

## 3. Technology Stack

- **Package Manager:** `npm` (with `package-lock.json` in `backend/`, `student-portal/`, `management-portal/`, and `docs/database/tests/`).
- **Backend:** Node.js (ESM `"type": "module"`), Express `^4.21.2`, `pg ^8.13.1`, `@supabase/supabase-js ^2.49.1`, `zod ^3.24.1`, `helmet ^8.0.0`, `cors ^2.8.5`, `supertest ^7.0.0`, `node --test`.
- **Frontends:** React `^19.0.0`, TypeScript `^5.7.3`, Vite `^6.1.1`, Tailwind CSS v4 (`@tailwindcss/vite ^4.0.9`), `react-router-dom ^7.2.0`, `lucide-react ^0.475.0`, `tus-js-client ^4.3.1` (`student-portal/` only).
- **Infrastructure:** Supabase PostgreSQL (business state), Private Supabase Storage (`seminar-files` bucket), Supabase Auth (CR and Admin accounts).

---

## 4. System Architecture

Both React SPAs communicate exclusively with the Express backend under `/api/v1` (via Vite's `/api/v1` proxy in local dev when `VITE_API_BASE_URL` is empty, or `VITE_API_BASE_URL` in deployed environments). Neither frontend connects directly to PostgreSQL or holds `SUPABASE_SERVICE_ROLE_KEY`. Binary file uploads go directly from the browser to Supabase Storage using backend-issued TUS capabilities, while metadata and state transitions are committed atomically by Express.

```mermaid
flowchart LR
  SP["Student Portal\n(React + Vite, :5173)"] -->|"HTTPS /api/v1"| API["Express Backend\n(Node.js ESM, :4000)"]
  MP["Management Portal\n(React + Vite, :5174)"] -->|"HTTPS /api/v1 + Bearer JWT"| API
  SP -->|"Resumable TUS (tus-js-client)"| ST["Supabase Storage\n(Private: seminar-files)"]
  MP -->|"TUS Upload (CR / Topic)"| ST
  API -->|"withServiceRoleTx (SET LOCAL ROLE service_role)"| DB["Supabase PostgreSQL\n(Migrations 001–011)"]
  API -->|"Signed URLs, Object Checks, ZIP Upload"| ST
  API -->|"JWT & Session Verification"| AUTH["Supabase Auth"]
```

---

## 5. Data Flow

- **Student Roll-Number Selection:** `RollSelectionPage` fetches active students (`GET /api/v1/public/students`) and system status (`GET /api/v1/public/status`). No password, PIN, OTP, or student name is collected; selected `roll_number` is held in client state/URL.
- **Student Seminar Upload:** `uploadManager.ts` requests an upload session (`POST /api/v1/uploads/sessions`), receives an opaque `storage_objects` key, capability/signature, and `upload_session_secret`, streams chunks directly to Supabase Storage via `tus-js-client` (with 15s heartbeats), and commits atomically (`POST /api/v1/uploads/sessions/:id/complete` with `X-Upload-Session-Secret`).
- **CR / Admin Authentication:** `LoginPage` authenticates via `POST /api/v1/auth/login`; the backend verifies credentials with Supabase Auth and `public.authorize_management_session`, enforcing a 30-minute server-side inactivity timeout. `management-portal/src/lib/api.ts` stores the bearer token in `sessionStorage` (`classora.management.token`) and clears it on `401`.
- **Topic Allocation & Publishing:** CR/Admin uploads a topic PDF (`topicAllocations.routes.js` + `TopicUploadModal.tsx`) as a `draft`, previews it (`TopicPreviewModal.tsx`), and publishes/republishes/restores versions (`subject_topic_files` + `subject_topic_file_versions`).
- **Presentation Viewing:** `PresentationViewerPage` calls `GET /api/v1/presentations/:versionId/view`. The backend returns one of `NATIVE_PDF` (signed URL), `PDF_PREVIEW`, `OFFICE_VIEWER` (Microsoft Office Online embed over a 1-hour signed URL), or `DOWNLOAD_FALLBACK`.
- **ZIP Export:** CR/Admin triggers `POST /api/v1/management/subjects/:subjectId/zip-exports`. The backend creates a `public.zip_exports` job (`queued → running → ready`, enforced by Migration `011`), streams active subject files into a ZIP via `zipBuilder.js`, uploads to `seminar-files`, and returns a signed download URL.
- **Activity Logging:** Backend workflows insert immutable records into `public.activity_logs` (`sequence_number` + UTC `TIMESTAMPTZ`, formatted as IST). Admins query cursor-paginated logs and export CSV via `GET /api/v1/admin/activity-logs`.
- **System Reset:** Backend mounts `/api/v1/admin/reset` (`status`, `/:operation/preview`, `/:operation`, `/operations/:operationId`, `/operations/:operationId/retry-storage`) backed by `resetInfrastructure.service.js` and `resetExecution.service.js`. *(Note: `AdminSystemResetPage.tsx` currently hardcodes `RESET_SERVICE_AVAILABLE = false` — tracked in `FE-M-001`.)*

---

## 6. API Integration

- **`/api/v1` Structure (`backend/src/app.js`):**
  - Public & Health: `/api/v1/health`, `/api/v1/public`
  - Auth: `/api/v1/auth`
  - Management (CR & Admin): `/api/v1/management/students`, `/api/v1/management/subjects`, `/api/v1/management` (`topicAllocations`, `zipExports`)
  - Uploads & Presentations: `/api/v1/uploads/sessions`, `/api/v1/presentations`
  - Admin-only: `/api/v1/admin/users`, `/api/v1/admin/activity-logs`, `/api/v1/admin/reset`, `/api/v1/admin` (`adminSystemRouter`)
- **Frontend Clients:** [student-portal/src/lib/api.ts](../student-portal/src/lib/api.ts) and [management-portal/src/lib/api.ts](../management-portal/src/lib/api.ts).
- **Conventions (`backend/src/utils/response.js`):** All JSON responses wrap payloads in `{ success: true, data, meta: { request_id, timestamp_ist } }` or `{ success: false, error: { code, message, details }, meta }`. Timestamps are stored in UTC and returned with IST (`+05:30`).
- **Validation & Errors:** Request payloads are validated with Zod (`middleware/validate.js`); errors flow through `AppError` (`utils/errors.js`), `pgErrors.js`, and `errorHandler.js`.
- **Reference:** [docs/API_DOCUMENTATION.md](../docs/API_DOCUMENTATION.md) (see Section 12 note on pre-implementation vs. mounted routes).

---

## 7. Database Architecture

- **Source of Truth:** Supabase PostgreSQL owns all business state; object storage owns binary file bytes.
- **Core Entities:** `students`, `subjects`, `submission_slots`, `submission_versions`, `storage_objects`, `upload_sessions`, `subject_topic_files`, `subject_topic_file_versions`, `presentation_completions`, `zip_exports`, `users`, `management_sessions`, `activity_logs`, `system_settings`, `system_write_gate`, `wipe_operations`, `wipe_operation_items`.
- **Migrations:** Numbered SQL files `001_foundation.sql` through `011_zip_export_start_fix.sql` in `docs/database/migrations/`.
- **RLS & Security Model:** RLS is enabled on all `public` tables with zero permissive policies; `anon`, `authenticated`, and `PUBLIC` have zero privileges on `public` tables, sequences, and functions.
- **`withServiceRoleTx` (`backend/src/config/db.js`):** Every backend query runs inside a transaction with `SET LOCAL ROLE service_role`, `lock_timeout = '5s'`, and `statement_timeout = '15s'`, ensuring runtime never executes as `postgres` owner while keeping transactions short.
- **Detailed Rules:** See [docs/DB_Architecture.md](../docs/DB_Architecture.md).

---

## 8. File Storage and Upload Architecture

- **Private Bucket:** All binaries reside in Supabase Storage bucket `seminar-files` (`public = false`, `0` public `storage.objects` policies).
- **Two-Phase TUS Flow:**
  1. **Reserve:** Backend creates a `storage_objects` record + `upload_sessions` row (2-hour absolute lifetime from `started_at`, 30-minute no-progress timeout) and returns a signed TUS capability + `upload_session_secret`.
  2. **Upload:** Browser uploads chunks directly to Supabase Storage via TUS (`student-portal/src/lib/uploadManager.ts` uses `tus-js-client` with 6 MB chunks, retries, and 15s heartbeats; `management-portal` modals currently use manual single-PATCH TUS — tracked in `FE-M-003`).
  3. **Commit:** Backend verifies object existence and magic bytes (`PDF`, `PPT`, `PPTX`) before atomically activating the `submission_versions` row (`begin_upload_completion` → `finish_upload_completion`).
- **Opaque Keys:** Storage object keys use opaque UUID-based paths (`presentations/<uuid>`, etc.) and never expose student roll numbers or subject names; human-readable names (`{ROLL_NUMBER} - {SUBJECT_NAME}.{ext}`) are applied only on download headers.

---

## 9. Security Boundaries

- **Role Matrix:**
  - **Student (Public):** Roll-number selection only; can upload/replace/delete/view/download presentations for active roll numbers; cannot see completion (`Done`/`Not Done`) status.
  - **CR:** Authenticated via Supabase Auth + `management_sessions`; manages students, subjects, topic allocations, submissions, readiness, and ZIP exports.
  - **Admin:** Authenticated via Supabase Auth + `management_sessions`; full CR capabilities plus user lifecycle, activity logs, system settings (`global_pause`, maintenance), and System Reset.
- **Privileged Gateway:** `service_role` bypasses RLS, so Express middleware (`requireManagementAuth`, Zod validation, `system_write_gate` checks) enforces all authorization.
- **Secret Hygiene:** `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `TEST_DATABASE_URL`, and `DESTRUCTIVE_WIPE_SECRET` are strictly server-side (`backend/.env`, gitignored). Frontends use `VITE_*` variables only.
- **Write Gate & Reset Safeguards:** `system_write_gate` freezes normal writes during reset operations. Reset execution requires Admin re-authentication, `preview_id`, `DESTRUCTIVE_WIPE_SECRET`, exact confirmation phrase, `backup_reference`, `Idempotency-Key`, and post-PNR recovery tracking (`retry-storage`).

---

## 10. Module Ownership

Per [project-management/TEAM_ROLES.md](./TEAM_ROLES.md) (proposed initial assignment):
- **Antigravity:** `backend/` (routes, middleware, services, config, utils, tests) and `docs/database/` (migrations & DB test scripts).
- **OpenCode:** `student-portal/` and `management-portal/` (pages, components, context, API clients, typecheck & build).
- **Cursor:** Independent read-only QA, architecture, security, and contract reviewer across all modules.

---

## 11. Architecture Invariants

1. **PostgreSQL is the source of truth** for business state; every storage object must have a durable DB record before upload begins.
2. **No direct browser DB access or `service_role` in frontends.**
3. **Opaque storage keys** and viewer URLs (never embed roll numbers or subject names in object keys).
4. **Two-phase TUS upload commit** with magic-byte validation and 2h absolute / 30m idle session limits.
5. **Short transactions only** (`withServiceRoleTx`); never hold a DB transaction open during storage I/O.
6. **Least-privilege DB lockdown** (`008` + `009` pattern must be re-applied after any new migration).
7. **System Reset safeguards** (`system_write_gate`, re-auth, `DESTRUCTIVE_WIPE_SECRET`, confirmation phrase, backup attestation, pre-PNR abort vs. post-PNR roll-forward).

---

## 12. Source of Truth & Implementation Status Notes

- **Requirements & Finalized Decisions:** [docs/PROJECT_REQUIREMENTS.md](../docs/PROJECT_REQUIREMENTS.md), [docs/DB_Architecture.md](../docs/DB_Architecture.md).
- **Module Ownership & Collaboration:** [AGENTS.md](../AGENTS.md), [docs/TASK_OWNERSHIP.md](../docs/TASK_OWNERSHIP.md), [project-management/TEAM_ROLES.md](./TEAM_ROLES.md), [project-management/TASK_BOARD.md](./TASK_BOARD.md).
- **API & Code Reality Note:** [docs/API_DOCUMENTATION.md](../docs/API_DOCUMENTATION.md) (`v1.0`) was authored pre-implementation; where it differs from code (e.g., `/api/v1/admin/reset/*` mounted in `backend/src/app.js` vs. `/api/v1/admin/wipe/*` in design docs/A01), the mounted Express routes and `docs/database/migrations/001`–`011` reflect current implementation.
- **Unverified Workflows:** Live Express backend test execution (`BE-001`), migrations `010`–`011` audit (`DB-001`), end-to-end browser flows, and physical Teachmint X Smart Board field validation (`REL-001`) remain pending verification as tracked in [TASK_BOARD.md](./TASK_BOARD.md).
