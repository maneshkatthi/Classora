# Phase 1C - Independent QA and Security Audit

**Date:** 2026-12-07  
**Review type:** Independent, read-only source, schema, test, and deployment-assumption audit  
**Scope:** Classora backend (`backend/src`), backend tests (`backend/tests`), database migrations and verification scripts (`docs/database`), and the prior review documents in `project-management/reviews`. The previously completed frontend audit (`docs/audit/frontend-audit.md`) was treated as background evidence, not re-audited.  
**Deliverable:** This report only. No source, migration, test, configuration, deployment, database, or storage change was made. No destructive test was executed.

---

## 1. Executive summary

Classora is not ready for production. The implementation contains several genuine controls: Supabase JWT and database-backed session verification for management users, a private storage bucket, scoped upload sessions with a secret and completion lease, a 50 MiB application limit for presentations, bounded streaming verification of presentation bytes, append-only audit triggers, and a carefully staged reset preview/point-of-no-return/recovery design.

The release blockers are not cosmetic:

1. The test harness can perform global destructive resets against whatever database is configured. There is no guard that proves the target is disposable. A failed test run still mutates global pause/write-gate state before authentication is attempted.
2. Public upload, heartbeat, completion, login, view, download, and delete endpoints have no server-side rate limiting and no pending/concurrent session caps. Failed logins write permanent append-only audit rows, so the audit log itself becomes an unbounded growth vector.
3. Any caller can delete an active presentation by supplying a public `version_id` and a roll number. Both values are returned by the public presentation listing. This is consistent with the product's accepted passwordless-identity risk, but it is also a trivially automatable mass-deletion capability and requires an explicit owner decision that includes deletion, not only viewing/replacement.
4. ZIP export materializes every presentation and the final archive in process memory with no total-size, file-count, or concurrency cap. A single normal-sized class can exhaust the backend process.

There are also important unresolved release gates: remote database TLS verification is disabled, migration `012` is unapplied and unverified against live Storage/TUS metadata behaviour, no cleanup worker exists for expired uploads, soft-deleted files, expired ZIPs, or reset previews, and the recorded reset test run did not actually execute the destructive reset bodies because its fixture login failed.

### 1.1 Finding counts

| Severity | Count |
|---|---:|
| P0 - production/release blocker | 4 |
| P1 - high risk or release gate | 10 |
| P2 - medium risk or correctness gap | 7 |
| P3 - low risk, documentation, or consistency | 6 |
| **Total** | **27** |

### 1.2 The five actions required before any production test

1. Put a hard database-target guard in the test harness. Refuse to run if the target is not an explicitly allowlisted disposable project. Move destructive reset tests behind a second explicit opt-in and remove global `before()` mutations from ordinary test setup.
2. Add distributed abuse controls for login, public session creation, heartbeat, completion, view/download, and delete. Add per-student and global pending/concurrent upload caps.
3. Require a deletion-specific proof of control, or obtain a documented product-owner acceptance that explicitly includes mass deletion. At minimum, stop returning `version_id` in the public list unless a concrete client need justifies it, and rate-limit the delete route.
4. Replace the in-memory ZIP build with a streamed/durable worker path, and cap total bytes, file count, concurrency, and archive size.
5. Enable production database certificate verification and complete migrations `001`-`012` verification before any deployment.

---

## 2. Method and evidence limits

### 2.1 What was inspected

- All backend routes: `uploads`, `presentations`, `zipExports`, `public`, `students`, `subjects`, `topicAllocations`, `auth`, `adminUsers`, `adminSystem`, `adminActivityLogs`, `adminReset`, and `health`.
- Middleware and configuration: `auth`, `validate`, `errorHandler`, `cors`, `requestId`, `env`, `db`, `supabase`.
- Utilities: `errors`, `response`, `pgErrors`, `uploadVerification`, `zipBuilder`.
- Reset services: `resetInfrastructure.service.js`, `resetExecution.service.js`.
- Migrations `001` through `012`, including constraints, triggers, grants, RLS, reset guards, and Storage size enforcement.
- All nine backend test suites present under `backend/tests`.
- Database verification scripts `docs/database/tests/01` through `04`.
- Prior review documents: `QA-001_API_ARCHITECTURE_REVIEW.md`, `QA-002_SECURITY_RELEASE_REVIEW.md`, `REM-003_RATE_LIMIT_TECHNICAL_ASSESSMENT.md`, `CLASSORA_REMEDIATION_PLAN.md`, and `BACKEND_AUDIT.md`.

### 2.2 Safe tests executed

| Check | Result | Notes |
|---|---|---|
| `node --test tests/student_portal_routes.test.js` with dummy non-network environment | **PASS, 6/6** | This suite only exercises validation and routing. It does not touch the database or Storage. |
| `node --check` on every `backend/src/**/*.js` file | **PASS** | No syntax errors found. |
| Full backend suite (`node --test tests/*.test.js`) | **NOT RUN** | Requires an isolated test database and Storage project. Several suites perform global destructive operations. No confirmation was available that the configured target is disposable. |
| Database scripts `01`-`04` | **NOT RUN** | They expect `TEST_DATABASE_URL` loaded from a repository-root `.env`, but no root `.env` exists and there is no root `node_modules`. Running them would require setup changes outside this read-only task. |
| Load, memory, TUS-at-scale, or Storage integration tests | **NOT RUN** | No safe isolated environment was established. |

### 2.3 How historical test evidence was used

`BACKEND_AUDIT.md` records a 2026-12-07 run of `node --test --test-concurrency=1 tests/*.test.js` against `<redacted-database-host>`: 43 tests, 34 passed, 9 cancelled, 0 failed at test level. The two reset suites were cancelled in `before()` with `403 ACCOUNT_DISABLED`.

That result does not prove the reset execution tests are safe or correct:

- The `before()` hook in `admin_reset_execution.test.js` mutates global state before it attempts login. The global abort/fail/gate changes therefore ran even though the suite was later cancelled.
- The destructive reset bodies (`clear_submissions`, `delete_subjects`, `full_wipe`) did not run in that specific recorded run. Their correctness remains unverified.
- The run was against a test project only because the operator chose that environment. Nothing in the code enforces that choice.

---

## 3. Findings

### P0 - Production/release blockers

#### P0-01 - Test harness can execute global destructive resets against any configured database

**Status:** Confirmed defect in the test harness and release process.  
**Areas:** Regression-test quality, reset safety, deployment safety.

**Evidence:**

- `backend/package.json` defines `test` as `node --test tests/*.test.js`. Node's test runner executes test files in parallel by default; there is no forced serial mode, database guard, or environment assertion.
- `backend/src/config/env.js:23-25` prefers `DATABASE_URL` over `TEST_DATABASE_URL` in every environment. A local or CI `.env` containing a production `DATABASE_URL` will be used by the tests even when `TEST_DATABASE_URL` is also present.
- `backend/tests/admin_reset_execution.test.js:153-187` performs these mutations in `before()`, before login:
  - aborts every `running` or `interrupted` pre-PNR `wipe_operations` row;
  - sets every active upload session (`started`, `uploading`, `completing`, `awaiting_confirmation`) to `failed`;
  - runs `runStorageCleanupAndVerify` against any leftover post-PNR operation;
  - opens `system_write_gate` unconditionally.
