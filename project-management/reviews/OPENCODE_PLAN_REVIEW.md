# Classora — Independent Review of the Consolidated Remediation Plan

**Author:** OpenCode (Independent QA & Security Reviewer)  
**Date:** 2026-12-10  
**Mode:** Read-only independent review. No application source, tests, SQL/migrations, environment files, deployments, or production data were changed. The only file created/updated is this review.  
**Inputs reviewed:**
- `CLASSORA_REMEDIATION_PLAN.md` (REM-001..REM-017)
- `ANTIGRAVITY_PLAN_REVIEW.md` and `CODEX_PLAN_REVIEW.md`
- `BACKEND_AUDIT.md`, `docs/audit/frontend-audit.md`, `INDEPENDENT_QA_AUDIT.md`
- `QA-001_API_ARCHITECTURE_REVIEW.md`, `QA-002_SECURITY_RELEASE_REVIEW.md`, `REM-003_RATE_LIMIT_TECHNICAL_ASSESSMENT.md`
- `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/TASK_OWNERSHIP.md`, `project-management/TASK_BOARD.md`, `TEAM_ROLES.md`, `RELEASE_CHECKLIST.md`, `DECISION_LOG.md`, `TESTING_STRATEGY.md`
- Direct static verification of `backend/src/`, `backend/tests/`, `docs/database/migrations/`, and both portal sources.

**Binding owner decisions used as constraints:** passwordless roll-number student deletion retained (no password/PIN); Microsoft Office Online Viewer retained; every CR may manage every subject; ZIP exports use background processing (Option B); presentation maximum stays 50 MiB / 52,428,800 bytes with bounded-memory verification; no general upload worker queue without evidence.

**Evidence limits:** This review is static. No destructive test, database migration, TLS handshake, TUS upload, staging load test, browser session, or production request was executed. A finding marked `CONFIRMED` means the code/static evidence is present, not that it was reproduced at runtime. `UNVERIFIED` means the claim depends on runtime, provider, or deployment behavior. Prior audit run counts (for example, 34 pass / 9 cancelled) are treated as prior evidence, not as a fresh pass.

**Severity rubric used here:**
- **P0:** critical destructive-safety, data-loss, compromise, or production-wipe risk. Fix before any production data or destructive testing.
- **P1:** high-impact security, integrity, availability, or owner-decision-compliance issue. Fix before public release/sign-off; staging may proceed only with controls.
- **P2:** medium-risk hardening, UX, documentation, or operational issue. Fix before or shortly after release; not a standalone launch blocker.
- **P3:** low-risk polish or consistency.
- **Release-blocking** is reported separately from severity. An item can be P1 severity but still release-blocking.

---

## 1. Independent Executive Assessment

The consolidated remediation **direction is sound**, and the prior reviews correctly identify several real defects. However, the plan is **not complete enough for owner approval as a production remediation plan**, and the prior reviews contain both severity inflation and important omissions.

### 1.1 What is genuinely urgent

1. **The destructive test harness is a real P0 process-safety defect.** `backend/src/config/env.js:23-25` prefers `DATABASE_URL` over `TEST_DATABASE_URL` in non-production, while `backend/package.json` runs test files without serialization and `backend/tests/admin_reset_execution.test.js:153-187` mutates global `wipe_operations`, `upload_sessions`, and `system_write_gate` state in `before()`. A developer with a production `DATABASE_URL` in the shell can run a destructive reset against production. The consolidated plan has no task for this. Antigravity’s `BE-REM-01` is correct in direction, but it is not incorporated into `CLASSORA_REMEDIATION_PLAN.md`.
2. **Passwordless deletion is owner-accepted, but unlimited automated mass deletion is not.** The public listing returns every active `version_id` and `roll_number` (`backend/src/routes/public.routes.js:165-215`), and `DELETE /api/v1/presentations/:versionId` accepts only the public roll number (`backend/src/routes/presentations.routes.js:316-417`). A script can enumerate and delete every presentation. The owner accepted the *absence of a password/PIN*; that does not accept *unbounded automated deletion*. The plan’s REM-004 lists login, session creation, heartbeat, and completion, but not `DELETE`. Antigravity’s `BE-REM-04` adds DELETE only in the review, not in the consolidated plan.
3. **No server-side rate limiting exists anywhere.** `backend/src/` contains no rate-limit middleware; `RELEASE_CHECKLIST.md:48` records “Not Implemented.” This affects login credential guessing, unauthenticated upload-session creation, public listing, viewer/download signed-URL minting, and DELETE. The plan covers some write paths but not public reads/downloads or DELETE.
4. **ZIP export is not the background processing the owner approved.** `backend/src/routes/zipExports.routes.js:82-159` downloads every file into memory as a `Buffer`, builds a full archive in memory, and uses `setImmediate` fire-and-forget. `backend/src/utils/zipBuilder.js` is STORE-only, uses 32-bit sizes/offsets, has no ZIP64 guard, and uses unsanitized `roll_number` in entry names. A normal large-subject export can exhaust memory and crash the API; a restart loses the job. The consolidated plan has **no ZIP worker task at all**, despite owner Decision #4.
5. **No cleanup/retention worker exists.** `mark_upload_expired`, 72-hour `purge_after`, 24-hour ZIP expiry, expired `reset_previews`, and stale upload sessions are never processed by `backend/src/server.js` or any scheduler. `docs/database/migrations/010_reset_operations_support.sql:541-551` grants only `SELECT, INSERT, UPDATE` on `reset_previews` to `service_role`, so even a future worker cannot delete expired previews without a new grant. The plan has no cleanup task.
6. **Topic-allocation uploads are uncapped.** `topicAllocations.routes.js:29-34` accepts any positive `expected_size_bytes`, and completion uses `maxSizeBytes: undefined` → `Number.MAX_SAFE_INTEGER` (`uploads.routes.js:405-418`). The 50 MB ceiling is presentation-only. The plan’s REM-001/002 do not cover topic uploads.
7. **Remote PostgreSQL TLS verification is disabled.** `backend/src/config/db.js:11` sets `rejectUnauthorized: false` for every non-localhost connection. This is a genuine P1 security defect and release-blocking. Antigravity’s upgrade to P0 is defensible only under a “must close before production” gate; under a severity rubric it is P1, not P0.
8. **Production environment validation does not fail closed.** `env.js:41-43,52-54` defaults both portal origins to localhost and makes `DESTRUCTIVE_WIPE_SECRET` optional, even in production. The reset service does fail closed if the secret is absent (`resetInfrastructure.service.js:101-114,326-329`), so the immediate reset risk is mitigated, but production misconfiguration is still a P1 release gate.
9. **The System Reset UI is wired to execute when the destructive secret is configured, without a recorded owner decision.** `AdminSystemResetPage.tsx:208-215` derives execution capability from `infrastructure_ready && execution_enabled` plus `secret_configured`, and `ResetConfirmationModal.tsx:199-239` submits password, destructive secret, backup attestation, phrase, and idempotency key. `DECISION_LOG.md:211` still says the page “hardcodes `RESET_SERVICE_AVAILABLE = false`,” and `RELEASE_CHECKLIST.md:49,109` still says the UI is disabled. This is a confirmed documentation/decision conflict and a governance problem: `DEC-018` is still `NEEDS OWNER DECISION`. Codex correctly notices the UI is wired, but treats it as verification work rather than unauthorized enablement of an unresolved decision.
10. **Migration 012 is still an unverified release gate, not a proven P0 runtime defect.** The reservation and completion paths already enforce the 50 MB ceiling with bounded streaming. Migration 012 adds Storage-level defense-in-depth, but its `BEFORE INSERT OR UPDATE` trigger on `storage.objects` may break all TUS uploads if `metadata->>'size'` is absent on the initial INSERT, or may reject finalization if the final UPDATE lacks size metadata. It fails closed rather than silently allowing an object, but a fail-closed false positive is still an upload outage. This is P1 severity and release-blocking, but calling it P0 overstates the current runtime evidence.

