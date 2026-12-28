# Classora — Consolidated Remediation Plan Review (Technical Lead)

**Author:** Antigravity (Technical Lead — Backend, Database, Auth, Security, API Contracts & Infrastructure)  
**Date:** 2026-12-07  
**Mode:** Read-Only Planning & Review (no code, migrations, env, or deployments modified)  
**Inputs Reviewed:**
- `BACKEND_AUDIT.md` (Phase 1A)
- `docs/audit/frontend-audit.md` (Phase 1B — Codex)
- `project-management/reviews/INDEPENDENT_QA_AUDIT.md` (Phase 1C — OpenCode)
- `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/TASK_OWNERSHIP.md`, `project-management/TASK_BOARD.md`, `project-management/TEAM_ROLES.md`, `project-management/RELEASE_CHECKLIST.md`, `CLASSORA_REMEDIATION_PLAN.md`, `REM-003_RATE_LIMIT_TECHNICAL_ASSESSMENT.md`

---

## 1. Executive Summary

All three independent audits agree on the core conclusion: **Classora is not yet ready for production**, and the primary blockers are operational safety, abuse/resource protection, transport/environment hardening, and unverified release gates rather than missing core features.

However, applying the **Project Owner's confirmed decisions** (passwordless deletion retained, Microsoft Office Online Viewer retained, global CR permissions retained, background ZIP processing approved, 50 MB presentation limit retained, no general upload worker queue `REM-016` unless telemetry proves it needed) changes several of OpenCode's priorities and eliminates unnecessary scope:
- **`P0-03` (Passwordless deletion)** is **not** an unauthorized defect; it is an approved product model (Option A), requiring compensating controls (rate limiting + recovery path `DEC-015` + clear audit labeling) rather than a student PIN/password.
- **`P1-11` (Microsoft Viewer)** and **`P3-26` (CR global permissions)** are **accepted product decisions (Option A)**; only privacy/API documentation and `preview_status` alignment remain.
- **`P0-04` (In-memory ZIP)** is **confirmed P0** and directly aligns with Owner Decision #4 (**Option B**: durable, memory-safe background ZIP processing).
- **`P0-01` (Destructive test harness)** + **`BE-AUD-005` (`ACCOUNT_DISABLED` reset test failure)** must be fixed **first (Wave 0)** before any further database/reset testing is run.

---

## 2. Confirmed Defects and Risks (Technical Lead Verification)