- `backend/tests/admin_reset_execution.test.js:251-333` executes `clear_submissions`; `:335-396` executes `delete_subjects` followed by `full_wipe`; `:398-487` injects rollback and storage-failure scenarios.
- `backend/tests/admin_system.test.js:76-97` and `backend/tests/admin_reset_execution.test.js:227-247` also mutate and reset global settings.
- `backend/tests/admin_reset_execution.test.js:146-147, 189-203` reuse a fixed identity (`suite-reset-adm1@classora.test`, display name `Suite Reset Admin 1`) and do not reset `is_active` when reusing it. Separate runs and parallel CI jobs can collide.

**Impact:**

- A routine `npm test` against a production-pointing `.env` can delete all submissions, completions, topic allocations, ZIPs, subjects, and associated Storage objects.
- Even when the suite fails to log in, the `before()` hook can abort a real reset operation, fail live upload sessions, and reopen the write gate.
- Parallel execution lets one test file wipe or mutate state another file is using, producing false failures and nondeterministic results.
- The safety of the reset implementation is not actually demonstrated by the recorded run because the destructive bodies were cancelled.

**Recommended correction:**

- Add a startup guard that refuses to run tests unless the target database is explicitly allowlisted as disposable (for example, an exact project reference or database name allowlist, plus `NODE_ENV=test`).
- Change `env.js` so tests read only `TEST_DATABASE_URL`, never `DATABASE_URL`.
- Gate destructive suites behind an additional explicit environment flag.
- Remove global abort/fail/gate mutations from ordinary `before()` setup. Use per-test fixtures and savepoints/transactions where possible.
- Use randomized user identities and reset all claimed identity fields on reuse.
- Run tests serially in CI and reject parallel execution for stateful suites.

**Verification:**

- Add a negative test that points `DATABASE_URL` at a non-allowlisted value and confirms the runner refuses to start.
- Run the destructive suite against a disposable project with a unique prefix and verify no row outside the prefix is touched.
- Confirm a simulated real running wipe is not aborted by test setup.

---

#### P0-02 - No server-side rate limiting or abuse caps on public endpoints; append-only audit logs amplify the impact

**Status:** Confirmed gap.  
**Areas:** Authentication, abuse prevention, availability, audit logs.

**Evidence:**

- `backend/src/app.js:20-41` installs Helmet, CORS, JSON parsing, and routes only. There is no rate-limit middleware, and `backend/package.json` contains no rate-limit dependency.
- `backend/src/routes/uploads.routes.js:97-104` creates upload sessions without authentication. Any caller can reserve a two-hour session for any active roll number and any subject.
- `backend/src/routes/uploads.routes.js:286-327` accepts heartbeats without per-session/per-IP throttling beyond the secret check; there is no advertised 15-second server-side throttle.
- `backend/src/routes/auth.routes.js:30-47` logs every failed login. `:73-86` logs every success. Failed login rows are append-only and cannot be removed through the application.
- `docs/database/migrations/005_activity_logs.sql:366-386` installs a trigger that raises on every UPDATE or DELETE.
- `docs/database/migrations/009_least_privilege_service_role.sql:21-29` revokes UPDATE/DELETE/TRUNCATE from `service_role`, but no retention or archival process exists.
- No per-roll pending-session, global open-session, per-IP, per-account, or storage-capacity limit was found.

**Impact:**

- Credential stuffing and password guessing against management accounts.
- Unbounded creation of `upload_sessions` and `storage_objects` rows, plus Storage authorization tokens, from a public endpoint.
- Repeated public heartbeat/completion calls consume database and Storage work.
- Failed-login flooding permanently grows `activity_logs`. Because the log is append-only, an attacker can create a durable database-growth problem without any privileged access.
- The absence of caps is especially dangerous during seminar day, when legitimate traffic is already bursty.

**Recommended correction:**

- Add a distributed rate limiter backed by PostgreSQL or an external store. Key login by account and IP; key student session creation by normalized roll number, session, and IP as a secondary control; key heartbeat/completion by upload session after secret validation.
- Add per-roll pending-session and global concurrent/queued upload caps. Enforce them atomically in the same database transaction as reservation.
- Add login backoff/lockout and alerting for repeated failures.
- Add audit-log retention/archival with explicit policy. Do not silently delete; export and archive on a schedule.
- Add `429` responses and `Retry-After` headers.

**Verification:**

- Load-test login, session creation, heartbeat, and completion.
- Assert `429` on the configured thresholds.
- Measure `activity_logs` growth under sustained invalid logins.
- Verify a single roll cannot open more than the approved number of pending sessions.

---

#### P0-03 - Unauthenticated presentation deletion plus public version-ID/roll enumeration

**Status:** Confirmed behaviour. This is consistent with the accepted passwordless-identity product risk, but it is still a destructive mass-deletion capability that must be explicitly accepted or controlled.  
**Areas:** Role boundaries, cross-student access, destructive actions, audit integrity.

**Evidence:**

- `backend/src/routes/presentations.routes.js:316-322` mounts `DELETE /api/v1/presentations/:versionId` with no authentication middleware.
- `:322-359` identifies the student only from the request body's `roll_number`; it never verifies a caller identity. It merely checks that the roll number maps to the version's student.
- `:375-385` soft-deletes the version and sets a 72-hour `purge_after`.
- `backend/src/routes/public.routes.js:163-221` returns every active version's `version_id`, `roll_number`, filename, format, size, and timestamps to any caller.
- `docs/PROJECT_REQUIREMENTS.md:73` accepts that anyone who knows another student's roll number may access or modify that student's submissions. The same document does not separately discuss mass deletion or automated enumeration.

**Impact:**

- An unauthenticated caller can fetch the public listing for a subject, collect every `version_id` and roll number, and delete every active presentation.
- The audit entry is written as `PUBLIC_PORTAL` with `via roll <roll>`, which is an unverified claim, not an authenticated actor.
- Deletion is allowed during global pause and subject lock by design, so normal safety switches do not stop it.
- If the owner's accepted risk did not include irreversible/mass deletion, this is a P0 security defect rather than an accepted residual risk.

**Recommended correction:**

- Introduce a deletion-specific proof of control: a student-held secret, a short-lived signed deletion token issued at selection/upload, or CR/Admin authentication for deletion.
- If passwordless deletion is retained, obtain a written owner decision that explicitly covers unauthorised and mass deletion, and add compensating controls: rate limiting, per-roll deletion quotas, confirmation, alerting, and a recovery/restore path.
- Consider removing `version_id` from the public list or replacing it with an opaque, per-caller token if the client does not need it.
- Make audit wording distinguish "claimed roll number" from "verified actor".

**Verification:**

- Add an authorization test proving an arbitrary caller cannot delete another roll's presentation.
- Add an enumeration-and-mass-delete test against an isolated dataset.
- Verify deletion is blocked or challenged when the caller has no proof.

---

#### P0-04 - ZIP export builds the entire archive in process memory with no total-size, file-count, or concurrency cap

**Status:** Confirmed defect.  
**Areas:** ZIP export, streaming, memory, availability.

**Evidence:**

