# QA-002 — Security & Release Readiness Review

**Review type:** Independent, read-only source review  
**Date:** 2026-12-05  
**Scope:** Authentication/authorization, uploads, abuse controls, reset safety, database/deployment readiness.  
**Background:** QA-001 was consulted; its API contract findings are not repeated except where they affect security or release readiness.

## Executive summary

The backend has meaningful controls in source: Supabase JWT verification, database-backed role/session authorization, scoped upload secrets, opaque storage keys, upload expiry, content-signature checks, and layered reset execution checks. These are implemented controls; current production verification is not evidenced.

Three release blockers remain substantiated: no Express abuse throttling or session/concurrency caps; no upload file-size ceiling despite complete in-memory object downloads at commit; and release-critical database/deployment checks are incomplete. A reset “backup reference” is an administrator attestation string, not evidence that a backup exists or is restorable. It should not be represented operationally as backup verification.

## Confirmed vulnerabilities

### V-01 — Public roll-number selection permits student impersonation

- **Severity:** Medium (accepted product risk; owner decision DEC-001)
- **Affected files:** [public.routes.js](../../backend/src/routes/public.routes.js:71), [uploads.routes.js](../../backend/src/routes/uploads.routes.js:113), [uploads.routes.js](../../backend/src/routes/uploads.routes.js:171)
- **Actual behavior:** The public API returns all active roll numbers. Upload session creation accepts a roll number without student authentication and binds the upload to the corresponding active student record. Any caller who knows or selects a roll number can submit a presentation as that student.
- **Impact:** A malicious or mistaken user can impersonate another student and replace that student's presentation. This is inherent in the approved passwordless public-access design, not an implementation deviation.
- **Recommended action:** Record this as an explicit accepted residual risk for production; if the risk is not acceptable, require an additional student-held proof or CR-controlled upload authorization.

### V-02 — Upload request size is uncapped and completion buffers the full object

- **Severity:** High
- **Affected files:** [uploads.routes.js](../../backend/src/routes/uploads.routes.js:15), [uploads.routes.js](../../backend/src/routes/uploads.routes.js:21), [uploads.routes.js](../../backend/src/routes/uploads.routes.js:420), [uploads.routes.js](../../backend/src/routes/uploads.routes.js:429), [uploads.routes.js](../../backend/src/routes/uploads.routes.js:433)
- **Actual behavior:** `expected_size_bytes` is any positive integer, with no configured upper bound. Completion downloads the entire object and materializes it with `arrayBuffer()` before size and signature checks. A public caller can reserve/upload oversized content; completion then consumes backend memory proportional to its size.
- **Impact:** Resource exhaustion and service outage, amplified by the absence of rate/session caps (V-03). TUS chunking does not bound the later full-object verification allocation.
- **Recommended action:** Set an owner-approved maximum file size consistent with storage/provider limits and enforce it before issuing upload authorization and again at completion. Verify content using bounded/streamed reads or an appropriately sized isolated worker.

## Missing safeguards

### S-01 — No server-side abuse limits on login, session creation, or upload activity

- **Severity:** High
- **Affected files:** [app.js](../../backend/src/app.js:20), [auth.routes.js](../../backend/src/routes/auth.routes.js:30), [uploads.routes.js](../../backend/src/routes/uploads.routes.js:113), [uploads.routes.js](../../backend/src/routes/uploads.routes.js:301), [package.json](../../backend/package.json:11)
- **Actual behavior:** The Express app installs no rate-limiting middleware and backend dependencies contain no rate-limit package. Login failures are logged but not throttled; upload session creation and heartbeat routes have no server-side per-IP/per-student throttling. Heartbeat database handling updates activity on each accepted request; it does not enforce the advertised client-side 15-second throttle.
- **Impact:** Credential guessing, database/storage request flooding, and resource exhaustion. There are no per-student/global open-session or concurrent-upload caps.
- **Recommended action:** Add server-enforced, distributed throttles for login, public session creation, heartbeat and completion, plus per-student/global pending-session/concurrency limits. Ensure shared campus NATs are handled without relying only on IP blocks.

### S-02 — Reset backup confirmation does not verify a backup

- **Severity:** High (destructive-operation safeguard gap)
- **Affected files:** [adminReset.routes.js](../../backend/src/routes/adminReset.routes.js:35), [resetExecution.service.js](../../backend/src/services/resetExecution.service.js:390), [resetExecution.service.js](../../backend/src/services/resetExecution.service.js:418), [resetExecution.service.js](../../backend/src/services/resetExecution.service.js:564)
- **Actual behavior:** Execution requires a non-empty `backup_reference` (minimum six characters), records `backup_confirmed_at`, and logs that string. No code checks a backup provider, backup timestamp, content, or restore test. The destructive secret and current Admin password are separately verified, as is the operation-specific confirmation phrase and fresh preview.
- **Impact:** An operator can pass an arbitrary reference and proceed without a usable backup; an erroneous reset may be unrecoverable. The safeguard is attestation, not backup verification.
- **Recommended action:** Either integrate a verifiable backup/restore readiness check or clearly label this as manual attestation and require documented operational verification immediately before execution.

### S-03 — Database privilege and migration state is not release-verified through migration 011