### 1.2 What the prior reviews got right

- **Antigravity** correctly identifies the test-harness safety issue, the missing rate limits/caps, the ZIP memory/durability problem, TLS, production env hardening, migration 012/010–012 verification, cleanup, idempotency, topic size, backup attestation, and the recoverable-presentation contract gap. Its Wave 0 → Wave 1 → Wave 2 sequence is a sensible dependency order.
- **Codex** correctly identifies that the frontend reset UI is no longer hard-disabled, that the Admin dashboard/System page still display stale “not mounted” copy, that student polling blanks the dashboard, that CR/topic uploads bypass the Student TUS lifecycle, that ZIP polling is fragile, and that no frontend test runner exists. Its frontend source verification is more current than the earlier frontend audit.

### 1.3 What the prior reviews got wrong or left incomplete

- The **consolidated plan**, not the Antigravity review, is the document under review. Antigravity’s proposed `BE-REM-01..08` tasks are **not present** in `CLASSORA_REMEDIATION_PLAN.md`. Approving the plan as written would approve a list that omits test-harness safety, the ZIP worker, the cleanup worker, DELETE abuse controls, the topic cap, idempotency recovery, Office Viewer privacy, frontend test tooling, and reset-UI authorization.
- Antigravity’s **P0 labels are applied to too many items**. TLS, production env, migration 012, and cleanup are release-blocking P1 hardening/verification items, not all P0 runtime defects. The plan needs a stated rubric so “P0” means something consistent.
- Antigravity merges **append-only `activity_logs` growth** into the rate-limiting P0. Log retention is a separate P2 data-growth/PII issue and needs its own decision; it should not obscure the abuse-control work.
- Antigravity’s **`--test-concurrency=1` for the entire suite** is a blunt fix. The better fix is a dedicated destructive-test script with a disposable-DB allowlist and an explicit opt-in flag, while allowing safe tests to run in parallel. Global serialization slows the suite and does not by itself prevent a production target.
- Antigravity’s **“43/43 passes” acceptance criterion is unverified**. The current suite has nine test files, and the prior backend audit records 34 pass / 9 cancelled. Do not use 43/43 as a success claim until it is actually run and recorded.
- Codex’s **F-01 “outdated/fixed”** is correct about the hardcoded flag, but incomplete about `DEC-018`: wiring an unresolved destructive feature is not the same as resolving its authorization. Codex also accepts “backend ownership checks” for passwordless deletion without noting that the only check is roll-number equality and the roll number is public.
- Codex’s **ZIP dependency** says “backend durable job behavior,” but neither the frontend plan nor the consolidated plan schedules that backend work. The frontend cannot consume a durable lifecycle that does not exist.
- Codex’s **Office Viewer** treatment covers usability but not the privacy/TTL implications of a 3600-second signed URL passed to `view.officeapps.live.com`.
- Codex’s **“Admin dashboard stale copy” P1** is overstated; it is P2. The routes exist, and the defect is stale copy/partial-failure rendering, not a security or data-integrity failure.
- Codex’s **“no frontend tests” P1** is a legitimate test-foundation priority, but it is not a runtime P1 defect by itself. It becomes release-blocking only for safe enablement/refactoring of reset and upload flows.

### 1.4 Bottom line

The plan is a **good first consolidation** and is safe to use as the basis for **staged implementation** after the missing P0/P1 tasks are added. It is **not complete enough for owner approval as a production remediation plan**, and production release must remain blocked. The owner should not be asked to approve “REM-001..017” as if that list were exhaustive.

---

## 2. Finding-by-Finding Verification Status

### 2.1 Backend, database, security, and operations