- `backend/src/routes/zipExports.routes.js:36-54` selects all active presentations for a subject, with no limit.
- `:105-129` downloads each object and converts it with `Buffer.from(await data.arrayBuffer())`; every file is retained in the `entries` array.
- `:159` calls `buildZipBuffer(entries)`.
- `backend/src/utils/zipBuilder.js:23-85` builds local header/data parts and the central directory in arrays and returns `Buffer.concat([...localParts, ...centralParts, eocd])`. This duplicates the aggregate file bytes at least once; peak memory is roughly twice the uncompressed total plus per-entry overhead.
- There is no total-byte cap, no file-count cap, no per-request concurrency limit, and no check against the 32-bit ZIP limits. `buildZipBuffer` is not ZIP64-aware.
- `backend/src/routes/zipExports.routes.js:264-266` launches processing with `setImmediate` after returning `202`; it is not a durable worker. Multiple CR/Admin requests can overlap.

**Impact:**

- A subject with 60 students at the maximum 50 MiB each produces about 3 GiB of input and a peak well above that after concatenation. This can OOM the Node process and take down the whole service.
- A single authenticated CR can trigger the condition accidentally or deliberately. Repeated requests compound it.
- ZIPs above 4 GiB are structurally invalid because the builder does not implement ZIP64, even if memory were available.
- A process restart leaves `queued`/`running` exports stuck with no retry path.

**Recommended correction:**

- Stream the archive to a temporary file or directly to Storage instead of building a full Buffer.
- Enforce an owner-approved total-byte cap, maximum file count, maximum archive size, and per-subject/per-user concurrency limit before starting.
- Reject or split archives above the ZIP32 limit, or implement ZIP64 deliberately.
- Move processing to a durable worker/queue with retry, idempotency, and startup recovery.
- Measure process RSS in staging with a realistic worst-case class.

**Verification:**

- Generate a test subject with the maximum permitted number of maximum-size files and record peak RSS.
- Confirm the cap rejects the request before downloading all objects.
- Kill the process mid-export and verify the job is recovered or marked failed deterministically.

---

### P1 - High risk and release gates

#### P1-05 - Remote PostgreSQL TLS disables certificate verification

**Status:** Confirmed defect.  
**Areas:** Database security, deployment.

**Evidence:** `backend/src/config/db.js:4-12` sets `ssl: isRemote ? { rejectUnauthorized: false } : false` for every non-localhost connection.

**Impact:** An attacker able to intercept the database connection can present a forged certificate and read or modify credentials and data. This is a material risk for a remote Supabase deployment.

**Recommended correction:** Use `rejectUnauthorized: true` with the provider CA or the standard trust chain. Make the setting explicit per environment and fail closed in production.

**Verification:** Connect to the production pooler with verification enabled; record the certificate chain and a successful health check. Test a deliberately invalid CA and confirm failure.

---

#### P1-06 - No background cleanup or reconciliation worker exists

**Status:** Confirmed gap.  
**Areas:** Lifecycle, storage, retention, reset previews, ZIP expiry.

**Evidence:**

- `backend/src/server.js` only starts the HTTP server and handles shutdown. `backend/package.json` has only `start`, `dev`, and `test` scripts. No worker, cron, scheduler, or queue consumer exists in the repository.
- `docs/database/migrations/006_management_and_upload_workflows.sql:1410-1494` defines `mark_upload_expired` and explicitly says "A worker may call this function". No backend caller exists.
- `docs/database/migrations/004_zip_exports.sql:28-29, 190-199` defines a 24-hour ZIP expiry and an `expired` status, but no code transitions ready ZIPs to expired or deletes their objects. `GET /management/zip-exports/:zipId/download` only refuses expired downloads (`backend/src/routes/zipExports.routes.js:396-401`).
- `docs/database/migrations/002_storage_and_presentations.sql` defines `purge_after` and `delete_pending`/`deleting` storage states. Application code sets these timestamps but no worker performs the eventual deletion.
- `docs/database/migrations/010_reset_operations_support.sql:541-552` grants `SELECT, INSERT, UPDATE` on `reset_previews` but no `DELETE`; no cleanup code deletes expired previews.
- Reset execution has a recovery path, but normal upload/ZIP/preview lifecycle does not.

**Impact:**

- Abandoned upload sessions and reserved Storage objects accumulate indefinitely.
- Replaced and deleted presentations remain in Storage forever; the advertised 72-hour purge is not performed.
- Expired ZIP archives and their Storage objects remain.
- Reset previews grow without bound and contain scope snapshots and operation metadata.
- Storage cost, retention-policy violations, and a larger data-exposure surface over time.

**Recommended correction:** Add a scheduled reconciliation job that:
1. expires stale upload sessions via `mark_upload_expired`;
2. processes the `delete_pending` ledger with bounded batches and retries;
3. purges soft-deleted versions after `purge_after`;
4. marks and deletes expired ZIP archives;
5. purges or archives expired reset previews;
6. reports lag and failures.

Make each step idempotent and safe to run concurrently.

**Verification:** Use time-travel/short-interval tests on an isolated database. Confirm expired sessions become `expired`, objects move through the deletion ledger, soft-deleted versions are purged, and no live object is deleted.

---

#### P1-07 - Migration 012 is unapplied and unverified; Storage-level 50 MiB enforcement is not proven

**Status:** Potential defect / pending verification.  
**Areas:** Upload limits, Storage, migrations, release gate.

**Evidence:**

- `docs/database/migrations/012_presentation_size_guard.sql:15-64` adds a `BEFORE INSERT OR UPDATE` trigger on `storage.objects`. It requires a matching `storage_objects` reservation and reads `NEW.metadata ->> 'size'`.
- The release checklist records `010`-`012` verification as pending (`project-management/RELEASE_CHECKLIST.md:31, 55-60`).
- `BACKEND_AUDIT.md` also records migration `012` as drafted only and not applied or tested against live TUS metadata.
- Presentation size is enforced in the application at reservation (`backend/src/utils/uploadVerification.js:8-15`) and at completion (`backend/src/routes/uploads.routes.js:405-421`), but a direct signed TUS upload can store an oversized object if `012` is absent.

**Impact:**

- Without `012`, an attacker can use a valid signed TUS token to store more than 50 MiB. Completion will reject it, but the object can remain in Storage, consuming quota and leaving an orphan.
- If `012` is applied and Supabase inserts `storage.objects` before `metadata ->> 'size'` is populated, the trigger can reject or break every TUS upload.
- The release gate is not satisfied until the exact-limit and over-limit behaviours are demonstrated on the target.

**Recommended correction:** Apply `012` on an isolated Supabase project and test TUS creation, finalization, exact 50 MiB, and 50 MiB + 1 byte. Confirm whether `metadata ->> 'size'` is present at insert/update time. If not, redesign the guard around an event that always has the final size.

**Verification:** Record the trigger definition, TUS request/response, `storage.objects` metadata, and the resulting `storage_objects` state for both boundary cases.

---

#### P1-08 - Idempotent upload-session replay loses the secret and TUS token

**Status:** Confirmed behaviour.  
**Areas:** Upload reliability, idempotency, recovery.

**Evidence:**