| Source ID(s) | Summary | Verdict | Technical Lead Assessment |
|---|---|---|---|
| `P0-01`, `BE-AUD-005` | Test harness can run destructive resets against `DATABASE_URL`; `admin_reset_execution.test.js` mutates global state in `before()`; reset suites fail with `403 ACCOUNT_DISABLED` | **Confirmed Defect** | `env.js:23-25` prefers `DATABASE_URL` over `TEST_DATABASE_URL`; `admin_reset_execution.test.js:153-187` aborts/fails global state before login; reused `Suite Reset Admin 1` is not reset to `is_active = true`. |
| `P0-02`, `BE-AUD-001` | No server-side rate limiting or pending/concurrent upload caps; append-only `activity_logs` grows unbounded on failed logins | **Confirmed Gap** | No `429` or rate-limit middleware in `backend/src/`. Needs PostgreSQL atomic counters per `DEC-023` (`REM-003` assessment) + `activity_logs` archival/retention policy. |
| `P0-04`, `P2-21`, `P2-16`, `P3-23` | In-memory ZIP export (`Buffer.concat`), `setImmediate` fire-and-forget, unsanitized roll numbers in ZIP entries, no ZIP32/64 or Node `engines` guard | **Confirmed Defect** | `zipExports.routes.js` + `zipBuilder.js` buffer `~2x` total subject bytes in RAM. Must move to streaming/durable background worker + caps + path sanitization (Owner Decision #4 Option B). |
| `P1-05`, `BE-AUD-002` | Remote PostgreSQL TLS uses `rejectUnauthorized: false` | **Confirmed Defect** | `backend/src/config/db.js:11` disables cert verification on all non-localhost connections. |
| `P1-12`, `BE-AUD-003` | `env.js` allows localhost CORS defaults in production and `.optional()` `DESTRUCTIVE_WIPE_SECRET` | **Confirmed Defect** | `backend/src/config/env.js:35-55` lacks `NODE_ENV === 'production'` refinements. |
| `P1-07`, `BE-AUD-004`, `P1-14`, `BE-AUD-008` | Migration `012` unapplied/unverified against live TUS `storage.objects.metadata ->> 'size'`; `010`–`012` privilege audit (`01`–`04`) incomplete | **Potential Risk / Release Gate** | `012_presentation_size_guard.sql` is drafted only; live TUS `INSERT`/`UPDATE` metadata behavior is unproven. Default-privilege check (`04`) requires explicit lockdown verification. |
| `P1-06`, `P2-17`, `P2-19`, `BE-AUD-010` | No background cleanup/reconciliation worker (`mark_upload_expired`, 72h `purge_after`, 24h ZIP expiry, `reset_previews` lacks `DELETE` grant) | **Confirmed Gap** | DB functions/timestamps exist, but `server.js` runs no scheduled cleanup. `010` omits `DELETE` on `reset_previews` for `service_role`. |
| `P1-08`, `P2-18` | Idempotent upload replay (`reused: true`) omits secret/TUS token; concurrent duplicate key returns `409` instead of replay | **Confirmed Behaviour / Race** | `uploads.routes.js:124-141, 228-239` & `topicAllocations.routes.js`. `DEC-016` remains unresolved for lost-key/secret behavior. |
| `P1-09` | Topic-allocation uploads have no size ceiling | **Confirmed Gap** | `topicAllocations.routes.js:29-34` has no `expected_size_bytes` max; `verifyStorageResponse` uses `Number.MAX_SAFE_INTEGER`. |
| `P1-10` | Container-level magic bytes accept arbitrary ZIP/OLE and miss encrypted OOXML (`.pptx`/`.docx`/`.xlsx` encrypted in OLE wrapper) | **Confirmed Limitation** | `uploadVerification.js:112-137` checks only 4-byte headers; encrypted OOXML is OLE-wrapped and misclassified as `PPT`/`DOC`. |
| `P1-13`, `BE-AUD-006` | `backup_reference` is a 6–120 char attestation string, not backup verification | **Confirmed Gap** | `adminReset.routes.js:43-47`. Addressed by `REM-006` runbook + `REM-007` structured evidence fields. |
| `BE-AUD-007`, `QA-001 D-01` | Management client calls `/management/presentations/recoverable` and `/:versionId/restore`, which are not mounted | **Confirmed Defect** | `management-portal/src/lib/api.ts:478-500` vs `backend/src/app.js`. Blocked on `DEC-015`. |
| `P2-15` | Audit logs write `via roll <roll>` without distinguishing claimed vs authenticated actor; tests pollute append-only `activity_logs` | **Confirmed** | Needs explicit `claimed_roll` indicator + strict disposable-DB test isolation. |
| `P2-20` | `student_portal_routes.test.js` only tests validation; `admin_reset_infra.test.js` checks `pg_get_functiondef` text instead of real `DELETE` | **Confirmed Test Gap** | Replace string-check with behavioral trigger test; add ZIP, 50 MB, and concurrency tests. |
| `P3-22` | `uploads.routes.js` reads `global_pause` without row/shared lock | **Confirmed Narrow Race** | Low-likelihood race; fixable by locking/rechecking inside reservation function. |
| `P3-24` | Fixed 120s Storage download timeout in `uploads.routes.js:67` | **Confirmed** | Make configurable via env (`STORAGE_VERIFY_TIMEOUT_MS`). |
| `P3-25`, `BE-AUD-009` | `preview_status` disagrees (`ready` in `public.routes.js` vs `not_required` in `presentations.routes.js`); route comment omits `OFFICE_VIEWER` | **Confirmed Consistency Defect** | Align native PDF `preview_status` and update route comment/docs. |
| `P3-27`, `BE-AUD-011` | No `render.yaml` in repo; stale `docs/API_DOCUMENTATION.md` labels | **Confirmed Doc/Config Gap** | Add `render.yaml` (with owner approval) and sync docs. |

---

## 3. Severity Corrections (With Reasons)

| Finding | Original Severity | Revised Severity | Reason |
|---|---|---|---|
| `P0-03` (Passwordless delete + `version_id` enumeration) | `P0` (OpenCode) | **`P1` (Compensating Controls)** | Project Owner confirmed **Option A**: retain passwordless roll-number deletion without password/PIN. Focus shifts to rate-limiting `DELETE`, preserving 72h recovery, and resolving `DEC-015` (CR restore). |
| `P1-05` / `BE-AUD-002` (Remote DB TLS `rejectUnauthorized: false`) | `P1` (OpenCode) / `P0` (Antigravity) | **`P0`** | Disabling TLS certificate verification on production Supabase connections exposes credentials and data to MITM attacks. |
| `P1-12` / `BE-AUD-003` (Production `env.js` allows localhost & optional wipe secret) | `P1` (OpenCode) / `P0` (Antigravity) | **`P0`** | Startup must fail closed in `NODE_ENV=production` if origins are non-HTTPS/localhost or `DESTRUCTIVE_WIPE_SECRET` is weak/absent. |
| `P1-07` / `BE-AUD-004` (Migration `012` unapplied/unverified) | `P1` (OpenCode) / `P0` (Antigravity) | **`P0` (Release Gate)** | Unverified `BEFORE INSERT OR UPDATE` trigger on `storage.objects` could either break all TUS uploads or leave Storage unprotected above 50 MB. |
| `P1-11` (Office Online Viewer 1h signed URL) | `P1` (OpenCode) | **`P3` (Documentation / Accepted)** | Project Owner confirmed **Option A**: continue using Microsoft Office Online Viewer. Document privacy implications and 1h signed URL behavior. |
| `P3-26` (CR global permissions across all subjects) | `P3` (OpenCode) | **`Closed (Accepted Design)`** | Project Owner confirmed **Option A**: every CR can manage all subjects. Update docs only; no code change. |

---

## 4. Duplicate Findings and Cross-Report Dependencies

### Duplicates Merged
- **Rate limiting & session caps:** `BE-AUD-001` = `P0-02` = `QA-002 S-01` = `REM-003`/`REM-004`/`REM-005`.
- **DB TLS verification:** `BE-AUD-002` = `P1-05` = `QA-002 S-04`.
- **Production env validation:** `BE-AUD-003` = `P1-12` = `QA-002 S-04`.
- **Migration `012` & `010`–`012` DB audit:** `BE-AUD-004` + `BE-AUD-008` = `P1-07` + `P1-14` = `REM-008`.
- **ZIP memory, durability, sanitization & ZIP64:** `P0-04` + `P2-21` + `P2-16` + `P3-23`.
- **Cleanup & retention workers:** `BE-AUD-010` = `P1-06` + `P2-17` + `P2-19`.
- **Backup attestation vs. verification:** `BE-AUD-006` = `P1-13` = `REM-006`/`REM-007`.
- **Viewer ordering & `preview_status`:** `BE-AUD-009` = `P3-25` = `QA-001 D-02` = `REM-012`.
- **Frontend/Backend reset & recovery mismatches:** `BE-AUD-007` = `QA-001 D-01` = `DEC-015`; Frontend `F-01`/`F-06` depend on backend reset verification (`BE-001`).

### Critical Dependencies
1. **Wave 0 (`BE-REM-01` Test Harness Safety + `ACCOUNT_DISABLED` fix)** MUST land before running any further DB/reset suites.
2. **`BE-REM-02` (Migration `012` + `010`–`012` DB audit)** MUST pass on an isolated test DB before `BE-REM-03` (rate/session caps migration) or staging validation.
3. **`BE-REM-03` (PostgreSQL distributed rate limiting & upload caps)** MUST be coordinated with **`BE-REM-04` (Idempotency race + `DEC-016`)** and **`BE-REM-06` (Cleanup worker)** because pending-session quota accounting depends on session expiry/cleanup.
4. **Owner decisions (`DEC-015`, `DEC-016`, `DEC-018`)** gate `FE-M-001` (System Reset UI) and `BE-REM-08` (recoverable presentations).

---

## 5. Recommended Remediation Order (Phased & Technically Safe)

- **Wave 0 — Test Safety & Harness Repair (Immediate, Pre-Staging):**
  - `BE-REM-01`: Isolate `TEST_DATABASE_URL` in `env.js`, add disposable-DB allowlist guard, gate destructive reset tests, force `--test-concurrency=1`, remove global `before()` mutations, and reset `is_active = true` on reused test users (`ACCOUNT_DISABLED`).
- **Wave 1 — Database & Production Config Hardening:**
  - `BE-REM-02`: Apply and verify Migration `012` on `seminar-system-test` with live TUS `INSERT`/`UPDATE` boundary tests (`50 MB` and `50 MB + 1`), add topic-allocation size ceiling, and run `docs/database/tests/01`–`04`.
  - `BE-REM-03`: Fix remote DB TLS (`rejectUnauthorized: true`) and production `env.js` validation (HTTPS non-localhost origins + required strong `DESTRUCTIVE_WIPE_SECRET`).
- **Wave 2 — Abuse Controls, Streaming ZIP Worker & Cleanup:**
  - `BE-REM-04`: Implement PostgreSQL-backed distributed rate limits (`login`, `session create`, `heartbeat`, `completion`, `DELETE /presentations/:id`) and per-student/global pending & active upload caps (`DEC-023`), plus atomic idempotency race fix (`P2-18`). *(Do NOT add `REM-016` general upload queue unless staging telemetry shows a bottleneck.)*
  - `BE-REM-05`: Replace in-memory `zipBuilder.js` + `setImmediate` with durable background ZIP worker, streaming archive generation, total-byte/file-count/concurrency caps, ZIP32/64 guard, and sanitized roll-number entry names.
  - `BE-REM-06`: Implement scheduled cleanup/reconciliation worker (`mark_upload_expired`, 72h `purge_after`, 24h ZIP expiry, `reset_previews` purge + `DELETE` grant, `activity_logs` archival policy).
- **Wave 3 — Validation, Contracts & Frontend Alignment:**
  - `BE-REM-07`: Harden OOXML/OLE encrypted-container and `[Content_Types].xml` validation (`P1-10`).
  - `BE-REM-08`: Resolve `DEC-015` (recoverable presentations), `P3-25` (`preview_status`), `REM-006`/`REM-007` (backup runbook/evidence), and sync docs (`API_CONTRACTS.md`, `docs/API_DOCUMENTATION.md`, `render.yaml`).
  - Frontend P0/P1 fixes (`FE-M-001`–`003`, `FE-S-001`–`002`) + Staging validation (`REM-017`) + Cursor QA (`QA-001`, `QA-002`).

---

## 6. Backend / Database Task Breakdown

| Task ID | Description | Priority | Primary Owner | Dependencies | Files / Modules Affected | Acceptance Criteria | Verification Method |
|---|---|---|---|---|---|---|---|
| `BE-REM-01` | Test harness DB guard, serial enforcement, & `ACCOUNT_DISABLED` fixture fix | **P0** | Antigravity | None | `backend/package.json`, `backend/src/config/env.js`, `backend/tests/admin_reset_*.test.js`, `admin_activity_logs.test.js` | Tests read only `TEST_DATABASE_URL`; non-allowlisted DB refuses to run; destructive suites opt-in; reused test users reset `is_active = true`; `pg_get_functiondef` replaced by real `DELETE` test. | Negative test with non-allowlisted DB; full `node --test --test-concurrency=1 tests/*.test.js` passes 43/43. |
| `BE-REM-02` | Apply/verify Migration `012`, topic upload size cap, & `010`–`012` DB audit | **P0** | Antigravity | `BE-REM-01` | `docs/database/migrations/012_presentation_size_guard.sql`, `topicAllocations.routes.js`, `docs/database/tests/01`–`04` | `012` handles Supabase TUS `INSERT`/`UPDATE` metadata cleanly; 50 MB allowed, 50 MB+1 rejected at Storage; topic uploads capped; `01`–`04` pass. | Isolated test DB TUS boundary tests + `docs/database/tests/01`–`04` outputs recorded. |
| `BE-REM-03` | Production DB TLS verification & `env.js` fail-closed production checks | **P0** | Antigravity | None | `backend/src/config/db.js`, `backend/src/config/env.js` | Remote DB uses `rejectUnauthorized: true`; `NODE_ENV=production` rejects localhost/HTTP origins and missing/weak `DESTRUCTIVE_WIPE_SECRET`. | Startup unit tests with invalid prod env + staging TLS handshake check. |
| `BE-REM-04` | Distributed PostgreSQL rate limiting, upload caps, & atomic idempotency | **P0** | Antigravity | `BE-REM-02`, `DEC-016` (for lost-key) | `backend/src/routes/auth.routes.js`, `uploads.routes.js`, `presentations.routes.js`, new DB migration | Hotspot-aware limits (`DEC-023`) + `DELETE` rate limit return `429` + `Retry-After`; per-student/global caps atomic; concurrent duplicate `Idempotency-Key` returns replay, not `409`. | Multi-request concurrency tests, campus-NAT burst test, and staging `REM-017`. |
| `BE-REM-05` | Durable background streaming ZIP worker, caps, & entry-name sanitization | **P0** | Antigravity | `BE-REM-01` | `backend/src/routes/zipExports.routes.js`, `backend/src/utils/zipBuilder.js`, `students.routes.js` | Streaming ZIP generation (bounded RAM); durable lease/recovery across restart; total-byte/file-count/concurrency caps; ZIP64 or hard ZIP32 rejection; sanitized roll-number entry names. | Worst-case 60x50MB RSS/cap test, process-kill recovery test, traversal-name test. |
| `BE-REM-06` | Scheduled cleanup/reconciliation worker & `reset_previews` `DELETE` grant | **P1** | Antigravity | `BE-REM-02` | `backend/src/server.js` / worker module, new migration (`reset_previews` `DELETE` + `activity_logs` archival) | Invokes `mark_upload_expired`; purges `purge_after` objects after 72h; expires/deletes 24h ZIPs; purges expired `reset_previews`; defines `activity_logs` archival. | Time-travel / short-interval isolated DB tests confirming cleanup without touching active data. |
| `BE-REM-07` | Harden OOXML/OLE validation & encrypted-file detection | **P1** | Antigravity | None | `backend/src/utils/uploadVerification.js` | Encrypted OOXML/OLE rejected as `422 PASSWORD_PROTECTED_FILE`; OOXML validates `[Content_Types].xml` without full-file buffering. | Unit tests with encrypted PPTX/DOCX/XLSX, arbitrary ZIP/OLE, and valid corpus. |
| `BE-REM-08` | Align `preview_status`, backup evidence (`REM-006`/`007`), `DEC-015`, & docs | **P1** | Antigravity | `DEC-015`, `DEC-018` | `presentations.routes.js`, `public.routes.js`, `adminReset.routes.js`, `API_CONTRACTS.md`, `render.yaml` | Consistent native PDF `preview_status`; Office Viewer privacy & 1h signed URL documented; `REM-006` runbook + `REM-007` fields; `DEC-015` implemented. | Contract tests + doc cross-check + Cursor `QA-001` sign-off. |

---

## 7. Required API and Database Contract Changes

- **Additive DB Migrations Required (post-`012`):**
  1. `013_*`: Distributed rate-limit & pending/concurrent quota tables/functions (`BE-REM-04`), plus atomic `global_pause` check (`P3-22`).
  2. `014_*`: `DELETE` grant on `reset_previews` for `service_role`, ZIP worker lease/heartbeat columns (if needed), and `008`+`009` privilege lockdown re-applied on all new objects.
- **API Contract Changes:**
  - `429 RATE_LIMITED` + `Retry-After` header on rate-limited routes (`auth/login`, `uploads/sessions`, `heartbeat`, `complete`, `presentations DELETE`).
  - `preview_status` alignment for native PDFs (`public.routes.js` vs `presentations.routes.js`).
  - `REM-007`: Structured backup evidence fields on `POST /api/v1/admin/reset/:operation`.
  - `DEC-015` (pending owner choice): Either mount `GET /management/presentations/recoverable` + `POST /management/presentations/:versionId/restore` or remove them from `management-portal/src/lib/api.ts`.

---

## 8. Verification and Acceptance Criteria

- **Zero Production Impact:** All DB/reset/load tests run exclusively on allowlisted `TEST_DATABASE_URL` / staging (`seminar-system-test`).
- **Backend Suite:** `node --test --test-concurrency=1 tests/*.test.js` passes **100%** (43/43 + new tests for `BE-REM-01`–`08`).
- **Database Scripts:** `docs/database/tests/01`–`04` pass after final migrations (`012`–`014`).
- **Staging Load (`REM-017`):** 40-member peak and 60-device hotspot burst pass with bounded RSS for both 50 MB streaming verification and background ZIP export.

---

## 9. Release Blockers (Genuine P0 Blockers)

1. **`BE-REM-01`:** Destructive test harness safety & `ACCOUNT_DISABLED` reset test failures.
2. **`BE-REM-02`:** Migration `012` live TUS verification & `010`–`012` privilege audit (`01`–`04`).
3. **`BE-REM-03`:** Remote PostgreSQL TLS certificate verification & fail-closed production `env.js` validation.
4. **`BE-REM-04`:** Distributed rate limiting & upload session/concurrency caps.
5. **`BE-REM-05`:** Durable, memory-safe background ZIP export worker + caps + entry-name sanitization.
6. **Frontend P0/P1 & Hardware:** `FE-M-001` (System Reset UI, gated on `DEC-018`) and `REL-001` (Teachmint X field test or explicit owner waiver).

---

## 10. Remaining Project-Owner Decisions

1. **`DEC-015` (Recoverable presentations):** Implement missing backend routes (`/management/presentations/recoverable`, `/:versionId/restore`) OR remove unused methods from `management-portal/src/lib/api.ts`? *(Especially relevant now that passwordless deletion is retained under Option A.)*
2. **`DEC-016` (Lost-idempotency-key behavior):** When a student loses the `idempotency_key` / `upload_session_secret` for an `awaiting_confirmation` session, should a new session be allowed to supersede/clean it up, or must it wait/be cleared by CR?
3. **Topic-allocation max file size (`P1-09`):** Approve an explicit byte ceiling (e.g., 20 MB or 50 MB) for CR/Admin topic-allocation uploads.
4. **`DEC-018` (Enable System Reset UI `FE-M-001`):** Approve enabling reset execution in `management-portal/` once `BE-REM-01` and `REM-006`/`007` pass.
5. **`DEC-017` / `REL-001` (Teachmint X hardware test):** Schedule classroom hardware test or issue an explicit release waiver.
