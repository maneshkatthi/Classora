# Classora — Release Readiness Checklist

> [Classroom browser follow-up](../docs/CLASSROOM_BROWSER.md) brings the total to 13 of 23 checks completed. 10 remain open. Release remains on hold.

> **Current release gate: HOLD.** [Phase 5 evidence](../docs/PHASE_5.md) and the [23 real integration checks](../docs/SUPABASE_CHECKLIST.md) supersede older readiness ratings below. No hosted deployment or live database change has been approved.

> **Admin scope override** — [Four-card requirements](../docs/FEATURES.md#admin), [API restrictions](../docs/API_PLAN.md#admin-boundaries) and [implementation and acceptance plan](../docs/ROADMAP.md#admin-implementation-plan) supersede all conflicting Admin instructions below. Broader Admin features, APIs and release checks are historical only. No additional Admin feature is authorized.

Practical release checklist for **Development Completion**, **Staging Deployment**, **Production Readiness**, **Initial Production Release**, and **Post-Deployment Verification**.

> **Rule:** Never mark an item complete without recorded verification evidence. Distinguish **Implemented**, **Tested**, **Staged**, **Production-Ready**, and **Approved**. Never execute destructive tests or System Reset against production.

---

## 1. Release Information

| Field | Value |
|---|---|
| **Version** | `Pending` (e.g., `v1.0.0-rc1`) |
| **Release Date** | `Pending` |
| **Release Owner** | Project Owner |
| **Target Environment** | `Staging` / `Production` |
| **Deployment Status** | `Not Deployed (Pre-Verification)` |

---

## 2. Development Completion

| Item | Status | Evidence / Notes |
|---|---|---|
| Backend routes & services implemented (`backend/src/`) | `Implemented` | 13 route modules mounted in `backend/src/app.js`; runtime tests pending (`BE-001`). |
| Backend test suite passes (`node --test --test-concurrency=1 tests/*.test.js`) | `Pending` | 8 suites exist; requires isolated `TEST_DATABASE_URL` run (`BE-001`). |
| Student Portal typecheck & build (`npm run typecheck && npm run build`) | `Partial` | `typecheck` passed `2026-12-05` (`docs/audit/frontend-audit.md`); `build` & E2E pending. |
| Management Portal typecheck & build (`npm run typecheck && npm run build`) | `Partial` | `typecheck` passed `2026-12-05` (`docs/audit/frontend-audit.md`); `build` & E2E pending. |
| Frontend automated test suite (`FE-M-004`) | `Missing` | No `test` script or test framework in either portal (`Audit F-03`). |
| API contract consistency (`API_CONTRACTS.md`) | `Blocker` | Unmounted recoverable-presentation calls (`DEC-015`); verify excluded Admin routes are inaccessible (`FE-M-001`). |
| Database migrations `001`–`012` ready | `Partial` | `001`–`009` audited on `seminar-system-test` (`2026-12-03`); `010`–`012` pending (`DB-001`). Migration 012 adds the presentation Storage size guard. |
| Documentation & governance docs aligned | `In Progress` | `AGENTS.md` + `project-management/*` created; legacy dashboard proposal retired (`FE-M-002`). |
| Open `P0` / `P1` issues resolved | `Blocker` | `BE-001`, `FE-M-001`, `FE-M-002`, `FE-M-003`, `FE-S-001`, `FE-S-002`, `DB-001`, `QA-001`, `REL-001` open. |

---

## 3. Security Review

| Check | Status | Evidence / Notes |
|---|---|---|
| CR/Admin Supabase Auth + 30-min inactivity timeout (`DEC-009`) | `Implemented` | `backend/src/middleware/auth.js` (`authorize_management_session`). |
| Role isolation (`Student` vs `CR` vs `ADMIN`) | `Implemented` | `requireManagementAuth('ADMIN')` on `/api/v1/admin/*`; runtime check via `BE-001`. |
| Secret hygiene (no `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `DESTRUCTIVE_WIPE_SECRET` in frontends/Git) | `Verified (Static)` | `.gitignore` excludes `.env*`; re-verify `dist/` bundles before deploy. |
| PostgreSQL RLS & least-privilege `service_role` (`DEC-013`) | `Verified (Test DB)` | `001`–`009` verified `2026-12-03`; must re-verify after `010`–`012` (`DB-001`). |
| Private `seminar-files` bucket & signed URLs | `Verified (Test DB)` | `03_storage_api_tests.mjs` 5/5 PASS (`2026-12-03`). |
| Magic-byte validation (`PDF`, `PPT`, `PPTX`) & opaque storage keys | `Implemented` | `uploads.routes.js`; verify in `BE-001`. |
| CORS allowlisting & Helmet security headers | `Implemented` | `backend/src/middleware/cors.js`, `app.js` (`helmet()`). |
| Express-level rate limiting / abuse protection | `Not Implemented` | No `express-rate-limit` middleware in `backend/src/` (client heartbeat throttled). |
| Admin isolation | Pending | Verify excluded operations have no reachable Admin routes or API handlers. |

---

## 4. Database and Storage Readiness

- [ ] **Migrations `001`–`012` applied sequentially** on target environment (`DB-001` / `REL-002`). *Evidence:* `Pending`
- [ ] **Least-privilege and trigger checks re-run** after migrations `010`–`012` (`04_default_privileges_and_triggers_check.mjs` and presentation size-guard integration checks). *Evidence:* `Pending`
- [ ] **Backup & recovery plan confirmed** before production migrations or any admin operation. *Evidence:* `Pending`
- [ ] **Private `seminar-files` bucket verified** (`public = false`, zero public `storage.objects` policies). *Evidence:* `Test DB PASS (2026-12-03); Prod Pending`
- [ ] **Upload lifecycle verified:** 2h absolute limit (`DEC-002`), 30m idle timeout (`DEC-003`), `awaiting_confirmation` 7-day retention (`DEC-005`), and 72h deleted/replaced recovery (`DEC-006`). *Evidence:* `Pending BE-001`
- [ ] **Presentation size ceiling verified:** 52,428,800 bytes enforced at reservation, Storage object finalization (Migration `012`), and completion; exact-limit succeeds, over-limit does not become a presentation, and actual memory use is measured. *Evidence:* `Pending REM-001 / REM-002 / REM-017`
- [ ] **ZIP export retention verified:** Atomic `queued → running → ready` (Migration `011`), 24h expiry. *Evidence:* `Pending BE-001`

---

## 5. Frontend and User Experience

- [ ] **Student roll-number selection:** Active-only list, no password/login, no auto-clear (`DEC-001`, `DEC-014`). *Evidence:* `Pending E2E`
- [ ] **Student upload & recovery:** Chunked TUS upload (`tus-js-client`), progress, retry, cancel, and `awaiting_confirmation` same-key retry (`DEC-004`). *Evidence:* `Pending E2E`
- [ ] **25-second dashboard poll fix (`FE-S-001`):** No skeleton flash on background refresh. *Evidence:* `Open (P1)`
- [ ] **Presentation viewer & download fallback:** `NATIVE_PDF`, `OFFICE_VIEWER` / `DOWNLOAD_FALLBACK` (`{ROLL_NUMBER} - {SUBJECT_NAME}.{ext}`). *Evidence:* `Pending REL-001`
- [ ] **CR workflows:** Students CSV import, subject lock/unlock, topic draft/publish, readiness (`Submitted` / `Needs re-upload` / `Pending`), completion Done/Undo, ZIP export, unified TUS uploads (`FE-M-003`). *Evidence:* `Pending`
- [ ] **Admin workflows** — Verify one page, exactly Assign CR, Remove CR, Delete Subject and Delete Admin cards, logout, confirmations, last-Admin protection, subject cleanup and direct route/API isolation. Record evidence for all checks in the linked plan.
- [ ] **Accessibility & responsive checks:** Shared focus-trapped `Modal` (`FE-S-002`), table semantics (`FE-S-003`), 320px–1440px layout check. *Evidence:* `Open`

---

## 6. Integration and Hardware Validation

- [ ] **Backend/frontend integration:** All `studentApi` & `managementApi` calls match mounted `/api/v1` routes (`DEC-015` resolved). *Evidence:* `Pending`
- [ ] **TUS upload & resume:** Chunked upload, browser refresh resume, and 2h expiry verified (`tus_poc.test.js` + staging). *Evidence:* `Pending BE-001`
- [ ] **Browser compatibility:** Chrome desktop & mobile tested against staging. *Evidence:* `Pending`
- [ ] **Teachmint X field validation (`REL-001`):** Complete `student-portal/FIELD_VALIDATION.md` on actual classroom Smart Board (`U3`, `U4`). *Evidence:* `Blocked (hardware needed)`
- [ ] **PDF / PPT / PPTX handling:** `NATIVE_PDF` inline rendering and `DOWNLOAD_FALLBACK` verified; `PDF_PREVIEW` decision (`DEC-017`) recorded. *Evidence:* `Pending`

---

## 7. Deployment

- [ ] **Backend env (`backend/.env`):** `NODE_ENV=production`, `PORT`, `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `STUDENT_PORTAL_ORIGIN`, `MANAGEMENT_PORTAL_ORIGIN`, `DESTRUCTIVE_WIPE_SECRET` configured server-side only. *Status:* `Pending`
- [ ] **Frontend env:** `VITE_API_BASE_URL` set to production `/api/v1` URL in both portals; no server secrets present. *Status:* `Pending`
- [ ] **Backend deployment (e.g., Render):** Node.js ESM service started cleanly; HTTPS enforced. *Status:* `Pending`
- [ ] **Portals deployment (e.g., Vercel):** `student-portal` and `management-portal` built (`npm run build`) with `vercel.json` SPA rewrites active. *Status:* `Pending`
- [ ] **CORS origins:** Exact HTTPS origins of deployed Student and Management portals configured in `STUDENT_PORTAL_ORIGIN` and `MANAGEMENT_PORTAL_ORIGIN`. *Status:* `Pending`
- [ ] **Database connection:** Production Supabase pooler/connection verified; migrations `001`–`012` applied in order. *Status:* `Pending`

---

## 8. Production Go / No-Go

### Mandatory Gates
1. `BE-001`: 8/8 backend test suites pass against `TEST_DATABASE_URL`.
2. `DB-001`: Migrations `001`–`012` and privilege lockdown verified.
3. `FE-M-001`, `FE-M-002`, `FE-M-003`, `FE-S-001`, `FE-S-002`: `P0`/`P1` frontend fixes implemented and verified (`typecheck` + `build`).
4. `DEC-015` resolved (recoverable presentations contract aligned).
5. `QA-001` & `QA-002`: Cursor independent QA review passed with zero open `P0`/`P1` defects.

### Explicit Blockers (Current State)
- `BE-001` not yet executed in current workspace.
- `FE-M-001` (System Reset UI disabled), `FE-M-002` (stale Admin Dashboard claims), `FE-M-003` (manual TUS in Management), `FE-S-001`, `FE-S-002` open.
- `DB-001` (`010`–`012` migration verification) pending.
- `DEC-015` (unmounted recoverable-presentation client calls) unresolved.
- `REL-001` (Teachmint X hardware test) blocked on physical device access.

### Waivers & Accepted Risks
- **Hardware-Test Waiver (if used):** Can only be granted by explicit **Project Owner** approval. If waived for initial release, record accepted risk: *PPT/PPTX files rely on `DOWNLOAD_FALLBACK` / `OFFICE_VIEWER` and `NATIVE_PDF` inline rendering is unverified on classroom Teachmint X hardware (`DEC-017`).*
- **Production Destructive Reset:** Never run during release; requires explicit Project Owner approval per incident (`DEC-012`).

---

## 9. Post-Deployment Verification (Read-Only / Non-Destructive Smoke Tests)

- [ ] `GET /api/v1/health` and `GET /api/v1/public/status` return `200 OK` with valid IST metadata. *Evidence:* `Pending`
- [ ] Management login (`POST /api/v1/auth/login`), `/auth/me`, and role-based route isolation verified. *Evidence:* `Pending`
- [ ] Student portal loads active roll numbers and subjects without errors. *Evidence:* `Pending`
- [ ] Non-destructive upload/view/download smoke test passes with a synthetic test roll number (cleaned up afterward without using System Reset). *Evidence:* `Pending`
- [ ] Admin health (`GET /api/v1/admin/health`) and activity logs (`GET /api/v1/admin/activity-logs`) return live data. *Evidence:* `Pending`
- [ ] Server logs and rollback procedure confirmed ready (previous deployment tag/commit identified). *Evidence:* `Pending`

---

## 10. Release Sign-Off

| Role | Agent / Person | Status | Date | Notes / Verification Link |
|---|---|---|---|---|
| **Backend & Infrastructure** | Antigravity | `Pending` | — | Awaits `BE-001`, `DB-001`, `REL-002` |
| **Frontend & Integration** | OpenCode | `Pending` | — | Awaits `FE-M-001`–`003`, `FE-S-001`–`002` |
| **Independent QA Review** | Cursor | `Pending` | — | Awaits `QA-001`, `QA-002` |
| **Final Release Approval** | Project Owner | `Pending` | — | Go / No-Go & any waivers |
