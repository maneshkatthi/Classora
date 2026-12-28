# Classora — Testing Strategy

> **Admin scope override** — [Four-card requirements](../docs/FEATURES.md#admin), [API restrictions](../docs/API_PLAN.md#admin-boundaries) and [implementation and acceptance plan](../docs/ROADMAP.md#admin-implementation-plan) supersede all conflicting Admin instructions below. Broader Admin features, APIs and release checks are historical only. No additional Admin feature is authorized.

This document defines the practical, implementation-aware testing strategy for **Antigravity**, **OpenCode**, and **Cursor** working on **Classora** (`class ppt/`). It respects all finalized rules in [DECISION_LOG.md](./DECISION_LOG.md) and [AGENTS.md](../AGENTS.md).

---

## 1. Purpose and Testing Principles

- **Purpose:** Ensure backend APIs, PostgreSQL security, TUS uploads, System Reset safeguards, and both React portals are verified before release without risking production data.
- **Honesty Rule:** Never claim a test passed unless it was actually executed against the current code. Clearly separate **verified**, **failed**, and **not run** checks.
- **Test Isolation:** Never run destructive tests or System Reset suites against production databases or buckets. Use `TEST_DATABASE_URL` and a dedicated non-production Supabase project (e.g., `seminar-system-test`).
- **Negative-Path Coverage:** Every critical workflow must test failure paths, retries, idempotency, partial failures, and unauthorized access—not just happy paths.

---

## 2. Testing Ownership

Per [project-management/TEAM_ROLES.md](./TEAM_ROLES.md):
- **Antigravity (Backend & Infrastructure):** Owns backend route/service tests (`backend/tests/*.test.js`), database schema/privilege/storage verification (`docs/database/tests/*.mjs`), TUS PoC verification, and API contract tests.
- **OpenCode (Frontend & Integration):** Owns frontend typechecks (`npm run typecheck`), production builds (`npm run build`), future unit/component/E2E tests (`FE-M-004`), accessibility/responsive verification, and Teachmint X field validation coordination (`REL-001`).
- **Cursor (Independent QA & Architecture Reviewer):** Owns read-only QA reviews (`QA-001`, `QA-002`), test-coverage assessment, contract alignment verification against [API_CONTRACTS.md](./API_CONTRACTS.md), and regression/security sign-off.

---

## 3. Current Testing Infrastructure

### Implemented (Verified in Repo)
- **Backend (`backend/package.json`):** Node.js built-in test runner (`node --test tests/*.test.js`) with `supertest ^7.0.0`. Contains **8 test suites**:
  - `foundation.test.js`
  - `management.test.js`
  - `student_portal_routes.test.js`
  - `tus_poc.test.js`
  - `admin_system.test.js`
  - `admin_activity_logs.test.js`
  - `admin_reset_infra.test.js`
  - `admin_reset_execution.test.js`
- **Database & Storage (`docs/database/tests/`):** 4 Node `.mjs` verification scripts (`@supabase/supabase-js`, `pg`):
  - `01_audit_schema_and_privileges.mjs`
  - `02_functional_and_security_tests.mjs`
  - `03_storage_api_tests.mjs`
  - `04_default_privileges_and_triggers_check.mjs`
- **Frontend (`student-portal/`, `management-portal/`):** `npm run typecheck` (`tsc --noEmit`) and `npm run build` (`tsc -b && vite build`).

### Missing (Recommendations — Not Yet Implemented)
- **Frontend Test Tooling (`FE-M-004`):** Neither portal has a `test` script, Vitest/Jest, React Testing Library, MSW, or Playwright/Cypress.
- **Linting & CI (`FE-S-004`):** No ESLint/Prettier config or CI workflow pipeline exists in the repository.
- **Hardware Field Validation (`REL-001`):** Teachmint X + Chrome on-device verification has not yet been executed.

---

## 4. Backend Testing (`backend/tests/*.test.js`)

Run sequentially against an isolated test database:
```bash
cd backend
node --test --test-concurrency=1 tests/*.test.js
```

Required coverage areas:
- **Routes & Middleware:** Helmet headers, CORS origin allowlisting, `X-Request-Id` generation/echo, Zod `400 VALIDATION_ERROR` responses, `404 ROUTE_NOT_FOUND`, and IST `sendSuccess`/`sendError` envelopes.
- **Auth & Authorization:** Supabase JWT validation, `management_sessions` 30-minute inactivity expiry (`DEC-009`), `CR` vs. `ADMIN` role enforcement (`403 INSUFFICIENT_ROLE`), disabled accounts (`403 ACCOUNT_DISABLED`), and `resolveOptionalManagementAuth`.
- **Upload Session Lifecycle:** 2-hour immutable `session_expires_at` (`DEC-002`), 30-minute no-progress timeout (`DEC-003`), heartbeat throttling, and rejection of expired/cancelled sessions.
- **Idempotency & Retry Behavior:** Duplicate `Idempotency-Key` handling, `awaiting_confirmation` state requiring same-key retry with no auto-submit (`DEC-004`), and 7-day retention window (`DEC-005`).
- **TUS Upload Behavior (`tus_poc.test.js`):** Chunked upload, `x-upsert` disabled, session secret validation (`X-Upload-Session-Secret`), and completion grace handling.
- **Presentation Validation & Recovery:** Magic-byte validation (`PDF`, `PPT`, `PPTX`), viewer payload modes (`NATIVE_PDF`, `PDF_PREVIEW`, `OFFICE_VIEWER`, `DOWNLOAD_FALLBACK` — `DEC-008`), soft-delete, and 72-hour recovery window (`DEC-006`).
- **Topic Allocation Lifecycle:** Single draft per subject, publish/republish/unpublish, confirmation on published/history deletion, and `RESTRICT` guard on subject deletion (`DEC-010`).
- **ZIP Export:** Atomic `queued → running → ready` transition (Migration `011`), `zipBuilder.js` archive integrity, failure state handling, and signed download URLs.
- **Admin Operations & System Reset Safeguards:** `global_pause`, cursor-paginated `activity_logs` & CSV export, `system_write_gate` write freeze, pre-PNR abort vs. post-PNR roll-forward (`DEC-011`), HTTP `207` partial failure + `retry-storage`, and `DESTRUCTIVE_WIPE_SECRET` / `backup_reference` / `confirmation_phrase` validation.

---

## 5. Database Testing (`docs/database/tests/*.mjs`)

- **Schema & Constraints (`01`, `02`):** Verify all `public` tables, foreign keys (`RESTRICT`), check constraints (`wipe_operations_prerequisites_chk`), and unique partial indexes (`submission_versions`, `upload_sessions_idempotency_uq`).
- **RLS & Privileges (`01`, `02`):** Confirm RLS is enabled on all `public` tables with zero permissive policies, `anon`/`authenticated` have zero privileges, `activity_logs` is append-only (`UPDATE`/`DELETE` denied), and `service_role` has least-privilege grants (`DEC-013`).
- **Default Privileges & Triggers (`04`):** Confirm all 20+ triggers are enabled (`tgenabled = 'O'`). Note: `04` intentionally flags Supabase's built-in `ALTER DEFAULT PRIVILEGES` for newly created objects; any new migration must re-apply the `008` + `009` lockdown pattern (`DB-001`).
- **Transactions & Rollback:** Verify `withServiceRoleTx` sets `LOCAL ROLE service_role`, `lock_timeout = '5s'`, and `statement_timeout = '15s'`, and rolls back cleanly on error.
- **Migration Ordering & Repeatability:** Verify sequential execution of `001` through `011` on a clean test database.

---

## 6. Frontend Testing (`student-portal/`, `management-portal/`)

- **Current Baseline:** `npm run typecheck && npm run build` in both portals.
- **Recommended Automated Suite (`FE-M-004` — Vitest + React Testing Library + MSW):**
  - **Component & Page Tests:** Roll selection (`RollSelectionPage`), Student Dashboard (`DashboardPage`), CR Readiness/Topics/Submissions, Admin Users/System/Logs, and `AdminSystemResetPage` (`FE-M-001`).
  - **API Client Behavior:** `studentApi` and `managementApi` request headers, `401` token clearing, `ApiRequestError` parsing, and `AbortSignal` cancellation.
  - **Loading, Error & Empty States:** Verify background polling does not flash skeletons (`FE-S-001`) and partial `Promise.allSettled` failures keep dashboards usable.
  - **Upload Progress, Cancellation & Recovery:** Chunked TUS progress, retry delays, heartbeat, abort/cancel, and `awaiting_confirmation` recovery (`uploadManager.ts`, `FE-M-003`).
  - **Accessibility & Responsive Behavior:** Modal focus trap, initial focus, and focus restoration (`FE-S-002`), table `<caption>`/`scope`/`aria-sort` (`FE-S-003`), and mobile/Smart Board breakpoints (320px–1440px) with no horizontal overflow.

---

## 7. Integration Testing

- **Student-to-Backend:** Roll selection → subject list → TUS upload reservation → chunk upload → `/complete` → `NATIVE_PDF` / `OFFICE_VIEWER` / `DOWNLOAD_FALLBACK` → soft-delete.
- **CR/Admin-to-Backend:** Login → student CSV import preview/commit → subject lock/unlock → topic upload/publish → seminar Done/Undo → async ZIP export → System Reset preview/execute (staging/test DB only).
- **Storage Integration (`03_storage_api_tests.mjs`):** Private `seminar-files` bucket, unauthenticated URLs blocked (`HTTP 400`), signed URL byte-for-byte match, and opaque object keys.
- **Cross-Portal Contract Consistency:** Verify `studentApi` and `managementApi` match mounted routes in `backend/src/app.js` (resolving discrepancies in [API_CONTRACTS.md](./API_CONTRACTS.md) §H).

---

## 8. Browser and Teachmint X Field Testing

- **Browser Smoke (Automated/Manual Staging):** Verify Chrome desktop & mobile flows against local or staging backend (`?` token expiry, TUS resume after refresh, ZIP download).
- **Teachmint X Hardware Field Test (`REL-001` / `student-portal/FIELD_VALIDATION.md`):**
  - **Manual on actual classroom hardware:** Record Teachmint X OS & Chrome version (`U3`).
  - Verify 2-tap **Present** flow from roll selection, inline `NATIVE_PDF` rendering, fullscreen toggle, touch scroll/zoom, always-visible **Exit**, and `.ppt`/`.pptx` `DOWNLOAD_FALLBACK` (`{ROLL_NUMBER} - {SUBJECT_NAME}.{ext}`).
  - Output feeds `DEC-017` (`PDF_PREVIEW` necessity).

---

## 9. Security and Destructive-Operation Testing

- **Secret Hygiene:** Confirm `git status` and frontend `dist/` bundles never contain `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `TEST_DATABASE_URL`, `DESTRUCTIVE_WIPE_SECRET`, `.env`, `*.pem`, or `*.key`.
- **Auth & Privilege Boundaries:** Verify `anon`/`authenticated` DB access fails, CR cannot access `/api/v1/admin/*`, and expired sessions return `401 MANAGEMENT_SESSION_EXPIRED`.
- **System Reset Safeguards (Test DB Only):** Verify reset fails without `preview_id`, valid password, `DESTRUCTIVE_WIPE_SECRET`, exact `confirmation_phrase`, `backup_reference`, or `Idempotency-Key`; verify `system_write_gate` blocks concurrent writes and `retry-storage` recovers post-PNR storage failures (`DEC-011`, `DEC-012`).

---

## 10. Test Data, Environments, and Secrets

- **Environments:**
  - *Local / Isolated Test:* `TEST_DATABASE_URL` + non-production Supabase project (`seminar-system-test`).
  - *Staging / Field:* Dedicated staging deployment before production.
  - *Production:* **Read-only health/smoke checks only**; never run destructive tests or reset suites on production.
- **Test Data:** Use synthetic roll numbers (e.g., `23H91A04B2`) and dummy PDF/PPT/PPTX fixtures with valid magic bytes. Never use real student/admin credentials or production backups in tests.

---

## 11. CI / Release Gates and Completion Criteria

Before any release (`REL-002`):
1. **Secrets Gate:** `git status` clean of `.env`, `*.pem`, `*.key`; no server secrets in `student-portal/dist/` or `management-portal/dist/`.
2. **Backend Gate:** `node --test --test-concurrency=1 tests/*.test.js` passes 8/8 suites against `TEST_DATABASE_URL`.
3. **Database Gate:** Migrations `001`–`011` applied; `01`, `02`, `03` pass and `04` trigger checks pass (`008`+`009` lockdown verified).
4. **Frontend Gate:** `npm run typecheck && npm run build` passes in both `student-portal/` and `management-portal/` (plus `npm test` once `FE-M-004` is implemented).
5. **QA Gate:** Cursor completes `QA-001` / `QA-002` with zero unresolved `P0`/`P1` findings.
6. **Hardware & Owner Gate:** `REL-001` Teachmint X checklist completed (or waived by Project Owner) and Project Owner signs off on release.

---

## 12. Test Evidence and Reporting Format

Every agent reporting test results (in chat or `TASK_BOARD.md`) must include:

```markdown
- **Scope / Task ID:** <e.g., BE-001>
- **Environment:** <e.g., TEST_DATABASE_URL (seminar-system-test) / local build>
- **Commands Run:** `<exact command>`
- **Result:** <PASS | FAIL | NOT RUN> (<counts, e.g., 16/16 passed, or exact blocker/reason>)
- **Verified By:** <Agent name + date>
```