- **Severity:** High (release blocker)
- **Affected files:** [DB_TEST_REPORT.md](../../docs/database/DB_TEST_REPORT.md), [RELEASE_CHECKLIST.md](../RELEASE_CHECKLIST.md), [008_security_and_access_control.sql](../../docs/database/migrations/008_security_and_access_control.sql:29), [009_least_privilege_service_role.sql](../../docs/database/migrations/009_least_privilege_service_role.sql)
- **Actual behavior:** The recorded database audit covers migrations 001–009. Migration 010–011 application and post-migration privilege checks remain pending; the database report documents a failing default-privilege assertion for newly created objects unless the lockdown pattern is reapplied. The release checklist also leaves target migrations and production bucket verification unchecked.
- **Impact:** The deployed schema may not match code, and newly created database objects may carry broader default grants than intended. The current record does not establish least privilege for the release schema.
- **Recommended action:** Apply migrations sequentially in the release target and run the complete schema, privilege, trigger, and storage checks after 010–011 and any privilege lockdown migration. Record actual outputs before release.

### S-04 — Production deployment and transport/security configuration are not evidenced

- **Severity:** High (release blocker)
- **Affected files:** [RELEASE_CHECKLIST.md](../RELEASE_CHECKLIST.md), [env.js](../../backend/src/config/env.js:35), [cors.js](../../backend/src/middleware/cors.js:8), [db.js](../../backend/src/config/db.js:6)
- **Actual behavior:** Release checklist says deployment, HTTPS, production origins, server-side secrets, production storage privacy, and migration status are pending. `env.js` permits localhost origin defaults and does not require `NODE_ENV=production` or a non-default destructive secret. CORS uses configured origins and a dev-only LAN allowlist; Helmet is enabled. The database client disables certificate verification for every remote connection (`rejectUnauthorized: false`).
- **Impact:** A misconfigured production launch could accept localhost-only configuration, use an unset/default-strength reset secret, or lose database server identity verification, exposing credentials/data to a network intermediary. There is no evidence these conditions are present in a live deployment; deployment itself is pending.
- **Recommended action:** Add production-specific startup validation for HTTPS portal origins and strong reset secret configuration; verify platform HTTPS and secret injection. Enable certificate verification using the provider CA/standard trust chain and record successful production-safe smoke checks.

## Implemented controls and verification status

| Control | Source status | Test/production status |
|---|---|---|
| Public students endpoint returns active roll numbers only | Implemented (`public.routes.js:71-84`) | E2E pending; public impersonation is the approved DEC-001 trade-off |
| CR/Admin JWT, enabled account, role and 30-minute DB session checks | Implemented (`middleware/auth.js:44-89,97-145`; migration 006) | Backend suite pending per release checklist; no production verification |
| Upload session secret (48 hex chars), one authorization, 2-hour deadline, hash check | Implemented (`uploads.routes.js:198-218`; migration 006:1087-1147) | Test code exists; no current run evidence in this review |
| Exact byte-size equality and basic PDF/PPT/PPTX signatures | Implemented (`uploads.routes.js:429-461`) | No current backend test run evidence; signature checks do not constitute full parser validation |
| Idempotency and cancellation state checks | Implemented in upload routes and DB constraints | Full HTTP lifecycle / abuse testing pending |
| Admin-only reset, operation phrase, destructive secret, password reauthentication, preview ownership/expiry/fingerprint, idempotency, write gate | Implemented (`adminReset.routes.js`; `resetExecution.service.js`) | Test suites exist; pending current full backend test evidence and staging rehearsal |
| Helmet and configured-origin CORS | Implemented (`app.js:23-27`, `cors.js:8-32`) | Foundation test exists; not executed for this review; production origin configuration pending |
| Secret separation | Service role key read from backend environment; no frontend exposure observed in inspected source | Release checklist asks for bundle/Git secret scan; not run in this review |

## Unresolved owner decisions / accepted risks

- **DEC-001:** Passwordless roll selection explicitly accepts impersonation risk for MVP. Production owner should acknowledge the residual risk (V-01).
- **DEC-016:** Lost-idempotency-key behavior with an `awaiting_confirmation` object remains an owner decision. It affects recovery and orphan handling; this review did not infer a policy.
- **DEC-017:** Teachmint X/Chrome compatibility and PDF preview need remain unverified pending hardware field testing; a release-readiness item, not a source-confirmed vulnerability.
- **Backup assurance:** Current reset API implements manual backup attestation. Whether a provider-backed backup/restore verification is required remains an operational/owner decision; the current control must not be described as verification (S-02).

## Scope and verification limits

No tests, production requests, database commands, or destructive actions were run. Existing reports and checklists were treated as historical evidence only, not proof of current execution. This review did not verify live environment variables, deployed CORS/TLS, Supabase project configuration, actual database grants on a target environment, backup restorability, storage-provider TUS authorization expiry, or hardware behavior. Backend/frontend test outcomes remain pending where not explicitly evidenced by existing reports.

## Findings count

| Severity | Count |
|---|---:|
| Critical | 0 |
| High | 4 |
| Medium | 1 |
| Low | 0 |
| Informational | 0 |

**Immediate production blockers identified:** Yes — S-01 through S-04 should be resolved or explicitly dispositioned with evidence before production release; V-02 compounds the abuse risk. V-01 is an approved residual risk requiring owner acceptance rather than an unapproved implementation defect.
