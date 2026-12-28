# Classora — Phase 1A: Backend & Infrastructure Audit

**Audit Date:** 2026-12-07  
**Mode:** Read-Only (no source edits, migrations, deployments, or destructive operations performed)  
**Scope:** Express API (`backend/src/`), tests (`backend/tests/`), PostgreSQL migrations (`001`–`012`), RLS/triggers/storage, deployment & environment configuration.

---

## 1. Backend Architecture Assessment

- **Overall Structure:** Clean modular ESM Express 4 architecture (`backend/src/app.js`, `server.js`, `config/`, `middleware/`, `routes/`, `services/`, `utils/`).
- **Database Execution Model:** `withServiceRoleTx` (`backend/src/config/db.js`) wraps every query in a short transaction scoped to `SET LOCAL ROLE service_role` with `lock_timeout = '5s'` and `statement_timeout = '15s'`, ensuring runtime never executes as `postgres` owner.
- **Security & Auth:** Helmet, allowlisted CORS (`cors.js`), `X-Request-Id` (`requestId.js`), Zod validation (`validate.js`), Supabase Auth JWT verification, and DB-backed 30-minute inactivity session checks (`authorize_management_session`) are implemented cleanly.
- **Upload & Verification (`REM-001`, `REM-002`):** The 50 MB presentation limit (`52,428,800` bytes) is enforced at session reservation (`assertPresentationSize`) and during incremental streaming verification (`verifyStorageResponse` in `backend/src/utils/uploadVerification.js`), which bounds memory to a 64 KiB head + 8 KiB tail without buffering the whole object.
- **Key Gaps:** No server-side rate limiting or session/concurrency caps (`REM-004`/`REM-005`), remote DB TLS disables certificate verification (`rejectUnauthorized: false`), `render.yaml` is absent, Migration `012` is unapplied/unverified against live Supabase Storage TUS metadata, and two reset test suites fail in `before()` due to a stale disabled test user (`ACCOUNT_DISABLED`).

---

## 2. Findings

### P0 — Critical

#### `BE-AUD-001` — No server-side rate limiting or pending/concurrent upload session caps (Confirmed Gap)
- **Description:** Express installs no rate-limiting middleware and `uploads.routes.js` / `auth.routes.js` enforce no per-account, per-student, or global pending/concurrent upload limits.
- **Evidence & Affected Files:** `backend/src/app.js`, `backend/package.json`, `backend/src/routes/auth.routes.js:30`, `backend/src/routes/uploads.routes.js:113, 301, 348`.
- **Risk:** Credential-stuffing on `/api/v1/auth/login` and unbounded upload-session/DB/storage exhaustion on public upload endpoints.
- **Verification:** Search `backend/src/` for `429` or rate-limit middleware returns zero matches.
- **Recommended Correction:** Implement `REM-004` and `REM-005` using PostgreSQL-backed distributed atomic counters and hotspot-aware thresholds per `DEC-023` (`REM-003_RATE_LIMIT_TECHNICAL_ASSESSMENT.md`), then validate in staging (`REM-017`). *(Note: Because `REM-002` already streams verification in bounded memory, `REM-016` is not recommended unless `REM-017` staging telemetry demonstrates a concrete concurrency bottleneck.)*

#### `BE-AUD-002` — Remote PostgreSQL TLS disables certificate verification (Confirmed Defect)
- **Description:** `pool` sets `ssl: isRemote ? { rejectUnauthorized: false } : false` for all non-localhost connections.
- **Evidence & Affected Files:** `backend/src/config/db.js:4-12`.
- **Risk:** Vulnerable to MITM/interception on remote database connections in production.
- **Verification:** Direct inspection of `backend/src/config/db.js:11`.
- **Recommended Correction:** Configure strict certificate verification (`rejectUnauthorized: true`) using the provider CA / standard trust chain in production (`REM-009`).