| ID / Finding | Source | Classification | Independent evidence and challenge | Severity / release |
|---|---|---|---|---|
| Destructive test harness can target a non-test DB | Antigravity `BE-REM-01`, OpenCode `P0-01` | **CONFIRMED** | `env.js:23-25` prefers `DATABASE_URL`; `backend/package.json` test script has no target guard or serialization; `admin_reset_execution.test.js:153-187` mutates global reset state before login and later runs `clear_submissions`, `delete_subjects`, and `full_wipe`. | **P0**; release-blocking for any DB/reset testing and for production approval. |
| Reused reset fixture fails with `403 ACCOUNT_DISABLED` | Backend audit `BE-AUD-005`, Antigravity | **PARTIALLY CONFIRMED** | `admin_reset_execution.test.js:197-225` reuses `Suite Reset Admin 1` but updates only Auth email/password; it does not set `public.users.is_active = true`. Static evidence supports the failure, but the exact 403 was not reproduced in this review. | **P1** test reliability; not a runtime product defect. |
| GUC-bypass test is source-text-only | Backend audit `BE-AUD-008`, Antigravity `P2-20` | **CONFIRMED** | `admin_reset_infra.test.js:266-272` reads `pg_get_functiondef('public.zip_export_items_guard()')`; it does not attempt a real unauthorized DELETE and observe the trigger. | **P2** test gap. |
| No server-side rate limiting or upload caps | `P0-02`, `BE-AUD-001`, QA-002 S-01 | **CONFIRMED** | No rate-limit middleware in `backend/src/`; `RELEASE_CHECKLIST.md:48` says “Not Implemented.” The plan’s REM-003..005 cover login, session creation, heartbeat, completion, pending/concurrent caps, but not public reads/downloads or DELETE. | **P1**; release-blocking for public launch. |
| Passwordless deletion allows automated mass deletion | OpenCode `P0-03`, owner Decision #1 | **CONFIRMED** | Public listing exposes `version_id` + `roll_number` (`public.routes.js:165-215`); DELETE validates only body `roll_number` (`presentations.routes.js:316-417`); no DELETE rate limit/cap. Owner accepted no password/PIN, not unlimited scripted deletion. | **P1**; release-blocking until compensating controls exist. |
| In-memory ZIP export, fire-and-forget, no recovery | `P0-04`, `P2-21`, `P2-16`, `P3-23` | **CONFIRMED** | `zipExports.routes.js:82-159` downloads each object with `arrayBuffer()`, accumulates `entries`, builds one `zipBuffer`, uploads it; `setImmediate` at line 264 starts work without durable lease/heartbeat. No total-byte/file-count/concurrency caps. `zipBuilder.js:23-82` uses 32-bit sizes/offsets and no ZIP64 guard. | **P1**; release-blocking because owner Decision #4 requires durable background ZIP. |
| ZIP entry-name traversal / unsanitized roll number | OpenCode `P2-16` | **CONFIRMED** | `zipExports.routes.js:127` builds `${row.roll_number} - ${safeFilenamePart(subjectName)}.${ext}`; only the subject is sanitized. A malicious/admin-created roll number containing `../` can produce a traversal-style entry name. | **P2**; not a standalone launch blocker. |
| Remote DB TLS disables certificate verification | `P1-05`, `BE-AUD-002` | **CONFIRMED** | `db.js:11` uses `{ rejectUnauthorized: false }` for every non-localhost `DATABASE_URL`. | **P1**; release-blocking. |
| Production env allows localhost origins and optional wipe secret | `P1-12`, `BE-AUD-003` | **CONFIRMED** | `env.js:41-43` defaults both portal origins to localhost; `env.js:52-54` passes through an optional secret; there is no `NODE_ENV === 'production'` refinement. `cors.js:17` only relaxes LAN origins in non-production, so production still accepts explicitly configured localhost. Reset execution itself fails closed if the secret is unset (`resetInfrastructure.service.js:101-114`). | **P1**; release-blocking for production config. |
| Migration 012 Storage size trigger unverified | `P1-07`, `BE-AUD-004` | **UNVERIFIED** | `012_presentation_size_guard.sql:25-50` requires `storage.objects.metadata->>'size'` and uses a `BEFORE INSERT OR UPDATE` trigger. If TUS creates the object row without size metadata, the trigger may abort all presentation uploads; if finalization does not update size, it rejects finalization rather than silently allowing an oversized object. Either way, a false-positive fail-closed path can become an upload outage. Not tested against live Supabase TUS. | **P1**; release-blocking verification gate, not proven P0. |
| Migrations 010–012 privilege audit not re-run | `P1-14`, `BE-AUD-008` | **UNVERIFIED** | `RELEASE_CHECKLIST.md:31,55-56` records 010–012 pending; `04_default_privileges_and_triggers_check.mjs` previously failed on Supabase default privileges. No fresh evidence. | **P1**; release-blocking. |
| No cleanup/retention worker | `P1-06`, `P2-17`, `P2-19`, `BE-AUD-010` | **CONFIRMED** | `server.js` starts only the HTTP listener; no cron/interval worker. `mark_upload_expired` is unused by backend code. `purge_after` is set in `presentations.routes.js:380` and `uploads.routes.js:568` but never processed. ZIP `expires_at` is computed but no object deletion. `010` grants no DELETE on `reset_previews`. | **P1**; release-blocking if 72h/ZIP retention is promised. |
| Topic-allocation upload size uncapped | `P1-09` | **CONFIRMED** | `topicAllocations.routes.js:29-34` accepts any positive integer; `uploads.routes.js:405-418` passes `maxSizeBytes: undefined` for non-presentation purposes, so `verifyStorageResponse` uses `Number.MAX_SAFE_INTEGER`. | **P1**; release-blocking storage-abuse gap. |
| Idempotent replay loses secret/TUS token; duplicate key race | `P1-08`, `P2-18`, `DEC-016` | **CONFIRMED** | `uploads.routes.js:228-239` returns only `upload_session_id`, `status`, `session_expires_at`, and `reused: true`; no session secret or TUS token. A lost-response retry cannot resume. Concurrent same-key insert is mapped to `409 DUPLICATE_CONFLICT` rather than replaying. `DEC-016` is unresolved. | **P2**; feature-recovery gap, becomes more important once caps are enforced. |
| Reset `backup_reference` is free-text attestation | `P1-13`, `BE-AUD-006` | **CONFIRMED** | `adminReset.routes.js:43-47` accepts any 6–120 character string. It is not backup verification. `DEC-021` correctly requires a manual procedure; REM-006/007 are planned but not implemented. | **P1** for reset enablement; not a production blocker if reset remains disabled. |
| Unmounted recoverable-presentation routes | `D-01`, `BE-AUD-007`, `DEC-015` | **CONFIRMED** | `management-portal/src/lib/api.ts:478-500` calls `GET /management/presentations/recoverable` and `POST /management/presentations/:versionId/restore`; neither is mounted in `backend/src/app.js`. | **P1**; release-blocking contract mismatch until DEC-015 is resolved. |
| System Reset UI wired to execute without recorded decision | OpenCode governance finding; Codex F-01 | **CONFIRMED** | `AdminSystemResetPage.tsx:208-215` computes `canTriggerOperation` from backend status and `secret_configured`; `ResetConfirmationModal.tsx:199-239` executes when the secret is configured. `DECISION_LOG.md:211` still says the page hardcodes `false`; `RELEASE_CHECKLIST.md:49,109` still says disabled. `DEC-018` remains `NEEDS OWNER DECISION`. | **P1** governance/release gate for reset enablement. |
| `execution_enabled: true` hardcoded in status | OpenCode `P2` consistency | **CONFIRMED** | `adminReset.routes.js:81-84` always returns `infrastructure_ready: true` and `execution_enabled: true`; only `secret_configured` varies. The UI treats these as authorization signals. | **P2**; semantics/clarity. |
| OOXML/OLE magic-byte validation is container-level | `P1-10` | **PARTIALLY CONFIRMED** | `uploadVerification.js:112-117` accepts any ZIP (`PK\x03\x04`) as `PPTX` and any OLE header as `PPT`; it does not require `[Content_Types].xml` or a valid OOXML package. `isLikelyEncrypted` only checks for `EncryptedPackage` in the first 64 KiB, so encrypted OOXML detection is not guaranteed. This is a validation weakness, not an auth bypass. | **P2**; content-type spoofing/UX risk, not P1 security. |
| Activity logs append-only and unbounded | `P2-15`, `P0-02` merged | **CONFIRMED** | `005_activity_logs.sql:376-383` blocks UPDATE/DELETE via trigger. Failed logins insert permanent rows (`auth.routes.js:39-41,65-67`). No archival/retention job. | **P2**; data growth/PII retention, separate from rate limiting. |
| Public listing/download mint signed URLs without bounds | OpenCode abuse finding | **CONFIRMED** | Public list and viewer/download routes have no rate limit; `presentations.routes.js:181-183` mints a 3600s signed URL for Office Viewer. | **P2**; egress/DoS/enumeration risk, conditional on public exposure. |
| Office Viewer signed-URL privacy/TTL | `P1-11`, owner Decision #2 | **OWNER-ACCEPTED RISK** | Office Viewer is approved. `presentations.routes.js:179-203` sends an encoded signed URL to `view.officeapps.live.com`, valid 3600s. The plan’s REM-013 addresses fallback order, not third-party disclosure, TTL minimization, referrer policy, or documentation. | **P2** documentation/privacy; not a blocker because viewer is accepted. |
| Delete is blocked during pause despite comment saying it is allowed | OpenCode `P3` | **CONFIRMED** | `presentations.routes.js:314` says “Allowed during subject lock & global pause,” but line 325 calls `assert_write_gate_open()`, and `006_management_and_upload_workflows.sql:206-212` rejects any gate mode other than `open`. | **P3**; clarify intended behavior. |
| Preview-status mismatch for native PDF | `P3-25`, `BE-AUD-009`, `D-02` | **CONFIRMED** | `public.routes.js` reports `ready`/`not_required` differently from `presentations.routes.js`; REM-012 is planned but no selection is recorded. | **P3**; consistency. |
| `DESTRUCTIVE_WIPE_SECRET` optional in env | `P1-12` metadata | **PARTIALLY CONFIRMED** | `env.js:43` makes it optional, but `resetInfrastructure.service.js:101-114,326-329` refuses execution when it is absent or blank. The risk is production readiness/UX, not an immediate bypass. | **P2** config; covered by REM-009. |

### 2.2 Frontend and contract findings