- `backend/src/routes/uploads.routes.js:124-141` returns an existing session for the same idempotency key and fingerprint.
- `:228-239` returns only `upload_session_id`, `status`, `session_expires_at`, and `reused: true`. It does not return the session secret or a reissued TUS token.
- The same pattern exists for topic allocation uploads at `backend/src/routes/topicAllocations.routes.js:184-200, 254-266`.
- The session secret is stored as a bcrypt hash; the original secret cannot be recovered.

**Impact:** If the initial `201` response is lost (network failure, timeout, browser crash), the client cannot resume or cancel the session. Retrying with the same idempotency key produces an unusable response. A new key reserves another object and leaves the first reservation orphaned.

**Recommended correction:** Define and implement a recovery contract. Options:
- persist an encrypted, recoverable session capability bound to the idempotency key and a caller proof; or
- reissue a new scoped TUS token after proving ownership of the idempotency key and fingerprint, and rotate the session secret; or
- explicitly document "lost response means abandon and create a new session" and provide an authenticated cleanup path.

**Verification:** Simulate a lost `201` response, retry with the same key, and complete the upload successfully, or verify that the documented abandonment/cleanup path removes the first reservation.

---

#### P1-09 - Topic-allocation uploads have no size ceiling

**Status:** Confirmed.  
**Areas:** Upload limits, memory, resource exhaustion.

**Evidence:**

- `backend/src/routes/topicAllocations.routes.js:29-34` accepts any positive integer `expected_size_bytes`; it does not call `assertPresentationSize` or any equivalent.
- `:181-252` reserves the object and session with that value.
- `backend/src/routes/uploads.routes.js:416-421` calls `verifyStorageResponse` with `maxSizeBytes: undefined` for non-presentation purposes, which leaves it at `Number.MAX_SAFE_INTEGER`.
- Only CR/Admin can create topic uploads, but the endpoint has no cap.

**Impact:** A compromised or careless CR/Admin can store very large files, exhaust Storage quota, and make completion verification run for an arbitrarily long time (subject to the 120-second fetch timeout). This is a weaker threat than the public presentation path but still a resource-control gap.

**Recommended correction:** Apply an owner-approved topic-allocation limit at reservation, at Storage finalization, and at completion. Add it to migration `012` or a separate guard. Use the same bounded streaming verifier.

**Verification:** Test exact limit, limit + 1, and a direct TUS upload without a limit.

---

#### P1-10 - Container-level magic bytes accept arbitrary ZIP/OLE content and miss encrypted OOXML

**Status:** Confirmed limitation.  
**Areas:** Upload verification, content security.

**Evidence:**

- `backend/src/utils/uploadVerification.js:112-117`: any file starting with `PK\x03\x04` is classified as `PPTX`; any OLE/CFB header is classified as `PPT`; any `%PDF-` is `PDF`.
- `:119-129` does the same for topic allocations, using only the original filename extension to choose `XLS`/`DOC` or `XLSX`/`DOCX`.
- `:131-137` only checks encrypted markers for `PDF` and `PPTX`. Encrypted OOXML is an OLE/CFB container, so it is classified as legacy `PPT` and bypasses the `EncryptedPackage` check entirely.

**Impact:**

- Arbitrary ZIP or OLE files can be stored and served as `.pptx`/`.docx`/`.ppt`/`.doc`/`.xls` under the 50 MiB limit.
- Password-protected PPTX files are accepted as `PPT` instead of being rejected as encrypted.
- A malicious document can be hosted on the service and sent to the Office Online Viewer or downloaded by users.
- The check is a signature sniff, not document validation; it does not inspect OOXML content types, macros, embedded objects, or archive structure.

**Recommended correction:**

- For OOXML, inspect `[Content_Types].xml` and the relationship graph; ensure the required presentation/document/spreadsheet parts exist.
- Reject encrypted OLE containers consistently, including encrypted OOXML.
- Reject macros and embedded executable objects unless explicitly supported.
- Consider malware scanning or a sandboxed converter for files that will be rendered.
- Keep the size and streaming checks; do not replace them with full buffering.

**Verification:** Build a corpus of valid PDF/PPT/PPTX/DOC/DOCX/XLS/XLSX, encrypted variants, arbitrary ZIPs, arbitrary OLE files, ZIP bombs, and polyglots. Assert the expected accept/reject result and record `detected_format`.

---

#### P1-11 - Office Online Viewer sends a one-hour signed bearer URL of student files to Microsoft

**Status:** Confirmed behaviour; privacy decision required.  
**Areas:** Viewer, signed URLs, third-party exposure.

**Evidence:**

- `backend/src/routes/presentations.routes.js:180-203` creates a signed URL with a 3600-second lifetime for PPT/PPTX and embeds it in `https://view.officeapps.live.com/op/embed.aspx?src=...`.
- `:121-123` and `:154-156` use 600-second URLs for PDF/native preview; `:251-253` uses 300 seconds for download.
- The bucket is private, so the signed URL is a bearer capability. Anyone who obtains it can fetch the file until it expires.

**Impact:**

- Student presentation content is disclosed to a third-party service and may be retained or logged according to that service's policy.
- The URL can leak through browser history, referrer headers, screenshots, or proxy logs and remains valid for an hour.
- This may conflict with the institution's data-handling expectations even though the product currently prioritizes viewing convenience.

**Recommended correction:** Make external viewing an explicit owner/privacy decision. Prefer server-side conversion to PDF or a self-hosted viewer. If the external viewer is retained, shorten the URL lifetime, avoid embedding it in logs, and document the third-party data flow.

**Verification:** Privacy review and a browser test confirming the URL expiry and referrer behaviour.

---

#### P1-12 - Production environment validation permits localhost origins and an optional/weak reset secret

**Status:** Confirmed defect.  
**Areas:** Deployment configuration, CORS, destructive-operation safety.

**Evidence:**

- `backend/src/config/env.js:35-55` defaults `STUDENT_PORTAL_ORIGIN` and `MANAGEMENT_PORTAL_ORIGIN` to `http://localhost:5173` and `http://localhost:5174` regardless of `NODE_ENV`.
- `DESTRUCTIVE_WIPE_SECRET` is `.optional()` and has no minimum length or entropy requirement.
- `backend/src/middleware/cors.js:8-21` allows configured origins and, outside production, a LAN development allowlist.

**Impact:**

- A production deployment can start with localhost-only CORS, making the portals unusable, or with an unintended origin if the operator copies a development configuration.
- A missing or weak destructive secret either disables reset or weakens the final confirmation factor.
- Misconfiguration is not detected at startup; it surfaces only when a user or operator hits the affected path.

**Recommended correction:** Add `superRefine`/environment-specific validation:
- in production, require HTTPS, non-localhost origins, and exact hostnames;
- require a strong `DESTRUCTIVE_WIPE_SECRET` (minimum length/entropy) and fail startup if absent;
- reject development LAN origins in production.

**Verification:** Start the app with production-like invalid values and confirm it refuses to boot; start with valid values and confirm CORS/health.

---

#### P1-13 - Reset backup reference is attestation only, not backup verification

**Status:** Confirmed gap.  
**Areas:** Reset safety, operational recovery.

**Evidence:**