#### `BE-AUD-003` — Production env validation allows localhost origins and optional/weak `DESTRUCTIVE_WIPE_SECRET` (Confirmed Defect)
- **Description:** `envSchema` defaults `STUDENT_PORTAL_ORIGIN` and `MANAGEMENT_PORTAL_ORIGIN` to `http://localhost:5173`/`5174` even when `NODE_ENV=production`, and marks `DESTRUCTIVE_WIPE_SECRET` as `.optional()` with no minimum length.
- **Evidence & Affected Files:** `backend/src/config/env.js:35-55`.
- **Risk:** Misconfigured production deployment could accept localhost CORS origins or run without a strong reset secret.
- **Verification:** Inspection of `envSchema` in `backend/src/config/env.js`.
- **Recommended Correction:** Add `NODE_ENV === 'production'` refinements requiring HTTPS portal origins (no localhost defaults) and a strong `DESTRUCTIVE_WIPE_SECRET` (`REM-009`).

#### `BE-AUD-004` — Migration 012 (`012_presentation_size_guard.sql`) is unapplied and unverified against Supabase Storage TUS metadata (Potential Risk / Pending Verification)
- **Description:** Migration `012` enforces `expected_size_bytes <= 52428800` and `NEW.metadata ->> 'size'` on `storage.objects` `BEFORE INSERT OR UPDATE`, but has not been applied to `seminar-system-test` or tested with live TUS uploads.
- **Evidence & Affected Files:** `docs/database/migrations/012_presentation_size_guard.sql:15-64`; `project-management/reviews/CLASSORA_REMEDIATION_PLAN.md:5, 27`.
- **Risk:** If Supabase Storage inserts `storage.objects` at TUS creation before `metadata ->> 'size'` is populated as a numeric string, `PRESENTATION_SIZE_METADATA_REQUIRED` could break all TUS uploads; conversely, while unapplied, Storage itself does not enforce the 50 MB ceiling.
- **Verification:** Apply `012` on an isolated test DB and execute `tus_poc.test.js` + exact-50 MB / over-50 MB TUS upload tests (`REM-008`).
- **Recommended Correction:** Test `012` on `seminar-system-test` (verifying `storage.objects.metadata ->> 'size'` behavior on TUS `POST` and `PATCH` finalization) and re-run `docs/database/tests/01`–`04`.

---

### P1 — High

#### `BE-AUD-005` — Latest backend test failures (`ACCOUNT_DISABLED`) in reset suites (Confirmed Defect in Test Setup)
- **Description:** Both `admin_reset_infra.test.js` and `admin_reset_execution.test.js` fail in their `before()` hooks with `403 ACCOUNT_DISABLED` (`Management account is disabled`) when logging in as `suite-reset-adm1@classora.test`, cancelling all 9 tests in those 2 suites.
- **Evidence & Affected Files:** `backend/tests/admin_reset_infra.test.js:36-49, 97`; `backend/tests/admin_reset_execution.test.js:189-203, 223`; `backend/src/routes/auth.routes.js:63-71, 94-97`.
- **Risk:** Blocks automated verification of System Reset infrastructure and execution (`BE-001` / `REL-002`). Note: The production `auth.routes.js` `ACCOUNT_DISABLED` check is working **correctly**; the defect is in the test fixture reuse.
- **Reproduction:** Run `node --test --test-concurrency=1 tests/*.test.js` in `backend/`. `Suite Reset Admin 1` exists in `public.users` with `is_active = false` from prior state; both test `before()` hooks match by `display_name` and reuse the `id` without resetting `is_active = true, role = 'ADMIN'`.
- **Recommended Correction:** Update `ensureAuthUser` / `before()` in `admin_reset_infra.test.js` and `admin_reset_execution.test.js` to ensure `UPDATE public.users SET is_active = true, role = 'ADMIN' WHERE id = $1` when reusing an existing test user.

#### `BE-AUD-006` — System Reset `backup_reference` is attestation-only with no backup verification (Confirmed Gap)
- **Description:** `executeResetSchema` accepts any 6–120 character string for `backup_reference` without verifying backup existence, timestamp, or restore readiness.
- **Evidence & Affected Files:** `backend/src/routes/adminReset.routes.js:43-47`; `backend/src/services/resetExecution.service.js`.
- **Risk:** An operator could execute an irreversible wipe without a valid backup.
- **Verification:** Inspection of `executeResetSchema`.
- **Recommended Correction:** Implement `REM-006` (manual backup verification runbook) and `REM-007` (structured backup evidence fields).