| ID / Finding | Source | Classification | Independent evidence and challenge | Severity / release |
|---|---|---|---|---|
| Reset UI hardcoded `RESET_SERVICE_AVAILABLE = false` | Frontend audit F-01, Codex | **FALSE/OUTDATED** | Current `AdminSystemResetPage.tsx` calls `getAdminResetStatus`, maps operations, and opens the modal; `api.ts` has preview/execute/operation/retry methods. The hardcoded flag is gone. However, the new behavior needs `DEC-018` authorization. | **P1 governance**, not a P0 rebuild. |
| Wrong last-reset action `SYSTEM_RESET_COMPLETED` | F-06 | **FALSE/OUTDATED** | Current page filters `WIPE_COMPLETED`; regression test still recommended. | **P3**. |
| Admin dashboard/System stale “API unavailable” copy | F-02, F-05 | **CONFIRMED** | `AdminDashboardPage.tsx:608` still renders “API unavailable”; lines 626-627 say the activity endpoint is not mounted; lines 741-743 say no admin health route exists. Both routes are mounted (`adminSystem.routes.js:194`, `admin_activity_logs` router). | **P2**; Codex’s P1 is overstated. |
| Student 25s poll clears rows / no refresh state | F-04 | **CONFIRMED** | `DashboardPage.tsx:60-61` calls `setLoading(true)` on every load; interval at lines 97-100 does not pass an abort signal or preserve rows. | **P2**. |
| CR/topic uploads use one-shot manual TUS | F-07 | **CONFIRMED** | `CrUploadModal.tsx` / `TopicUploadModal.tsx` POST a TUS resource and PATCH the whole file once, then call completion via raw `fetch`; no chunking, retry, heartbeat, cancel, or central 401 handling. | **P1** for 50 MB reliability; not a security defect. |
| ZIP polling 800 ms ignores errors | F-21 | **CONFIRMED** | `ZipExportModal.tsx:106-113` polls every 800 ms and ignores transient errors; no backoff/failure threshold/visibility handling. | **P2**. |
| No frontend test runner | F-03 | **CONFIRMED** | Both portal `package.json` files have only `dev`, `build`, `preview`, `typecheck`; no test files/scripts. | **P1 test foundation**; not a runtime defect. |
| Modal focus trap/restoration missing | F-08 | **CONFIRMED** | Shared dialogs lack focus trap/initial focus/restoration; reset/upload dialogs are high-risk for accidental activation. | **P2**. |
| API GETs send JSON `Content-Type`; no timeout policy | F-12 | **CONFIRMED** | Both `lib/api.ts` helpers set JSON headers on GETs; raw upload calls lack timeouts. | **P3/P2**; resilience. |
| Unmounted recoverable calls in client | `DEC-015` | **CONFIRMED** | See backend table. Codex’s review omits this in its frontend task list. | **P1**; release-blocking contract mismatch. |
| Admin/System docs and release checklist stale | F-01/F-05, DEC-018 | **CONFIRMED** | `DECISION_LOG.md:211`, `API_CONTRACTS.md:233`, `ARCHITECTURE.md:94`, `RELEASE_CHECKLIST.md:49,109` still describe a disabled reset UI. The source is enabled. | **P2 docs**, **P1 governance** for reset. |
| No `render.yaml`/CI | `P3-27`, F-24 | **CONFIRMED** | No `render.yaml`, no `.github/workflows/*`; only portal `vercel.json` files exist. | **P2** deployment readiness. |
| N+1 dashboard calls / aggregate endpoint | F-10, Codex FE-M-108 | **PARTIALLY CONFIRMED** | Per-subject calls exist; an aggregate endpoint is not established. For ~40 students, frontend concurrency bounding is sufficient; a new backend endpoint is premature. | **P3**; defer/overengineering. |

### 2.3 Plan-level gaps, conflicts, and overengineering

| Plan issue | Classification | Evidence and challenge |
|---|---|---|
| No task for destructive test-harness safety | **CONFIRMED** | REM-001..017 do not include Antigravity `BE-REM-01`. The plan cannot be approved as complete without a Wave 0 task. |
| No ZIP background worker despite owner Decision #4 | **CONFIRMED** | REM-001/002 are presentation verification; REM-016 is completion capacity; no REM covers `zipExports.routes.js` / `zipBuilder.js` durability, caps, or recovery. Antigravity `BE-REM-05` exists only in the review. |
| No cleanup/retention worker | **CONFIRMED** | REM-005 mentions “stale state/storage cleanup is explicit” in acceptance criteria, but there is no implementation task, scheduler, grant migration, or test. Antigravity `BE-REM-06` is not in the plan. |
| No DELETE abuse controls | **CONFIRMED** | REM-004 lists login/session/heartbeat/completion; no DELETE. Public enumeration + delete is the highest-impact consequence of owner Decision #1. |
| No topic-allocation size cap | **CONFIRMED** | REM-001/002 are presentation-only. `topicAllocations.routes.js` and `uploads.routes.js:418` remain uncapped. |
| No lost-idempotency-key recovery task | **CONFIRMED** | REM-016 mentions same-key retries, but no task resolves `DEC-016` or the replay response omission. |
| No Office Viewer privacy/TTL task | **CONFIRMED** | REM-013 is fallback order; no task documents third-party disclosure or 3600s URL behavior. |
| No public read/download rate-limit task | **CONFIRMED** | REM-004 does not cover public listing, viewer, or download signed-URL minting. |
| No frontend test-foundation or UI task set | **CONFIRMED** | The consolidated plan has REM-010..015 documentation/contract/UX items but no task for frontend tests, reset UI authorization, Admin dashboard copy, Student polling, CR/topic TUS, or ZIP UX. Codex’s FE tasks are not merged. |
| REM-014 assumes reset UI is disabled; source is enabled | **CONFIRMED** | REM-014 says “UI availability remains governed by recorded owner decision,” but code enables execution based on backend status. `DEC-018` is unresolved and its text is stale. |
| REM-016 may be overengineered / conflicts with owner direction | **PARTIALLY CONFIRMED** | A 40-student class with bounded 50 MB streaming does not obviously need a distributed PostgreSQL worker-permit queue. A simple bounded semaphore + retryable 429/503 may suffice until staging telemetry proves otherwise. The plan labels REM-016 P0; Antigravity says do not add a general upload queue without evidence. Clarify scope. |
| Antigravity’s `BE-REM-01..08` not merged into the plan | **CONFIRMED** | The owner is being asked to review a plan whose own review adds six or more required tasks. The plan’s REM list must absorb the accepted tasks or explicitly state that the review tasks supersede it. |
| Plan lacks a consistent P0/P1 rubric | **CONFIRMED** | “P0” is used for test safety, TLS, migration verification, rate limits, ZIP, backup evidence, and staging validation. A rubric is needed so the owner can compare risk. |
| Plan acceptance criteria sometimes claim passes without recorded commands/environment | **PARTIALLY CONFIRMED** | REM-001/002 statuses say checks pass, but the plan does not record exact commands, environment, verifier, or dates for those runs. The release checklist still marks BE-001 pending. Treat as claimed, not independently verified. |

---

## 3. Priority Corrections

### 3.1 Required plan corrections (add tasks or change scope)