- `backend/src/routes/adminReset.routes.js:43-47` accepts any trimmed string of 6-120 characters as `backup_reference`.
- `backend/src/services/resetExecution.service.js:495-505` records `backup_confirmed_at` without checking a backup provider, timestamp, contents, or restore readiness.
- The destructive secret, current Admin password, preview fingerprint, operation phrase, and write gate are separately checked, so this is not the only safeguard; it is the backup safeguard that is missing.

**Impact:** An operator can satisfy the API with an arbitrary string and proceed without a usable backup. A mistaken reset may be unrecoverable.

**Recommended correction:** Either integrate a verifiable backup/restore readiness check, or relabel the field as manual attestation and require a documented runbook step with an external evidence identifier. Do not represent the current field as backup verification.

**Verification:** Add an operator runbook and, if integrated, a test that rejects an unverifiable reference.

---

#### P1-14 - Migration/default-privilege and `010`-`012` audit state is incomplete

**Status:** Confirmed release gate.  
**Areas:** Database security, migrations, least privilege.

**Evidence:**

- `docs/database/DB_TEST_REPORT.md:48` records a failing default-privilege assertion: Supabase's built-in `ALTER DEFAULT PRIVILEGES` grants broad privileges and `EXECUTE` on newly created objects to `anon`, `authenticated`, and `service_role`.
- Migrations `008` and `009` revoke privileges on existing objects and re-grant DML, but they do not install lasting default-privilege rules. Every future object must be locked down explicitly.
- `010` and `012` are not covered by the recorded `001`-`009` audit. `010` creates `reset_previews` and adds guard logic; `012` creates a `SECURITY DEFINER` trigger function on `storage.objects`.
- `project-management/RELEASE_CHECKLIST.md:31, 55-56` records `010`-`012` verification as pending.

**Impact:** A future migration can silently reintroduce browser-role grants or function execution. The release schema may not match the audited schema. This is a least-privilege regression risk, not merely a documentation gap.

**Recommended correction:** Re-run `docs/database/tests/01`-`04` on the exact release schema after `010`-`012`. Add a CI gate that creates a dummy table/function and asserts no unexpected default grants. Document the post-migration lockdown procedure for every new object.

**Verification:** Record the trigger count, RLS state, table/sequence/function grants, Storage bucket privacy, and default-privilege assertions for the release project.

---

### P2 - Medium risk and correctness gaps

#### P2-15 - Audit records attribute actions to unverified roll numbers, and test data pollutes append-only logs

**Status:** Confirmed.  
**Areas:** Audit integrity, test hygiene.

**Evidence:**

- `backend/src/routes/uploads.routes.js:607-639` writes `actor_type = PUBLIC_PORTAL` and `actor_display_snapshot = 'via roll <roll>'`.
- `backend/src/routes/presentations.routes.js:387-404` writes the same pattern for deletion.
- The roll number is supplied by the caller and is not authenticated (P0-03).
- `backend/tests/admin_activity_logs.test.js:52-90` inserts three permanent audit rows. `:101-113` deletes the test users but cannot delete the logs because of the append-only trigger.

**Impact:** Audit consumers may overestimate identity assurance. Test rows accumulate permanently in the test database, and in any non-isolated environment they become indistinguishable from real activity.

**Recommended correction:** Rename the field or add an `identity_assurance` marker (`claimed_roll` vs `authenticated_user`). Make the UI/export explicit. Run audit-log tests only in disposable projects, and use a separate schema/database where possible.

**Verification:** Inspect an upload/delete log entry and confirm the assurance label. Confirm test cleanup cannot leave rows in a production-like database.

---

#### P2-16 - ZIP entry names and download filenames use unsanitized roll numbers

**Status:** Confirmed defect.  
**Areas:** ZIP isolation, path traversal, filename safety.

**Evidence:**