#### `BE-AUD-007` — Management client calls unmounted presentation recovery routes (Confirmed Defect)
- **Description:** `management-portal/src/lib/api.ts:478-500` calls `GET /management/presentations/recoverable` and `POST /management/presentations/:versionId/restore`, which are not mounted in `backend/src/app.js` or `presentations.routes.js`.
- **Evidence & Affected Files:** `backend/src/app.js:29-41`; `backend/src/routes/presentations.routes.js`; `management-portal/src/lib/api.ts:478-500`.
- **Risk:** Calls fall through to `404 ROUTE_NOT_FOUND`.
- **Verification:** Route mount comparison (`DEC-015`).
- **Recommended Correction:** Await Project Owner decision on `DEC-015` / `REM-010` (implement backend recovery routes or remove unused client methods).

#### `BE-AUD-008` — Migrations `010`–`012` lack recorded post-migration privilege audit (`01`–`04`) (Confirmed Gap)
- **Description:** Recorded DB audit reports (`2026-12-03`) cover `001`–`009` only, and `04_default_privileges_and_triggers_check.mjs` previously flagged Supabase's default privileges on new objects.
- **Evidence & Affected Files:** `docs/database/DB_AUDIT_REPORT.md`, `DB_TEST_REPORT.md`, `docs/database/migrations/010`–`012`.
- **Risk:** Unverified grants/triggers on objects introduced in `010`–`012`.
- **Verification:** Re-run `docs/database/tests/01`–`04` after applying `010`–`012` on `seminar-system-test` (`REM-008` / `DB-001`).
- **Recommended Correction:** Execute `REM-008` on isolated test DB and record results.

---

### P2 — Medium

#### `BE-AUD-009` — Viewer order & `preview_status` inconsistency (Confirmed Defect)
- **Description:** `presentations.routes.js:179-204` returns `OFFICE_VIEWER` before `DOWNLOAD_FALLBACK` (while its comment at lines 87–93 omits `OFFICE_VIEWER`), and `public.routes.js:196-198` returns `preview_status: 'ready'` for native PDFs while `presentations.routes.js:297-301` returns `'not_required'`.
- **Evidence & Affected Files:** `backend/src/routes/presentations.routes.js:87-93, 179-204, 297-301`; `backend/src/routes/public.routes.js:196-198`.
- **Risk:** Contradicts `DEC-008` (`U10` external viewer as last resort) and causes inconsistent `preview_status` semantics (`REM-012`, `REM-013`).
- **Recommended Correction:** Resolve via `REM-012` and `REM-013` with Project Owner sign-off.

#### `BE-AUD-010` — No background sweeper invoking `mark_upload_expired` for stale sessions (Confirmed Gap)
- **Description:** `mark_upload_expired` exists in PostgreSQL (`006`), but no backend scheduler/worker invokes it to transition stale `started`/`uploading`/`awaiting_confirmation` sessions or reclaim orphaned storage.
- **Evidence & Affected Files:** `backend/src/server.js`, `backend/src/routes/uploads.routes.js`, `REM-003_RATE_LIMIT_TECHNICAL_ASSESSMENT.md:64`.
- **Risk:** Stale sessions and unconfirmed objects accumulate until manual/reset cleanup.
- **Recommended Correction:** Add scheduled/lazy expiry reconciliation respecting `DEC-004` and `DEC-005` (7-day retention).

---

### P3 — Low

#### `BE-AUD-011` — No Render deployment configuration in version control (Confirmed Gap)
- **Description:** No `render.yaml` or `Dockerfile` exists in the repository; deployment settings live only in external platform configuration.
- **Evidence & Affected Files:** Repository root / `backend/` file listing.
- **Risk:** Manual Render configuration drift (start command, health check path `/api/v1/health`, Node version).
- **Recommended Correction:** Document or add `render.yaml` (`rootDir: backend`, `buildCommand: npm ci`, `startCommand: npm start`, `healthCheckPath: /api/v1/health`) with Project Owner approval.