1. **Add `REM-018 — Destructive test harness safety` (P0).** Require `TEST_DATABASE_URL` explicitly in test mode, reject non-allowlisted targets (database name/host allowlist), add an explicit `ALLOW_DESTRUCTIVE_TESTS=1` opt-in, isolate destructive suites into a separate script, remove global `before()` mutations where possible, reset reused fixture users to `is_active = true`, and replace `pg_get_functiondef` checks with behavioral trigger tests. Do not rely only on `--test-concurrency=1`.
2. **Add `REM-019 — Passwordless-deletion abuse controls` (P1, release-blocking).** Include `DELETE /api/v1/presentations/:versionId` in the rate-limit design; add per-roll and global deletion caps, `Retry-After`, audit request/IP context, and an explicit confirmation step. Preserve no password/PIN. Consider a short-lived delete-intent token to stop blind scripting without adding authentication.
3. **Add `REM-020 — Durable background ZIP worker` (P1, release-blocking).** Define caps (max files, total bytes, per-file bytes, concurrent jobs), a lease/heartbeat/claim design, crash recovery, idempotent item processing, streaming or temp-file archive generation, ZIP64 guard or hard >4 GB / >65,535-entry rejection, sanitized roll-number entry names, and cleanup of temp/failed objects. Add regression tests.
4. **Add `REM-021 — Cleanup/retention worker` (P1, release-blocking).** Schedule `mark_upload_expired`, 72h `purge_after` object deletion, 24h ZIP expiry/deletion, expired `reset_previews` deletion, and stale `awaiting_confirmation` handling. Add the `DELETE` grant on `reset_previews` via a reviewed migration. Define `activity_logs` retention/archival separately.
5. **Add `REM-022 — Topic-allocation size cap` (P1).** Obtain an owner-approved ceiling (for example 20 MB or the same 50 MB), apply it at reservation and completion, and pass `maxSizeBytes` for `TOPIC_ALLOCATION`.
6. **Add `REM-023 — Idempotency/lost-response recovery` (P2, with `DEC-016`).** Define replay semantics for a retained key, the lost-key/new-session path, concurrent duplicate-key handling, and same-key completion. Return a resumable response or an actionable conflict; do not return a useless `reused: true` payload.
7. **Add `REM-024 — Office Viewer privacy and TTL` (P2).** Document third-party disclosure, signed-URL lifetime, referrer policy, and logging. Evaluate a shorter TTL; keep 3600s if the viewer needs it. Do not replace the viewer.
8. **Add `REM-025 — Frontend test foundation and reset-UI authorization` (P1/P2).** Establish a test runner in both portals, add contract fixtures for reset/upload/ZIP/role routing, and gate reset execution behind a recorded `DEC-018` owner approval. Until approval, the UI must either remain non-executable or be explicitly documented as owner-authorized.
9. **Add `REM-026 — Admin dashboard/System live-state and Student refresh fixes` (P2).** Remove stale “not mounted” copy, render live health/activity with partial-failure states, preserve student rows during background refresh, and add bounds to ZIP polling.
10. **Add `REM-027 — Public read/download abuse controls` (P2, conditional).** Rate-limit public listing, viewer, and download signed-URL minting, or document why the 40-user closed-campus deployment does not require it. Include enumeration/scraping considerations.

### 3.2 Severity corrections to the prior reviews

| Prior label | Corrected treatment | Reason |
|---|---|---|
| Antigravity `P0` for DB TLS | **P1, release-blocking** | Real MITM/credential-exposure risk, but not an active data-loss defect and fixable by configuration before release. |
| Antigravity `P0` for production env validation | **P1, release-blocking** | The reset service fails closed when the secret is absent; the residual risk is misconfiguration/localhost origins. |
| Antigravity `P0` for migration 012 | **P1, release-blocking verification gate** | Reservation/completion already enforce 50 MB with bounded streaming; 012 is defense-in-depth and may break TUS. |
| Antigravity `P0` for ZIP | **P1, release-blocking** | Availability/reliability and owner-decision compliance; P0 only if “launch-critical feature” is the rubric. |
| Antigravity `P0-02` merging `activity_logs` growth | **Split:** P1 rate limiting; P2 log retention | Different controls, owners, and failure modes. |
| Codex `P1` for Admin dashboard stale copy | **P2** | No security/data impact; routes exist; UI copy is wrong. |
| Codex `P1` for no frontend tests | **P1 test foundation, not runtime P1** | Important prerequisite, but not a production failure by itself. |
| OpenCode prior `P0-03` passwordless deletion | **P1 compensating controls, owner-accepted base model** | Antigravity’s correction is right in principle, but the plan still lacks the controls. |
| OpenCode prior `P1-11` Office Viewer | **P2 privacy/documentation, owner-accepted** | Viewer is approved; the remaining issue is disclosure/TTL, not a blocker. |
| OpenCode prior `P3-26` CR permissions | **Closed/accepted** | Owner Decision #3; no code change. |
| OpenCode prior `P1-10` OOXML/OLE | **P2** | Container-level validation accepts arbitrary ZIP/OLE, which is a weakness, but not an auth bypass. |

### 3.3 Duplicates, conflicts, and safely deferrable work

**Duplicates to merge (do not create separate implementations):**
- Rate limiting: `BE-AUD-001` = `P0-02` = QA-002 S-01 = REM-003/004/005. One PostgreSQL-backed enforcement design.
- DB TLS and production env: `BE-AUD-002` + `BE-AUD-003` = `P1-05` + `P1-12` = REM-009. One configuration task.
- Migration 012 and 010–012 audit: `BE-AUD-004` + `BE-AUD-008` = REM-001/008. One isolated-DB verification plan.
- ZIP memory/durability/sanitization: `P0-04` + `P2-16` + `P2-21` + `P3-23` = one REM-020.
- Cleanup: `P1-06` + `P2-17` + `P2-19` + `BE-AUD-010` = one REM-021.
- Backup evidence: `P1-13` + `BE-AUD-006` = REM-006/007.
- Viewer/privacy/preview status: `P1-11` + `P3-25` + `BE-AUD-009` = REM-012/013/024.
- Reset docs/UI: `F-01` + `DEC-018` + REM-014 = one authorization/documentation task.

**Conflicts to resolve:**
- `DEC-018` says reset UI is hard-disabled; source enables it. Decide authorization before production.
- REM-014 says UI availability follows owner decision; code follows backend `secret_configured`/`execution_enabled`.
- REM-016 is P0 in the plan, but Antigravity says not to add a general upload queue without telemetry, and owner direction discourages a general worker queue. Scope it to completion verification or defer.
- Release checklist says migrations 010–012 and backend tests are pending; REM-001/002 statuses say checks pass. Record exact commands/environment or stop claiming passes.
- Antigravity says “all three audits agree”; they agree on direction, not on severity, and several findings are stale.

**Safely deferrable (do not block initial owner approval of staged implementation):**
- Aggregate dashboard endpoint / N+1 backend work (P3).
- Shared UI primitive consolidation, dead navbar removal, favicon/metadata, error boundary, lint/CI polish (P2/P3), provided a minimal test runner is added.
- Full OOXML package validation beyond container checks (P2), if the accepted risk and unsupported-file UX are documented.
- ZIP64 support if the owner approves a hard cap below 4 GB / 65,535 entries.
- Activity-log archival automation if a retention policy is approved; a manual/periodic export can be an interim control.
- Broader accessibility polish beyond the reset/delete/upload dialogs (P2/P3).

**Not safely deferrable:**
- Test harness safety, DELETE abuse controls, ZIP durability/caps, cleanup worker, topic cap, TLS/env fail-closed, migration 012 verification, DEC-015 contract resolution, and reset-UI authorization.

---

## 4. Security and Data-Integrity Risks