- `backend/src/routes/zipExports.routes.js:127` builds the entry name as `${row.roll_number} - ${safeFilenamePart(subjectName)}.${ext}`.
- `safeFilenamePart` sanitizes the subject only; the roll number is inserted verbatim.
- `backend/src/routes/presentations.routes.js:25-29` builds download filenames with the same unsanitized roll number.
- `docs/database/migrations/006_management_and_upload_workflows.sql:338-344` validates only non-empty and length <= 32. It does not reject `/`, `\`, `..`, control characters, or quotes.
- `backend/src/utils/zipBuilder.js:30-48` writes the name bytes directly into the ZIP.

**Impact:** A CR/Admin can create a student with a roll number such as `../../target`, then generate a ZIP whose entries escape the extraction directory when opened by a permissive unzip tool. Quotes or control characters in download filenames may also affect Content-Disposition handling depending on the Storage provider.

**Recommended correction:** Restrict roll numbers to a safe character set (for example `[A-Z0-9._-]`, no path separators, no leading/trailing dots). Sanitize the final ZIP entry name as defense in depth, reject `..` segments, and de-duplicate names. Sanitize download filenames independently.

**Verification:** Create roll numbers containing `../`, `..\\`, quotes, newlines, and Unicode; assert the API rejects them or the ZIP contains only safe names.

---

#### P2-17 - Replacement and deletion never schedule or perform the 72-hour storage purge

**Status:** Confirmed gap.  
**Areas:** Storage lifecycle, retention.

**Evidence:**

- `backend/src/routes/uploads.routes.js:559-573` marks the previous version `replaced` and sets `purge_after = now() + 72 hours`.
- `:598-605` links the new version but does not mark the previous storage object for deletion.
- `backend/src/routes/presentations.routes.js:375-385` marks a deleted version with `purge_after` but does not mark its storage object `delete_pending`.
- No worker processes `purge_after` (P1-06).

**Impact:** Old presentation files remain in Storage indefinitely. The database says they should be purged after 72 hours, but the promise is not implemented. This increases storage cost and retains data longer than users may expect.

**Recommended correction:** On replacement/deletion, schedule the storage object for deletion after the recovery window, using the existing `storage_objects` state machine. Add a worker that processes due `purge_after` values and verifies object removal.

**Verification:** Replace and delete a presentation in an isolated environment; after the configured grace period, confirm the version and object are purged and the active version remains intact.

---

#### P2-18 - Idempotency is not atomic under concurrent duplicate requests

**Status:** Confirmed race.  
**Areas:** Upload session creation, retry behaviour.

**Evidence:**

- `backend/src/routes/uploads.routes.js:124-141` checks for an existing idempotency key before inserting.
- `:194-216` inserts the new session. The unique constraint is the only protection against two concurrent requests.
- If two requests race, one insert succeeds and the other raises a unique violation. `backend/src/utils/pgErrors.js:75-82` maps that to `409 DUPLICATE_CONFLICT`, not to an idempotent replay.
- The same pattern exists for topic allocation uploads.

**Impact:** A client retrying at the wrong moment can receive a `409` instead of the original session. If it retries again after the winner commits, it may receive the `reused: true` response without a secret/token (P1-08). The result is a confusing, potentially unrecoverable upload.

**Recommended correction:** Catch the unique violation, re-read the existing row, and return the idempotent response. Or serialize reservation with an advisory lock keyed by the idempotency key. Combine with the recovery contract in P1-08.

**Verification:** Fire two simultaneous requests with the same key and fingerprint; assert both receive the same session identity and an actionable response.

---

#### P2-19 - Reset previews are never deleted, and the grant model omits DELETE

**Status:** Confirmed gap.  
**Areas:** Reset infrastructure, retention, least privilege.

**Evidence:**

- `docs/database/migrations/010_reset_operations_support.sql:541-552` grants only `SELECT, INSERT, UPDATE` on `reset_previews` to `service_role`.
- `backend/src/routes/adminReset.routes.js:136` inserts previews.
- `backend/src/services/resetExecution.service.js:449, 516` selects and consumes them.
- No code deletes expired or consumed previews. There is no worker or purge endpoint.

**Impact:** `reset_previews` grows without bound. It contains operation scope snapshots, counts, blockers, and identifiers, so the retained data can be sensitive. The missing DELETE grant also means a future cleanup implementation cannot use the current `service_role` privileges without a migration.

**Recommended correction:** Add a DELETE grant and a scheduled purge for expired/consumed previews, or archive them to a separate audit table with a retention policy. Keep the preview expiry check in the execution path.

**Verification:** Generate previews, let them expire, run the cleanup, and confirm only expired/consumed rows are removed.

---

#### P2-20 - Test coverage is validation-heavy and several tests create false confidence

**Status:** Confirmed test-quality gap.  
**Areas:** Regression tests, authorization, triggers, reset.

**Evidence:**

- `backend/tests/student_portal_routes.test.js:10-79` tests only validation/routing: invalid UUID, missing idempotency key, oversize size, malformed size, missing secret, missing roll number. It does not test authorization, ownership, actual upload, actual delete, or public exposure.
- `backend/tests/admin_reset_infra.test.js:266-276` claims to verify that the ZIP item guard blocks a GUC bypass, but it only reads `pg_get_functiondef` and asserts that two strings appear in the source. It never attempts a real `DELETE` on a `zip_export_items` row.
- `backend/tests/admin_activity_logs.test.js` permanently inserts audit rows (P2-15).
- `BACKEND_AUDIT.md` records the reset execution/infrastructure suites as cancelled, so reset correctness is not currently demonstrated.
- No tests cover: ZIP content/caps/expiry/authorization, the 50 MiB Storage trigger, worker cleanup, idempotent lost-response recovery, concurrent duplicate keys, public version-ID enumeration, Office viewer URL expiry, or frontend authorization/UX.

**Impact:** The suite can pass while the highest-risk behaviours are broken or unsafe. The GUC test is actively misleading because it does not exercise the trigger.

**Recommended correction:** Replace source-text assertions with behavioural tests. Add the missing scenarios in P0/P1. Keep destructive tests behind an isolated-project guard.

**Verification:** Coverage report plus a manual test matrix for the 15 audit areas.

---

#### P2-21 - ZIP export processing is fire-and-forget with no durable recovery

**Status:** Confirmed reliability gap.  
**Areas:** ZIP lifecycle, restart recovery.

**Evidence:**

- `backend/src/routes/zipExports.routes.js:264-266` calls `setImmediate(() => processZipExport(...))` after responding `202`.
- `:33-226` has no queue consumer, lease, heartbeat, or startup scanner. A crash leaves `queued` or `running` rows.
- The only failure handling is in-process `try/catch`; it cannot run after a process death.

**Impact:** Users can see a ZIP job stuck forever. Storage objects may be partially created. Repeated requests create more stuck jobs.

**Recommended correction:** Use a durable job table with lease/claim semantics and a worker that scans for stale `queued`/`running` rows. Make each step idempotent. Add a manual retry endpoint if needed.

**Verification:** Kill the process mid-export and restart; confirm the job is retried or marked failed with a clear reason.

---

### P3 - Low risk, consistency, and documentation

#### P3-22 - Global-pause check is not atomic with session creation

**Status:** Confirmed race, narrow window.  
**Areas:** Global pause, transactions.

**Evidence:** `backend/src/routes/uploads.routes.js:143-154` reads `system_settings.global_pause` without a lock, then reserves and inserts the session. `backend/src/routes/adminSystem.routes.js:94-99` locks the settings row when changing it, but the upload path's plain `SELECT` does not conflict with that lock.

**Impact:** An upload that begins just before an Admin enables pause can commit after the pause is recorded. The window is small, but the pause is not a strict barrier.

**Recommended correction:** Enforce the pause check inside a database function that reads the settings row with a shared lock, or use a single conditional insert that rechecks the setting atomically.

**Verification:** Add a controlled concurrency test that toggles pause while creating a session and asserts no session is created after the pause commits.

---

#### P3-23 - ZIP builder relies on a recent Node runtime and lacks ZIP64 handling

**Status:** Confirmed runtime assumption.  
**Areas:** Deployment, ZIP format.

**Evidence:** `backend/src/utils/zipBuilder.js:32` uses `zlib.crc32`, which requires a recent Node release (roughly Node 20.15+ or 22.2+). `backend/package.json` has no `engines` field. The builder uses 32-bit sizes and a classic end-of-central-directory record, so it cannot represent archives above the ZIP32 limits.

**Impact:** ZIP export fails on an older Node runtime. A sufficiently large archive is invalid even if memory permits.

**Recommended correction:** Pin `engines.node` and CI to a supported version. Add an explicit archive-size guard and either reject above the ZIP32 limit or implement ZIP64.

**Verification:** Run the server on the minimum supported Node version and export a boundary-size archive.

---

#### P3-24 - Storage verification fetch has a fixed 120-second timeout for every object

**Status:** Confirmed.  
**Areas:** Upload completion reliability.

**Evidence:** `backend/src/routes/uploads.routes.js:63-67` aborts the Storage download after 120 seconds.

**Impact:** A valid 50 MiB upload over a slow link can time out during completion, producing a storage error and leaving an orphan object/session. The timeout is not configurable per environment.

**Recommended correction:** Make the timeout configurable, account for expected object size and network conditions, and provide a retry/reconciliation path. Do not leave the object in an ambiguous state.

**Verification:** Throttle the Storage fetch in a test and confirm the error path is recoverable.

---

#### P3-25 - Viewer ordering and `preview_status` semantics are inconsistent

**Status:** Confirmed consistency defect.  
**Areas:** API contract, viewer.

**Evidence:**

- `backend/src/routes/presentations.routes.js:87-93` documents a priority order that does not mention `OFFICE_VIEWER`.
- `:179-203` returns `OFFICE_VIEWER` before the download fallback for PPT/PPTX.
- `:297-301` returns `preview_status: 'not_required'` for PDFs, while `backend/src/routes/public.routes.js:196-198` returns `'ready'` for an available PDF.

**Impact:** Clients can make different decisions based on the same file. The external viewer may be used where the documented fallback was intended.

**Recommended correction:** Resolve the product decision, update the comment and both endpoints to one contract, and add a test for each format/availability combination.

**Verification:** Compare the public listing and viewer response for PDF, PPTX with preview, PPTX without preview, and unavailable files.

---

#### P3-26 - CR/Admin permissions are global rather than subject-scoped

**Status:** Confirmed design characteristic; documentation should be explicit.  
**Areas:** Role boundaries.

**Evidence:** `backend/src/routes/subjects.routes.js:12`, `students.routes.js:12`, `topicAllocations.routes.js:15`, and `zipExports.routes.js:15` require only a management role, not a subject assignment. The database has no CR-to-subject assignment table in the inspected schema. `docs/DB_Architecture.md` describes all-subject management as the model.

**Impact:** Any CR can view, upload to, export, or delete any subject. This may be intended for a single-class deployment, but it is broader than a least-privilege design and should not be described as subject-scoped authorization.

**Recommended correction:** Either document this as an explicit accepted design for the deployment or add subject ownership/assignment scoping.

**Verification:** Confirm the product requirement and add an authorization test if scoping is introduced.

---

#### P3-27 - Deployment manifest and documentation are inconsistent or stale

**Status:** Confirmed documentation/deployment gap.  
**Areas:** Release readiness, documentation.

**Evidence:**

- No `render.yaml` or equivalent deployment manifest exists in the repository.
- `docs/API_DOCUMENTATION.md:308, 327` labels public view/download/delete routes as `Student / CR / Admin`, although no student authentication exists.
- Documentation often refers to eight test suites or migrations through `011`; the repository contains nine suites and `012`.
- `BACKEND_AUDIT.md` correctly notes the `012` gap but its P0 list does not include the unauthenticated delete, the ZIP memory issue, or the destructive test harness.

**Impact:** Operators and future developers can make incorrect assumptions about authentication, schema state, and release readiness.

**Recommended correction:** Add infrastructure-as-code or a precise deployment runbook. Update the API documentation to distinguish "public/passwordless" from authenticated roles. Update suite/migration counts and the risk register.

**Verification:** Documentation review against the mounted routes and the applied migration list.

---

## 4. Verification matrix for the 15 required areas

| # | Area | Verdict | Primary evidence and findings |
|---:|---|---|---|
| 1 | Role boundaries | **Pass with caveats** | Admin-only routers use `requireManagementAuth('ADMIN')`; CR/Admin routes use role checks. Public routes are intentionally unauthenticated. CR permissions are global, not subject-scoped (P3-26). |
| 2 | Cross-student and cross-subject access | **Partial / accepted risk** | Public upload/view/delete allow acting as any roll; this is the accepted DEC-001 model. Management cross-subject access is unrestricted. The delete/enumeration combination is P0-03. |
| 3 | Storage authorization | **Partial** | Private bucket and server-generated signed URLs; service-role key stays server-side. Office viewer exposes a 1-hour bearer URL to a third party (P1-11). |
| 4 | TUS reservation and completion | **Partial** | Reservation, session secret, authorization recording, completion lease, and state machine exist. Lost-response recovery is broken (P1-08) and duplicate-key concurrency is not atomic (P2-18). |
| 5 | 50 MB enforcement | **Partial** | Application reservation and completion enforce 50 MiB. Storage-level enforcement depends on unapplied `012` (P1-07). Topic uploads are uncapped (P1-09). |
| 6 | Streaming and memory | **Partial** | Presentation verification is bounded to a 64 KiB head and 8 KiB tail. ZIP export buffers all files and the archive (P0-04). |
| 7 | Viewer and signed URLs | **Partial** | Active/available/integrity checks are present before signing. Public bearer URLs are short-lived except the 1-hour Office viewer URL. Viewer semantics are inconsistent (P3-25). |
| 8 | ZIP authorization and isolation | **Partial** | All ZIP routes require management auth, but any CR can export any subject. The archive is in-memory, uncapped, and has unsafe roll-number entry names (P0-04, P2-16). |
| 9 | Topic publication and versioning | **Pass with caveats** | Draft/published/superseded transitions and optimistic `expected_published_version_id` exist. Topic uploads are uncapped (P1-09) and the parent row lock is good. |
| 10 | Global pause and locks | **Partial** | Public presentation uploads respect pause and subject lock; CR/Admin bypass is intentional. The pause check is not atomic (P3-22). Delete is intentionally allowed during pause. |
| 11 | Append-only audit logs | **Partial** | UPDATE/DELETE triggers and privilege revocation exist. TRUNCATE is only blocked by privilege, not a trigger; owner can bypass. Log flooding and unverified identity are P0-02/P2-15. |
| 12 | Reset scopes, idempotency, recovery | **Partial** | Preview ownership, fingerprint, PNR, write gate, idempotency, and recovery logic are careful. Backup is attestation only (P1-13); previews are never purged (P2-19); tests are unsafe (P0-01). |
| 13 | Database constraints and transactions | **Partial** | Strong constraints, partial unique indexes, state guards, and short service-role transactions. Remote TLS is unverified (P1-05); default privileges are a future-object risk (P1-14); `012` is unapplied (P1-07). |
| 14 | API validation and error handling | **Pass with caveats** | Zod validation, a standard envelope, generic 500s, and malformed-JSON handling are present. No rate limits; documentation overstates some role requirements. |
| 15 | Regression-test quality and isolation | **Fail** | Nine suites exist, but the reset suite is globally destructive, the run command is not isolated, one test is source-text-only, and major ZIP/worker/Storage/race paths are untested (P0-01, P2-20). |

---

## 5. Confirmed defects, potential vulnerabilities, and assumptions

### 5.1 Confirmed defects

- P0-01 test harness global destruction and non-isolation.
- P0-02 no rate limiting or abuse caps.
- P0-03 unauthenticated delete and public enumeration.
- P0-04 in-memory, uncapped ZIP export.
- P1-05 TLS verification disabled.
- P1-06 no cleanup/reconciliation worker.
- P1-08 idempotent replay loses the secret/token.
- P1-09 topic uploads uncapped.
- P1-10 signature-only file classification.
- P1-12 production env defaults.
- P1-13 backup attestation only.
- P2-15 unverified audit identity and test pollution.
- P2-16 unsafe ZIP/download filenames.
- P2-17 no 72-hour storage purge.
- P2-18 duplicate-key race.
- P2-19 preview accumulation.
- P2-20 validation-only/misleading tests.
- P2-21 ZIP job has no durable recovery.
- P3-22 pause race.
- P3-23 runtime/ZIP64 assumptions.
- P3-24 fixed 120-second fetch timeout.
- P3-25 viewer/preview inconsistency.

### 5.2 Potential vulnerabilities or decisions requiring evidence

- P1-07 migration `012` metadata behaviour on live TUS.
- P1-11 Office viewer third-party exposure.
- P1-14 default-privilege regression risk.
- P3-26 global CR scope.
- P3-27 deployment/documentation drift.

### 5.3 Unsupported or stale assumptions in prior work

- `QA-002` V-02 says upload request size is uncapped and completion buffers the full object. That was true before REM-001/REM-002, but the current source has `MAX_PRESENTATION_BYTES` and `verifyStorageResponse`. The finding is stale for presentations; it remains valid for ZIP export and topic allocation.
- `QA-002` S-03 refers to migrations through `011`. The checklist now includes `012`, but `010`-`012` are still not verified, so the release gate remains open.
- `BACKEND_AUDIT.md` reports 34 passing tests / 9 cancelled. That is useful, but it does not demonstrate reset correctness because the reset bodies were cancelled. It also understates the danger that the `before()` hook performs global mutations even when login fails.
- `DB_TEST_REPORT.md` 16/16 pass covers `006` stored functions and `001`-`009`-era objects. It does not cover `010`-`012`, the Storage size trigger, or the live TUS path.
- `docs/API_DOCUMENTATION.md` describes public presentation routes as `Student / CR / Admin`. There is no student authentication; the route is public.
- The product requirement's accepted limitation (`PROJECT_REQUIREMENTS.md:73`) covers access/modification by roll number. It does not explicitly discuss automated enumeration or mass deletion; that gap should be closed by an owner decision.

---

## 6. Recommended verification plan

### 6.1 Before any deployment

1. **Isolate tests.** Create a dedicated Supabase project/database with a unique name. Add a hard guard that refuses to run destructive tests unless the target is allowlisted. Change test env resolution to `TEST_DATABASE_URL` only.
2. **Apply migrations `001`-`012` sequentially** on the isolated project. Record the exact migration list and checksums.
3. **Run `docs/database/tests/01`-`04`** and record output. Confirm:
   - RLS enabled on all public tables;
   - no browser-role table/function access;
   - trigger count and enabled state;
   - no unexpected default grants;
   - private Storage bucket;
   - 50 MiB trigger behaviour at TUS insert/finalization.
4. **Run the reset suites only in the guarded project.** Confirm a simulated live wipe is not aborted by setup, and that no rows outside the test prefix change.
5. **Run the full backend suite serially** and capture exact counts and failures.

### 6.2 Security and abuse tests

- Rate-limit tests for login, session creation, heartbeat, completion, view/download, and delete; assert `429` and `Retry-After`.
- Per-roll/global pending and concurrent session caps; verify atomic enforcement.
- Mass-delete/enumeration test against a disposable subject.
- Audit-log growth test under sustained invalid logins.
- TLS verification test with a valid CA and a deliberately invalid CA.
- TUS boundary test: exact 50 MiB, 50 MiB + 1, direct over-limit upload, and cleanup of rejected objects.
- Encrypted OOXML, arbitrary ZIP, arbitrary OLE, macro-enabled documents, ZIP bombs, and polyglots.
- Lost `201` response and concurrent duplicate idempotency keys.
- Global pause race test.
- Office viewer URL expiry and referrer/log leakage review.

### 6.3 Availability and lifecycle tests

- ZIP export with a realistic maximum class; measure RSS, duration, object count, and archive size.
- Kill the process mid-ZIP and mid-reset; verify recovery/retry.
- Time-travel test for `mark_upload_expired`, `purge_after`, ZIP expiry, and reset preview expiry.
- Verify delete_pending objects are actually removed and not only marked.
- Verify no live/orphan Storage objects remain after cleanup.

### 6.4 Documentation and ownership

- Obtain explicit owner decisions for:
  - passwordless deletion and mass deletion;
  - Office Online Viewer third-party data flow;
  - CR global subject scope;
  - backup attestation vs verified backup.
- Update `API_DOCUMENTATION.md`, `DB_Architecture.md`, `RELEASE_CHECKLIST.md`, and the risk register to match the implemented state.

---

## 7. Final assessment

The system has a solid structural foundation and several well-designed safeguards. The most serious problems are not missing table columns or cosmetic API mismatches; they are operational-safety and abuse-resistance failures:

- the test harness can destroy the environment it is pointed at;
- the public surface has no throttling or capacity control;
- destructive deletion is available to unauthenticated callers and is trivially enumerable;
- ZIP generation can exhaust process memory;
- the release configuration still disables database certificate verification;
- and the cleanup/recovery workers assumed by the schema do not exist.

Until P0-01 through P0-04 and the P1 release gates are resolved or explicitly accepted with evidence, Classora should not be treated as production-ready or as safely testable against a shared database.

---

## Appendix A - Key evidence index

| Evidence | Location |
|---|---|
| No rate limiting or worker dependency | `backend/src/app.js`, `backend/package.json`, `backend/src/server.js` |
| DB URL preference and production defaults | `backend/src/config/env.js:23-25, 35-55` |
| Remote TLS disabled | `backend/src/config/db.js:4-12` |
| Service-role client | `backend/src/config/supabase.js:8-14` |
| Public upload session creation | `backend/src/routes/uploads.routes.js:97-104` |
| Upload completion and bounded verification | `backend/src/routes/uploads.routes.js:405-446` |
| Idempotent replay without secret/token | `backend/src/routes/uploads.routes.js:228-239` |
| Replacement without storage scheduling | `backend/src/routes/uploads.routes.js:559-605` |
| Unauthenticated delete | `backend/src/routes/presentations.routes.js:316-418` |
| Public version ID and roll listing | `backend/src/routes/public.routes.js:163-221` |
| Office viewer URL | `backend/src/routes/presentations.routes.js:180-203` |
| ZIP in-memory processing | `backend/src/routes/zipExports.routes.js:105-177, 264-266` |
| ZIP builder | `backend/src/utils/zipBuilder.js:23-85` |
| Signature-only format checks | `backend/src/utils/uploadVerification.js:112-137` |
| 50 MiB reservation check | `backend/src/utils/uploadVerification.js:8-15` |
| Reset global test setup | `backend/tests/admin_reset_execution.test.js:153-187` |
| Reset destructive bodies | `backend/tests/admin_reset_execution.test.js:251-396` |
| Fixed reset test identity | `backend/tests/admin_reset_execution.test.js:146-203` |
| Validation-only portal tests | `backend/tests/student_portal_routes.test.js:10-79` |
| Source-text-only GUC test | `backend/tests/admin_reset_infra.test.js:266-276` |
| Permanent audit test rows | `backend/tests/admin_activity_logs.test.js:52-90, 101-113` |
| Append-only trigger | `docs/database/migrations/005_activity_logs.sql:366-386` |
| Service-role privilege lockdown | `docs/database/migrations/009_least_privilege_service_role.sql:21-29` |
| Reset preview grants | `docs/database/migrations/010_reset_operations_support.sql:541-552` |
| Reset operation default | `docs/database/migrations/010_reset_operations_support.sql:26` |
| 50 MiB Storage trigger | `docs/database/migrations/012_presentation_size_guard.sql:15-64` |
| Upload expiry worker function | `docs/database/migrations/006_management_and_upload_workflows.sql:1410-1494` |
| ZIP 24-hour expiry | `docs/database/migrations/004_zip_exports.sql:28-29, 190-199` |
| Accepted passwordless risk | `docs/PROJECT_REQUIREMENTS.md:73` |
| Default-privilege failure record | `docs/database/DB_TEST_REPORT.md:48` |
| Release migration gate | `project-management/RELEASE_CHECKLIST.md:31, 55-60` |

## Appendix B - Commands executed

```powershell
# Safe validation-only suite with a dummy non-network environment
$env:NODE_ENV='test'
$env:DATABASE_URL='postgresql://<test-user>:<test-password>@localhost:5432/classora_test'
$env:SUPABASE_URL='https://example.supabase.co'
$env:SUPABASE_SERVICE_ROLE_KEY='test-service-role-key'
node --test tests/student_portal_routes.test.js

# Syntax check of all backend source files
Get-ChildItem -Path src -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
```

No full database, Storage, reset, ZIP, or load test was run. The safe validation suite passed 6/6; all backend source files passed syntax checking.