---

## 3. Migration Verification Matrix (`001`–`012`)

| Migration | Purpose | Audited (`DB_AUDIT_REPORT`) | Live Test Status (`2026-12-07`) | Remaining Verification |
|---|---|---|---|---|
| `001`–`009` | Core schema, storage, topics, ZIPs, logs, workflows, wipe, RLS/least-privilege | Yes (`2026-12-03`) | Exercised by 7 passing suites | Re-verify `04` after `010`–`012` |
| `010_reset_operations_support.sql` | Reset operation support & guards | No | Exercised (`admin_system`, `admin_activity_logs` pass; reset suites blocked by `ACCOUNT_DISABLED`) | Run `01`–`04` DB scripts + reset suites |
| `011_zip_export_start_fix.sql` | Atomic `queued → running` ZIP export fix | No | Applied on test DB | Run `01`–`04` DB scripts + ZIP tests |
| `012_presentation_size_guard.sql` | 50 MB + reservation trigger on `storage.objects` | **No (Drafted only)** | **Not applied / Not tested** | Apply to isolated test DB & test TUS `INSERT`/`UPDATE` metadata (`REM-008`) |

---

## 4. Backend Test Results (Exact Counts)

Command run (`2026-12-07`, against test DB `db.dkzhroydzrgibuinxprt.supabase.co`):
```powershell
Set-Location backend; node --test --test-concurrency=1 tests/*.test.js
```
- **Summary:** `tests: 43` | `suites: 9` | **`pass: 34`** | `fail: 0` (at test level; 2 suite `before()` hooks failed) | **`cancelled: 9`** | `skipped: 0` | `duration_ms: 441250.99` (7m22s)
- **Passing Suites (7/9):**
  - `admin_activity_logs.test.js` (5/5 pass)
  - `admin_system.test.js` (3/3 pass)
  - `foundation.test.js` (7/7 pass)
  - `management.test.js` (3/3 pass)
  - `student_portal_routes.test.js` (6/6 pass)
  - `tus_poc.test.js` (1/1 pass)
  - `upload_verification.test.js` (9/9 pass)
- **Failing Suites (2/9 — both in `before()` hook with `403 ACCOUNT_DISABLED`):**
  - `admin_reset_execution.test.js`: 0/6 run (6 cancelled; `before()` failed `403 !== 200` on `suite-reset-adm1@classora.test`)
  - `admin_reset_infra.test.js`: 0/3 run (3 cancelled; `before()` failed `403 ACCOUNT_DISABLED` on `suite-reset-adm1@classora.test`)

---

## 5. Production Configuration Checklist

- [ ] `NODE_ENV=production`, `PORT` set, `render.yaml` / Render service health check pointed at `/api/v1/health`.
- [ ] `DATABASE_URL` uses production Supabase connection with verified TLS (`rejectUnauthorized: true`, `BE-AUD-002`).
- [ ] `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` injected server-side only.
- [ ] `STUDENT_PORTAL_ORIGIN` and `MANAGEMENT_PORTAL_ORIGIN` set to exact HTTPS Vercel origins (no localhost).
- [ ] `DESTRUCTIVE_WIPE_SECRET` configured with high-entropy secret.
- [ ] Migrations `001`–`012` applied sequentially and `docs/database/tests/01`–`04` verified (`REM-008`).
- [ ] Supabase automated backups / PITR verified and manual restore runbook (`REM-006`) documented.

---

## 6. Known Limitations

- `docs/database/tests/01`–`04` were not re-executed during this audit.
- `012_presentation_size_guard.sql` is unapplied, so live Supabase Storage TUS `metadata ->> 'size'` behavior during `BEFORE INSERT OR UPDATE` on `storage.objects` remains unverified.
- No staging load/capacity run (`REM-017`) or live Render deployment exists in this workspace.