1. **Production wipe via test harness (P0).** `env.js` prefers `DATABASE_URL`; reset tests call `clear_submissions`, `delete_subjects`, and `full_wipe`. A single `npm test` against a production URL is catastrophic. The control must be enforced in code, not by developer discipline.
2. **Automated mass deletion (P1).** The public list is a ready-made target list. Without a DELETE limiter/cap, one script can soft-delete every presentation. The 72h recovery window is only useful if the purge worker is not running and an operator can restore; the current absence of a purge worker accidentally preserves data, but that is not a designed control.
3. **Unauthenticated resource exhaustion (P1).** No rate limits or pending/global caps: repeated session creation, heartbeat/completion spam, public listing/download URL minting, and failed-login logging can exhaust storage, DB connections, memory, or logs.
4. **ZIP OOM and lost jobs (P1).** A 60-student subject at 50 MB each implies roughly 3 GB of source bytes plus archive/copy overhead. The single Node process can be killed, losing the job and any in-flight request handling. There is no durable lease or restart recovery.
5. **Silent TUS breakage from Migration 012 (P1).** A `BEFORE INSERT` trigger that requires `metadata->>'size'` can reject the initial Storage insert if TUS does not provide size at creation. The failure mode is “all uploads fail” rather than “oversized upload rejected.” This must be tested on staging before applying to production.
6. **DB transport interception (P1).** `rejectUnauthorized: false` means a network attacker who can intercept the DB connection can present any certificate. The DB credentials and student data are exposed.
7. **Production misconfiguration (P1).** Localhost origins and optional destructive secret can leave a production deployment with the wrong CORS allowlist or an unusable/weak reset control. The reset service fails closed, but the deployment can still be incorrectly configured.
8. **Reset enablement without authorization (P1 governance).** A management user with the password and destructive secret can execute a reset from the UI today. If that is not the owner’s intent until `DEC-018`, it is an unauthorized capability, not merely a documentation mismatch.
9. **Third-party file disclosure (P2 accepted).** Office Viewer receives a 1-hour signed URL and the PPT/PPTX bytes. The owner accepted the viewer; the residual risks are third-party processing, URL leakage via logs/referrers, and a longer-than-necessary window.
10. **Retention promises not implemented (P1).** The UI/release docs imply 72h recovery, 24h ZIP expiry, and 7-day confirmation behavior. Without a worker, objects and rows persist indefinitely. This is a privacy/storage-integrity issue and a false operational promise.
11. **ZIP path traversal and ZIP32 limits (P2).** Unsanitized roll numbers can create traversal-style entry names; 32-bit sizes/offsets can produce a corrupt archive above 4 GB or 65,535 entries. These are limited by current class size but should be capped and sanitized.
12. **Idempotency/lost-response (P2).** A student who loses the response cannot resume with the same key; a concurrent retry gets a conflict. With pending caps, the student may be unable to upload until cleanup. The recovery path must be defined.

---

## 5. Dependency and Risk Matrix

| Work item | Prerequisites | Suggested owner | Completion evidence | Failure mode if wrong | Release-blocking |
|---|---|---|---|---|---|
| `REM-018` Test harness safety | None (Wave 0) | Antigravity | Negative non-allowlisted target test; destructive suite opt-in; real trigger DELETE test; serial/isolated run evidence | Production wipe or false “tests pass” | **Yes (P0)** |
| `REM-001/002` 50 MB reservation + bounded completion | Migration 012 draft; staging TUS | Antigravity | Exact 52,428,800 / +1 tests; streamed memory bound; no commit on mismatch | Oversized object or memory exhaustion | **Yes (P1 verification)** |
| `REM-008` Migration 012 + 010–012 audit | Isolated test DB; `REM-018` | Antigravity | Clean 001–012 migration; TUS INSERT/UPDATE boundary tests; grants/RLS/triggers pass | All TUS uploads break or Storage uncapped | **Yes (P1)** |
| `REM-009` TLS + production env | Provider CA/connection details | Antigravity | TLS verify-full handshake; production startup rejects localhost/insecure origins/missing secret | MITM or insecure production config | **Yes (P1)** |
| `REM-003/004/005` Rate limits + caps | `DEC-023`; PostgreSQL atomic design | Antigravity | 429 + Retry-After; NAT burst; concurrent cap tests; cross-instance | Credential stuffing, storage exhaustion, race past caps | **Yes (P1)** |
| `REM-019` DELETE abuse controls | `REM-003/004` design; owner-approved thresholds | Antigravity + Owner | DELETE 429/cap tests; audit context; confirmation path | Automated mass deletion | **Yes (P1)** |
| `REM-020` Durable ZIP worker | `REM-018`; owner-approved caps | Antigravity | 60×50MB RSS/cap test; kill/restart recovery; traversal test; ZIP64/cap test | API OOM, lost jobs, corrupt ZIP | **Yes (P1)** |
| `REM-021` Cleanup/retention worker | `REM-008`; `reset_previews` DELETE grant | Antigravity | Time-travel/short-interval tests for upload expiry, 72h purge, 24h ZIP, preview deletion | Indefinite retention, quota bloat, broken promises | **Yes (P1 if retention promised)** |
| `REM-022` Topic size cap | Owner-approved ceiling | Antigravity + Owner | Reservation and completion rejection tests at limit/+1 | Storage abuse via topic uploads | **Yes (P1)** |
| `REM-023` Idempotency recovery | `DEC-016` | Antigravity + Owner | Replay/resume tests; concurrent duplicate test; lost-key path documented | Stuck sessions, duplicate uploads, user dead-end | No (P2) |
| `REM-006/007` Backup evidence | `DEC-021`; design approval | Antigravity + Owner | Structured evidence persisted; negative/positive reset validation; runbook | Destructive reset without meaningful recovery evidence | **Yes for reset enablement (P1)** |
| `REM-014/024` Reset UI authorization + viewer privacy | `DEC-018`; staging reset verification | Owner + Antigravity + OpenCode | Recorded decision; UI gate/flag; privacy/TTL docs; staging E2E | Unauthorized reset or privacy surprise | **Yes for reset enablement (P1)** |
| `REM-015` PDF preview / hardware | `DEC-017`; Teachmint X | Owner + OpenCode | Field validation or explicit waiver | Classroom viewer failure | Owner gate |
| `REM-010` DEC-015 recovery routes | Owner choice | Owner + Antigravity/OpenCode | Routes mounted and tested, or client methods removed; API contract aligned | 404s from management UI | **Yes (P1)** |
| `REM-011/012` Contract/preview alignment | `REM-010`; semantics choice | OpenCode/Antigravity | Contract cross-check; route tests | Wrong client behavior | No/P2 |
| `REM-025` Frontend tests + reset UI | Test tooling approval | OpenCode | Test runner; reset/upload/ZIP/role fixtures; typecheck/build | Regressions in destructive/upload flows | **Yes for enablement (P1)** |
| `REM-026` Admin/Student UX | Test foundation | OpenCode | Live-state tests; non-blanking poll test | Misleading Admin data, flicker | No/P2 |
| `REM-017` Staging validation | `REM-001/002/004/005/016/020` deployed | QA/Integration | 40/60-device report, RSS/latency/error counts, owner disposition | Unproven capacity/limits | **Yes (P1 gate)** |
| Production deployment config (`render.yaml`, CI, env) | All above; owner approval | Antigravity/OpenCode | Deployment smoke test; env attestation; rollback tag | Broken deploy or secret leak | **Yes (P1)** |

**Dependency order recommendation:** `REM-018` → `REM-008` (including 012) → `REM-009` → `REM-003/004/005` + `REM-019` + `REM-022` → `REM-020` + `REM-021` → `REM-023`/`REM-010`/`REM-006/007`/`REM-024` → `REM-025/026` → `REM-017` staging → owner go/no-go.

---

## 6. Required Regression Tests

### 6.1 Test-harness and database safety
- Refuse to start tests when the target is not an allowlisted disposable DB; negative test with a production-like URL.
- Destructive suites require an explicit opt-in env var and run in a separate script; safe suites may run in parallel.
- Replace the `pg_get_functiondef` check with a real unauthorized `DELETE` attempt that observes the trigger rejection.
- Reused fixture users are reset to `is_active = true`; reset suites run twice in a row without `ACCOUNT_DISABLED`.
- Record exact command, environment, timestamp, and verifier. Do not claim 43/43 until executed.

### 6.2 50 MB and TUS boundaries
- Reservation: 52,428,800 accepted; 52,428,801 rejected with 413 before authorization.
- Completion: exact limit accepted; over-limit rejected without commit; declared-size mismatch rejected; zero-byte/missing/malformed rejected.
- Streaming: memory bounded by transport chunk + 64 KiB head + 8 KiB tail; no full-object buffer.
- Migration 012: TUS INSERT/UPDATE at 0, 1, exact limit, limit+1; missing size metadata; direct signed upload; multi-chunk/resume; abort; replacement; non-presentation object unaffected; error maps to a usable 4xx, not a silent 500.
- Topic: same matrix at the owner-approved cap, including completion.

### 6.3 Abuse, caps, and deletion
- 429 + `Retry-After` for login, session creation, heartbeat, completion, DELETE, public listing, viewer, download.
- Per-student pending/concurrent caps, global caps, terminal-state release, expired-session release; concurrent requests cannot race past limits.
- DELETE: per-roll and global caps; enumeration script cannot delete the whole class; audit records request context; recovery path returns expected status.
- Shared-NAT burst: 40 members/60 devices do not block legitimate students.
- Concurrent duplicate `Idempotency-Key`: one reservation, replay response, no 409 dead-end.

### 6.4 ZIP worker
- Worst-case 60×50 MB (or scaled-down equivalent) RSS stays within budget; total-byte/file-count cap rejects before OOM.
- Process kill mid-export; restart recovers or marks failed with actionable status; no duplicate archive.
- Missing/unauthorized storage object: item skipped or job failed with counts, not a crash.
- `../` roll-number entry name rejected/sanitized; ZIP64/cap behavior defined; temp files cleaned.
- Download URL expires; expired job can be re-queued; 24h cleanup removes object and row.

### 6.5 Cleanup/retention
- Upload session past 2h/30m/7-day deadlines transitions correctly; expired sessions stop consuming quota.
- 72h `purge_after` deletes the storage object and marks the row; active/recoverable rows untouched.
- 24h ZIP expiry deletes object/row; `reset_previews` expired rows can be deleted by `service_role`.
- Activity-log retention/archival path works without breaking append-only guarantees for normal users.

### 6.6 Reset and backup
- Preview expiry, blocker display, `can_execute=false`, stale preview rejected.
- Missing/invalid backup evidence rejected; manual attestation labeled; evidence persisted with the operation.
- Wrong password/secret/phrase rejected; correct values accepted; idempotent replay does not double-execute.
- HTTP 207/interrupted/unknown outcome exposes safe status/retry-storage; no secret retained in UI memory/state.
- Reset UI cannot execute unless owner-authorized flag/config is present.

### 6.7 Frontend
- Reset status/preview/execute/operation/retry flows with 401/403/207/timeout.
- CR and topic TUS: chunking, retry, resume, cancel, progress, heartbeat, 401 handling; 50 MB presentation boundary.
- Student dashboard: initial skeleton only; background refresh preserves rows; overlapping polls abort; hidden tab pauses.
- ZIP: queued/running/ready/failed/expired; backoff, max failures, visibility, retry.
- Admin dashboard/System: live data, partial failure, retry; no “not mounted” copy for mounted routes.
- Dialog focus enters/traps/returns; table captions/scope; keyboard-only reset/delete/upload.
- Typecheck and build in both portals; contract fixtures for DEC-015 and reset action names.

### 6.8 Contract and deployment
- `studentApi`/`managementApi` calls match mounted routes; no 404 recovery calls after DEC-015.
- `preview_status` consistent for native PDF.
- Production startup rejects localhost/insecure origins and missing/weak secret; TLS verify-full succeeds.
- Staging smoke: health, public status, login/me, roll selection, non-destructive upload/view/download, admin health/activity, ZIP lifecycle, rollback tag.

---

## 7. Release-Blocking Acceptance Criteria

Production deployment **must remain blocked** until all of the following are evidenced:

1. **Test safety:** `REM-018` implemented; non-allowlisted DB target rejected; destructive suites opt-in; real trigger test; reset suites pass twice; exact command/environment recorded.
2. **Database/migrations:** Migrations 001–012 (plus approved cleanup/rate-limit migrations) apply cleanly on an isolated target; `01`–`04` pass; Migration 012 TUS boundary behavior proven; no upload breakage; grants/RLS/triggers verified after final state.
3. **50 MB and topic caps:** Presentation reservation/completion exact-limit tests pass; topic cap approved and tested; bounded-memory evidence recorded; no oversized object becomes a presentation.
4. **Abuse controls:** PostgreSQL-backed limits/caps implemented; 429 + `Retry-After`; DELETE included; public read/download limits or an explicit owner waiver; shared-NAT test passes.
5. **ZIP durability:** Durable worker with caps, lease/recovery, sanitization, ZIP64/cap handling; worst-case RSS and kill/restart tests pass; 24h cleanup works.
6. **Retention:** 72h purge, 24h ZIP expiry, upload-session expiry, and `reset_previews` deletion are scheduled and tested; `reset_previews` DELETE grant applied.
7. **Security/config:** Remote DB TLS validates the server; production startup fails closed for invalid origins/secrets; no secrets in logs/docs/bundles; CORS exact HTTPS origins verified.
8. **Reset:** Backup runbook/evidence implemented per DEC-021; reset E2E on staging passes; `DEC-018` recorded; UI cannot execute without authorization; no production reset during release.
9. **Contracts/frontend:** `DEC-015` resolved; API contracts match clients; frontend test runner exists; critical reset/upload/ZIP/role tests pass; both portals typecheck/build.
10. **Hardware:** Teachmint X field validation completed or explicit owner waiver recorded (`REL-001`/`DEC-017`).
11. **Staging validation:** `REM-017` 40-member peak/60-device burst passes with recorded RSS, latency, error rates, DB recovery, and owner disposition.
12. **Deployment:** Production env attestation, `render.yaml`/deployment config (if Render is used), rollback tag, smoke test, and owner go/no-go.

**Staging may proceed** only after `REM-018`, migration 012 verification, TLS/env fail-closed, and a written staging plan are in place. Staging must use disposable data and must not exercise production reset.

---

## 8. Risks Accepted by the Project Owner

| Accepted item | What the owner accepted | What the acceptance does **not** cover | Residual risk after controls |
|---|---|---|---|
| Passwordless roll-number access and deletion (Decision #1) | No password/PIN; a student can act by selecting/entering a roll number | Unlimited automated mass deletion; absence of rate limits/caps; no audit context | Anyone who knows a roll number can view/replace/delete that student’s presentation; mitigated by DELETE controls, 72h soft-delete, audit, and recovery. |
| Microsoft Office Online Viewer (Decision #2) | PPT/PPTX may be shown via `view.officeapps.live.com` | Unbounded signed-URL lifetime; undisclosed third-party processing; referrer/log leakage | Microsoft receives the file bytes and a 1h signed URL; document this and minimize TTL/logging where feasible. |
| Global CR permissions (Decision #3) | Every CR can manage every subject/student | Bypassing backend authorization; unlogged changes | A CR can affect any subject; rely on role auth, audit, and operational trust. |
| 50 MB presentation limit (DEC-020) | Keep 52,428,800 bytes; do not reduce | Bypassing the limit via topic uploads or TUS transfer-time exposure | Presentation path bounded; topic path still uncapped until REM-022. |
| Background ZIP processing (Decision #4 / Option B) | ZIP runs as a background job, not synchronously | Fire-and-forget in-process work counting as “background”; unlimited memory; lost jobs | A durable worker with caps/recovery is still required; owner acceptance of the mode is not acceptance of the current implementation. |
| No general upload worker queue without evidence | Avoid a broad upload worker queue | Using this to block a narrowly scoped completion-verification semaphore if staging proves a need | REM-016 scope must be clarified; bounded streaming already handles memory. |

**Important distinction:** Accepting the *product model* (passwordless, viewer, global CR) does **not** accept the *absence of compensating controls* (rate limits, caps, retention, privacy documentation, authorization). The plan should state this explicitly so future agents do not cite “owner accepted” to close security work.

---

## 9. Risks Still Needing Explicit Project Owner Decision

1. **`DEC-015` — Recoverable presentations.** Implement the missing backend routes or remove the unused client methods. Recommendation: decide before frontend test work, because contract fixtures depend on it.
2. **`DEC-016` — Lost idempotency key / session secret.** Choose: allow a new session to supersede/clean the old `awaiting_confirmation` session after a grace period; require CR/Admin cleanup; or return a documented dead-end. Recommendation: allow a controlled supersede with cleanup, so a lost response does not strand a student.
3. **Topic-allocation maximum size.** Choose a ceiling (20 MB vs 50 MB) and whether the same format/validation rules apply. Recommendation: align with the presentation ceiling unless there is a reason to be stricter.
4. **`DEC-018` — Enable System Reset execution in the Management UI.** The source is already wired. Either approve enabling after reset E2E/backup evidence, or require the UI to be re-gated until approval. Recommendation: record the decision explicitly and make the code/config follow it.
5. **`DEC-017` / `REL-001` — Teachmint X hardware.** Schedule the field test or issue an explicit waiver. Recommendation: do not claim classroom readiness without it.
6. **ZIP caps and retention.** Approve max files, max total bytes, max concurrent jobs, ZIP64 vs hard rejection, and whether 24h expiry is a promise or a best effort. Recommendation: cap below 4 GB and 65,535 entries for the MVP; document the limit.
7. **Public read/download rate limits.** Approve whether the closed-campus deployment needs them at launch or whether an explicit accepted risk is recorded. Recommendation: add a generous limiter; it is cheap relative to the exposure.
8. **Activity-log retention/archival.** Approve a retention period and archival destination; the append-only trigger currently prevents normal deletion. Recommendation: retain operational logs for a defined period, archive exports, and keep failed-login PII minimization in mind.
9. **Backup restore drill.** Approve who performs the manual backup verification, what evidence is required, and whether a restore drill is required before the first production reset. Recommendation: require a tabletop plus one non-production restore drill.
10. **REM-016 scope.** Decide whether a distributed completion-verification worker queue is required for the MVP or whether a bounded per-instance semaphore plus retryable backpressure is sufficient. Recommendation: defer the distributed design until staging telemetry shows contention.

---

## 10. Final Approval Recommendation

**Verdict: NOT APPROVED as a complete production remediation plan. Conditionally suitable for staged implementation after the corrections in Section 3.**

### Genuine P0 / P1 findings (do not downgrade)

**P0:**
- Destructive test harness can target a non-test database and mutate/wipe global reset state.

**P1 (release-blocking):**
- No server-side rate limiting or upload caps, including no DELETE control for passwordless mass deletion.
- ZIP export is in-memory, fire-and-forget, uncapped, non-recoverable, and not the durable background processing the owner approved.
- No cleanup/retention worker for 72h purge, 24h ZIP expiry, upload expiry, or `reset_previews`.
- Remote PostgreSQL TLS certificate verification disabled.
- Production environment does not fail closed on localhost origins/optional destructive secret.
- Migration 012 is unverified against live TUS and may break all presentation uploads.
- Topic-allocation uploads are uncapped.
- `DEC-015` recoverable-presentation client calls are unmounted.
- Reset UI execution is enabled while `DEC-018` is still undecided and docs/checklist say it is disabled.
- Backup evidence remains free-text until REM-006/007; reset enablement is not safe without it.

### Exaggerated or misapplied severity labels

- TLS, production env, and migration 012 are **P1 release-blocking hardening/verification**, not all P0 runtime defects.
- ZIP is **P1 release-blocking** under the rubric; P0 only if “launch-critical feature” is the definition.
- Admin dashboard stale copy is **P2**, not P1.
- Missing frontend tests are a **P1 test foundation**, not a runtime P1 defect.
- Activity-log growth is **P2**, separate from rate limiting.
- OOXML/OLE container validation is **P2**, not P1 security.
- Office Viewer privacy is **P2** and owner-accepted, not a blocker.

### Pre-production fixes required

1. Add and execute `REM-018` test-harness safety.
2. Add DELETE/public abuse controls and complete rate-limit/cap implementation.
3. Add the durable ZIP worker with caps, recovery, sanitization, and ZIP64/cap handling.
4. Add the cleanup/retention worker and the `reset_previews` DELETE grant.
5. Add the topic-allocation size cap.
6. Fix TLS verification and production env fail-closed validation.
7. Verify Migration 012/TUS on an isolated target and re-run 010–012 privilege checks.
8. Resolve `DEC-015` and align API contracts.
9. Record `DEC-018`; gate or authorize reset UI accordingly; implement backup evidence.
10. Add frontend test tooling and the critical reset/upload/ZIP/role tests.
11. Add staging validation evidence and deployment configuration.

### Safely deferrable items

- Aggregate dashboard endpoint/N+1 backend work.
- Shared UI primitive consolidation, dead navbar removal, favicon/metadata, error boundary, lint/CI polish after a minimal test runner exists.
- Full OOXML package validation beyond container checks, with documented unsupported-file UX.
- ZIP64 support if a hard sub-4 GB cap is approved.
- Activity-log archival automation if a retention policy is approved; interim manual export is acceptable.
- Broader accessibility polish beyond reset/delete/upload dialogs.

### Is the plan complete enough for owner approval?

**No.** The plan’s REM-001..017 list is a useful foundation but omits at least eight release-relevant workstreams: test-harness safety, DELETE abuse controls, durable ZIP, cleanup/retention, topic size, idempotency recovery, viewer privacy, and frontend test/authorization work. It also contains stale assumptions about the reset UI and an over-scoped REM-016.

The owner should **not** approve “production ready” or “plan complete.” The owner may approve **staged implementation of the corrected plan** (Section 3), with production release still gated by Section 7. This reviewer does not self-approve; the final decision remains with the Project Owner.
