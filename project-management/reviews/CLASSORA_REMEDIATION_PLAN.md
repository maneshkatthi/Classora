# Classora — Consolidated Remediation Plan

**Date:** 2026-12-05  
**Sources:** QA-001 API/architecture review, QA-002 security/release review, current decision log, release checklist, and testing strategy.  
**Execution update (2026-12-07):** REM-001 and REM-002 implementation is authorized by the Project Owner's task instruction. Changes and remaining validation are recorded in those task statuses below. Migration 012 is drafted only; it has not been applied. No database configuration or production change was made. Agent names/roles remain suggestions unless explicitly assigned; `DEC-019` remains proposed.

## Priority guide

- **P0:** Resolve before production; material security, destructive-operation, or release gate.
- **P1:** Resolve before relying on the affected feature or closing its API contract.
- **P2:** Documentation/product decision or lower-risk consistency work.

Suggested agent roles below are proposals based on `TEAM_ROLES.md` and `TASK_OWNERSHIP.md`; they are not approved assignments.

## Remediation tasks

### REM-001 — Enforce the 50 MB presentation limit at reservation and completion

- **Reference:** `DEC-020`, QA-002 V-02.
- **Description:** Reject presentation session creation above 50 MB, and independently reject completion if actual stored content exceeds the same limit. Apply checks to student and authenticated CR/Admin presentation uploads before storage authorization and before commit.
- **Priority / rationale:** P0 — closes a resource-exhaustion path and implements an approved owner limit.
- **Dependencies:** Additive Migration 012 must be applied and verified on an isolated database; verify Supabase TUS object metadata behavior before staging. No applied migration is edited.
- **Suggested agent:** Backend / Platform (proposed; assignment unconfirmed).
- **Files/components:** `backend/src/routes/uploads.routes.js`, `backend/src/utils/uploadVerification.js`, `docs/database/migrations/012_presentation_size_guard.sql`, upload tests, API and database architecture docs.
- **Acceptance criteria:** Above-limit reservation receives `413 UPLOAD_TOO_LARGE` before storage authorization; exactly 52,428,800 bytes is allowed; completion rejects actual over-limit or mismatched content even when the declared size is smaller; migration guard requires matching reservation and rejects presentation object writes above the reservation or ceiling; idempotent retries and CR/Admin presentation uploads share the limit.
- **Verification:** Backend tests cover size validation and streamed actual-size checks. Isolated DB test and staging TUS tests must prove trigger behavior on exact-limit/over-limit finalization and authorization cannot produce a committed oversized object. The trigger does not prevent excess bytes from being sent before TUS finalization; assess this transfer-time exposure during staging. No production destructive test.
- **Status:** Backend checks pass for reservation validation, size boundaries, actual streamed byte count, and TUS completion; Migration 012 is drafted but unapplied/unverified. REM-001 remains open until isolated Storage trigger/TUS enforcement is verified.

### REM-002 — Bound or stream upload verification

- **Reference:** QA-002 V-02; `DEC-020`.
- **Description:** Replace whole-object `arrayBuffer()` verification with direct authenticated Storage streaming. Count all bytes while retaining a 64 KiB prefix and 8 KiB suffix for existing signatures and PDF/PPTX encryption markers; preserve verification outside DB locks and atomic Phase A/B commit. Do not add a worker queue/semaphore here; that is REM-016.
- **Priority / rationale:** P0 — current completion allocates memory proportional to uploaded object size.
- **Dependencies:** REM-001; direct authenticated Storage response streaming must be verified against the deployed Supabase Storage version and staging object behavior.
- **Suggested agent:** Backend / Storage (proposed; assignment unconfirmed).
- **Files/components:** `backend/src/routes/uploads.routes.js`, upload verification utilities/services, backend tests.
- **Acceptance criteria:** Verification retains no complete object; streaming uses bounded chunks plus at most 64 KiB prefix and 8 KiB suffix; signatures and actual byte count are checked before DB commit; missing, truncated, malformed, storage-error, and over-limit objects fail without commit; read timeout and stream cleanup are enforced. Concurrency capacity remains REM-016.
- **Verification:** New tests cover exact 50 MB streaming, >limit, zero, malformed signatures, encrypted PDF marker, mismatch, missing object and storage error. Full route/database tests must verify idempotent repeat completion and no commits for rejected files. Staging verifies actual memory and provider behavior.
- **Status:** Streaming implementation and focused tests pass; TUS integration including repeated completion passes. Production memory/capacity validation remains under REM-017; verification-worker concurrency remains REM-016.

### REM-003 — Propose numerical distributed abuse thresholds

- **Reference:** `DEC-022`, `DEC-023`; QA-001 prior rate-limit/session-cap finding; QA-002 S-01.
- **Network/status update:** Students share one Smart Board hotspot/public IP. `DEC-023` provisionally approves initial configuration targets; the earlier threshold table below is historical and superseded by the 40-member assessment in [REM-003_RATE_LIMIT_TECHNICAL_ASSESSMENT.md](REM-003_RATE_LIMIT_TECHNICAL_ASSESSMENT.md). Production remains blocked pending staging validation.
- **Description:** Prepare a technical proposal with explicit numerical thresholds and windows for login attempts, session creation, heartbeat, completion, per-student pending sessions, global pending sessions, and concurrent uploads. Address shared campus NAT, authenticated management traffic, multiple instances, counter expiry, and failure behavior.
- **Priority / rationale:** P0 — abuse controls are a production gate; provisional approval permits staging-target implementation only, not production rollout.
- **Dependencies:** Provisional `DEC-023` recorded; implementation must follow the assessment's PostgreSQL atomic design and state-accounting rules.
- **Suggested agent:** Codex is explicitly assigned by the Project Owner to prepare this proposal; wider role assignments remain proposed.
- **Files/components:** Proposal in `project-management/reviews/`; relevant backend endpoints and deployment topology researched read-only.
- **Acceptance criteria:** Per-student, session, global, and secondary-IP keys and all provisional thresholds match `DEC-023`; counters are PostgreSQL-backed and bounded; 40-member and 60-device hotspot cases are covered.
- **Verification:** Documentation cross-check complete; runtime/staging validation tracked by REM-017.
- **Status:** Provisional targets recorded; staging validation pending; production remains blocked.

**Historical initial numeric proposal (superseded):** Retained for decision history only; it is not the current configuration target.

| Operation / dimension | Proposed limit | Key and rationale |
|---|---:|---|
| Failed login attempts | 5 per account per 15 minutes; 30 per source IP per 15 minutes | Account key is primary against credential guessing; higher IP allowance avoids blocking a classroom/campus NAT. Apply progressive delay or temporary cooldown and avoid account-existence disclosure. |
| Upload session creation | 5 per student per 10 minutes; 60 per source IP per 10 minutes | Per-student key limits repeated reservations; IP ceiling is deliberately higher for shared NAT. Also apply global pending-session ceiling below. |
| Pending sessions per student | 2 | A small per-student bound permits one retry/second subject while preventing unlimited reservations. Count only nonterminal states, with expiry/cancellation cleanup. |
| Global pending upload sessions | 250 | Initial deployment guardrail only; validate against class size and expected simultaneous use before approval. Reject new reservations when at capacity. |
| Concurrent active uploads | 100 global; 2 per student | Bound storage/provider and verification pressure; global value requires staging load validation and may be lower for the selected hosting plan. |
| Heartbeat | 1 per session per 10 seconds; 120 per source IP per minute | Client currently heartbeats about every 15 seconds; the session rate tolerates retries while reducing DB churn. IP ceiling accounts for multiple users behind campus NAT. |
| Completion | 3 per session per 10 minutes; 10 per student per 10 minutes | Completion is expensive because it verifies stored content; allow retries while limiting repeated verification. |

**Current enforcement direction:** PostgreSQL-backed distributed atomic counters and capacity reservations; no process-local or unbounded counters. See the technical assessment for state definitions, failure behavior, verification worker queue, and mandatory staging plan.

### REM-004 — Implement approved distributed rate limits

- **Reference:** `DEC-022`, `DEC-023`; QA-001/QA-002 abuse finding.
- **Description:** Implement the provisionally approved limits for login, upload-session creation, heartbeat, and completion using PostgreSQL-backed atomic enforcement shared across instances. Avoid process-local counters.
- **Priority / rationale:** P0 — credential and resource abuse protection; provisional approval permits staged implementation, but production release remains gated on REM-017.
- **Dependencies:** REM-003; shared PostgreSQL transaction/counter design; no process-local or unbounded counters.
- **Suggested agent:** Backend / Platform (proposed; assignment unconfirmed).
- **Files/components:** Backend middleware/config, `auth.routes.js`, `uploads.routes.js`, dependencies/configuration if approved, backend tests, deployment documentation.
- **Acceptance criteria:** Approved thresholds are enforced consistently across instances; correct 429 response and retry metadata; failure mode is explicit and safe; campus NAT handling does not impose a blanket low IP-only ceiling; secrets/counters are not logged.
- **Verification:** Multi-instance/integration tests against shared limiter backend, boundary/window tests, login guessing test, campus-NAT scenario, and staging verification.
- **Status:** Not started; provisional targets may be implemented and tested in isolated/staging environments; production rollout blocked on REM-017.

### REM-005 — Enforce per-student and global pending/concurrent upload caps

- **Reference:** `DEC-022`, `DEC-023`; QA-001/QA-002 missing session-cap finding.
- **Description:** Enforce provisionally approved per-student pending and global pending/concurrent upload ceilings atomically across instances, using the exact state predicates in the REM-003 assessment. Pending and active-upload counts are distinct; `awaiting_confirmation` never consumes active-upload capacity and ceases pending quota at its seven-day deadline.
- **Priority / rationale:** P0 — limits storage, DB, and verification resource consumption.
- **Dependencies:** REM-001, REM-003, REM-004; PostgreSQL atomic reservation design; implement expiry/reconciliation behavior for stale sessions without changing DEC-004/005.
- **Suggested agent:** Backend / Database (proposed; assignment unconfirmed).
- **Files/components:** `uploads.routes.js`, upload session DB functions/schema if needed, migrations only after separate scope approval, tests and operational metrics.
- **Acceptance criteria:** Concurrent requests cannot race past limits; active TUS and pending counts use documented distinct predicates; expired confirmation records stop consuming quotas; stale state/storage cleanup is explicit; student and CR/Admin semantics are documented; no process-local or unbounded counters.
- **Verification:** Concurrent transaction tests, cross-instance tests, terminal-state release tests, and staging load check with synthetic data.
- **Status:** Not started; provisional targets may be implemented and tested in isolated/staging environments; production rollout blocked on REM-017.

### REM-006 — Publish manual backup verification procedure

- **Reference:** `DEC-021`; QA-002 S-02.
- **Description:** Document an operator procedure to verify backup existence and record backup reference, timestamp, scope, and restore-readiness evidence before any destructive execution. Clarify evidence source and who records it without asserting a specific unapproved organizational role.
- **Priority / rationale:** P0 — destructive operations must have meaningful recovery evidence.
- **Dependencies:** None; operational evidence format can be drafted without provider integration.
- **Suggested agent:** Security / Operations documentation (proposed; assignment unconfirmed).
- **Files/components:** `project-management/` reset runbook or release documentation; link from `RELEASE_CHECKLIST.md`.
- **Acceptance criteria:** Procedure states what evidence must be checked and recorded, when it must be checked, how restore-readiness evidence is established, and that no backup provider integration exists; distinguishes manual verification from application automation.
- **Verification:** Documentation review against `DEC-021`; dry-run tabletop using a non-production scenario, without executing a reset.
- **Status:** Planned — not started.

### REM-007 — Add System Reset backup evidence safeguards

- **Reference:** `DEC-021`; QA-002 S-02.
- **Description:** Specify and then implement a way for the reset flow to require recorded backup reference, timestamp, scope, and restore-readiness evidence before destructive execution. Preserve the manual-verification decision; do not add a backup-provider integration.
- **Priority / rationale:** P0 — current free-text `backup_reference` alone can be arbitrary and is not verification evidence.
- **Dependencies:** REM-006 procedure; technical design must map approved evidence fields into the reset flow and audit trail before code changes.
- **Suggested agent:** Backend / Admin UI (proposed; assignment unconfirmed).
- **Files/components:** Reset request schema, `adminReset.routes.js`, reset service/audit records, management reset UI if enabled, tests, reset docs. Database changes require a separately reviewed migration plan.
- **Acceptance criteria:** Required evidence fields are validated and retained with the reset operation; UI/API copy labels evidence as manually verified; execution rejects missing/incomplete evidence; operator procedure is available; no automated backup claim/provider integration.
- **Verification:** Test DB negative/positive reset validation and audit persistence tests; staging tabletop; production reset remains separately gated by `DEC-012`.
- **Status:** Planned — design not started.

### REM-008 — Verify migrations 010–012 and post-migration privileges

- **Reference:** QA-002 S-03; `DEC-013`; release checklist `DB-001`.
- **Description:** On an isolated test target, verify migrations 010–012 are applied in order and audit default privileges, grants, RLS, functions, and triggers after the final schema state. Specifically verify Migration 012's presentation Storage size guard. Reapply lockdown only through an approved, reviewed migration/change process.
- **Priority / rationale:** P0 — current evidence only covers 001–009 and default privilege check documents a failure condition.
- **Dependencies:** Isolated test DB credentials/environment; no production migration under this planning task.
- **Suggested agent:** Database / Security (proposed; assignment unconfirmed).
- **Files/components:** `docs/database/migrations/010*`–`012*`, `docs/database/tests/01–04`, database test report, migration register.
- **Acceptance criteria:** Clean-database migration sequence 001–012 succeeds; privilege/default-privilege checks pass or have a documented owner-approved disposition; public and Storage trigger/function/RLS checks pass; report records environment, exact commands, and outputs.
- **Verification:** Run only against isolated test DB; do not execute migrations during this planning task or target production.
- **Status:** Planned — release checklist marks 010–012 pending; Migration 012 has not been applied.

### REM-009 — Validate production environment and database TLS configuration

- **Reference:** QA-002 S-04; release checklist deployment section.
- **Description:** Establish production-specific startup/configuration validation for HTTPS portal origins, required secrets and appropriate destructive-secret strength; validate DB TLS certificate identity against provider-supported CA/trust settings. This task plans and verifies configuration; it does not change it here.
- **Priority / rationale:** P0 — deployment checklist is pending and remote DB TLS currently disables certificate verification.
- **Dependencies:** Provider deployment and DB connection details; approval for any configuration/code changes.
- **Suggested agent:** Platform / Operations (proposed; assignment unconfirmed).
- **Files/components:** `backend/src/config/env.js`, `backend/src/config/db.js`, `.env.example`, deployment settings/runbook, staging environment.
- **Acceptance criteria:** Invalid production origins/secrets fail safely; production TLS validates server identity; staging connection and portal-origin checks succeed; no secret values are recorded in docs or logs.
- **Verification:** Config validation tests, staging TLS handshake/connection check, origin/CORS checks, and non-secret deployment evidence. No production setting changes as part of this task.
- **Status:** Planned — deployment not verified.

### REM-010 — Decide recoverable-presentation endpoint direction

- **Reference:** QA-001 D-01; `DEC-015`.
- **Description:** Project Owner chooses to implement the missing management recovery routes or remove the unused frontend client methods. Do not silently choose or close the discrepancy.
- **Priority / rationale:** P1 — management calls currently fall through to 404; choice affects API contract and product capability.
- **Dependencies:** Explicit Project Owner decision.
- **Suggested agent:** Project Owner decision; implementation roles remain proposed.
- **Files/components:** `management-portal/src/lib/api.ts`, `backend/src/app.js`, `backend/src/routes/presentations.routes.js`, `project-management/API_CONTRACTS.md`.
- **Acceptance criteria:** `DEC-015` records the selected option and rationale; implementation task is created only after selection; API contract and client/server behavior agree.
- **Verification:** Owner decision recorded; after implementation, route/client integration tests cover authorized and unauthorized restore/recoverable paths or absence of calls.
- **Status:** Awaiting owner decision.

### REM-011 — Correct API contract fields and documentation mismatches

- **Reference:** QA-001 C-01 through C-06 and C-04; QA-001 topic-format mismatch; `DEC-015` as applicable.
- **Description:** Update current API contract documentation to match mounted schemas/clients, including upload body/header and heartbeat fields, subject update field, auth requirements for delete/upload follow-up, activity log filters, topic file formats, import behavior, and design-only endpoints/modules.
- **Priority / rationale:** P1 — inaccurate contracts can cause invalid clients and conceal absent routes.
- **Dependencies:** REM-010 for recovery route choice; any contract-affecting owner decisions.
- **Suggested agent:** API documentation coordinator (proposed; assignment unconfirmed).
- **Files/components:** `project-management/API_CONTRACTS.md`; selectively `docs/API_DOCUMENTATION.md`/architecture sections identified in QA-001.
- **Acceptance criteria:** Every changed statement matches current code or is clearly marked planned/design-only; absent routes are not presented as mounted; no API behavior is changed under a docs-only task.
- **Verification:** Compare documented method/path/schema/auth to `app.js`, route schemas, and both portal clients; QA review records mismatches resolved or still open.
- **Status:** Planned — not started.

### REM-012 — Align native PDF preview-status semantics

- **Reference:** QA-001 D-02.
- **Description:** Choose and document one `preview_status` value for native PDF across public listing and preview-status endpoint, then align implementation and contract.
- **Priority / rationale:** P2 — response inconsistency can confuse future consumers; no current client uses preview-status.
- **Dependencies:** Confirm expected contract semantics; no owner decision currently recorded.
- **Suggested agent:** Backend/API contract (proposed; assignment unconfirmed).
- **Files/components:** `backend/src/routes/public.routes.js`, `backend/src/routes/presentations.routes.js`, `project-management/API_CONTRACTS.md`.
- **Acceptance criteria:** Both responses use the same documented native-PDF value; PDF preview generation remains distinct from native PDF handling.
- **Verification:** Route tests for native PDF and non-PDF preview states plus contract/source comparison.
- **Status:** Planned — semantics not selected.

### REM-013 — Resolve viewer fallback order

- **Reference:** QA-001 §1 prior finding and unresolved decision 1; `DEC-008`.
- **Description:** Project Owner confirms whether `OFFICE_VIEWER` may precede download fallback or remains a last resort, reconciling the approved U10 wording and handler behavior.
- **Priority / rationale:** P1 — user privacy/external sharing and classroom behavior depend on the sequence.
- **Dependencies:** Explicit owner decision; hardware validation may inform the choice (`DEC-017`).
- **Suggested agent:** Project Owner decision; frontend/backend roles remain proposed.
- **Files/components:** `presentations.routes.js`, student viewer page, `docs/ARCHITECTURE.md`, API documentation, `DECISION_LOG.md`.
- **Acceptance criteria:** Decision recorded without silently superseding `DEC-008`; route, UI, and docs follow the approved order; external-viewer use is clearly identified.
- **Verification:** Owner decision; route response and staging browser/hardware tests for PPT/PPTX fallbacks.
- **Status:** Awaiting owner decision / field evidence.

### REM-014 — Reconcile reset API documentation and reset UI decision

- **Reference:** QA-001 prior finding; `DEC-018`; `DEC-021`.
- **Description:** Resolve stale `/admin/wipe/*` versus mounted `/admin/reset/*` documentation, operation phrases/body fields, and absent abort/resume routes. Separately retain the owner decision on enabling the reset UI; do not infer it from backend availability.
- **Priority / rationale:** P1 — contradictory reset instructions are hazardous for a destructive feature.
- **Dependencies:** `DEC-018` owner decision for UI; `DEC-021` backup evidence design for any enabled execution flow.
- **Suggested agent:** Project documentation coordinator (proposed; assignment unconfirmed).
- **Files/components:** `docs/API_DOCUMENTATION.md` Module 13, `project-management/API_CONTRACTS.md`, `project-management/ARCHITECTURE.md`, `adminReset.routes.js` for read-only comparison, reset UI decision.
- **Acceptance criteria:** Docs identify only implemented routes as current and label absent operations as planned/unsupported; exact confirmation phrases/body are accurate; UI availability remains governed by recorded owner decision.
- **Verification:** Compare docs against app mount, route schemas, and client methods; review reset test coverage in isolated environment after any implementation.
- **Status:** Planned — owner UI decision remains unresolved (`DEC-018`).

### REM-015 — Review PDF preview operational status and viewer readiness

- **Reference:** QA-001 notes `PDF_PREVIEW` is conditional; `DEC-017`; release checklist `REL-001`.
- **Description:** Establish whether PPT/PPTX conversion exists and is available in the target deployment; align status and user-facing fallback behavior without assuming conversion is implemented.
- **Priority / rationale:** P1 — presentation readiness depends on actual browser/hardware behavior.
- **Dependencies:** Teachmint X field test and owner decision `DEC-017`; do not add a conversion service without approval.
- **Suggested agent:** Frontend / Integration (proposed; assignment unconfirmed).
- **Files/components:** `presentations.routes.js`, preview status flow/storage, student viewer, `FIELD_VALIDATION.md`, release checklist.
- **Acceptance criteria:** Implemented, tested, and production-available preview capability are distinguished; fallback works when preview is absent; field evidence and owner decision are recorded.
- **Verification:** Staging tests for PDF/PPT/PPTX and actual Teachmint X/Chrome checklist; no claim of production readiness without environment evidence.
- **Status:** Planned — hardware/owner verification pending.

### REM-016 — Add bounded completion verification capacity and backpressure

- **Reference:** `DEC-023` provisional target (10 workers); QA-002 V-02; REM-001/REM-002.
- **Description:** Limit concurrent completion verification to a maximum of 10 workers initially. Acquire capacity before downloading the object; use bounded memory; deduplicate work by session ID; preserve same-key confirmation and atomic commit. Recommended staging queue depth is 30 waiting requests for a 40-completion burst. When both workers and queue are full, return retryable capacity response with `Retry-After`, without transitioning or losing the session.
- **Priority / rationale:** P0 — unbounded whole-object verification can exhaust backend memory and leave no overload policy.
- **Dependencies:** REM-001 (50 MB enforced at reserve and completion), REM-002 (bounded/streamed verification), REM-004/REM-005 shared atomic enforcement design. Queue depth/timeout must be measured in staging; 10 workers are not assumed safe.
- **Suggested agent:** Backend / Storage (proposed; assignment unconfirmed).
- **Files/components:** `backend/src/routes/uploads.routes.js`, verification service/worker or bounded queue, PostgreSQL worker permits/state functions if needed, backend tests and operational metrics.
- **Acceptance criteria:** No more than 10 verify at once; bounded queue does not download objects while waiting; duplicate session requests share one work item; queue saturation returns retryable response before state mutation; retries with the same session secret/idempotency context succeed; no silently lost work; database commit remains atomic and idempotent; memory and latency budgets are evidenced.
- **Verification:** Concurrent 40/60 request tests, queue saturation/retry and duplicate-session tests, fault injection, and staging RSS/latency/error-rate measurements for 50 MB files.
- **Status:** Planned — not started; maximum 10 is a provisional target pending staging evidence.

### REM-017 — Complete rate-limit and capacity staging validation

- **Reference:** `DEC-023` provisional approval; `DEC-020`; `DEC-004`/`DEC-005`; REM-001, REM-002, REM-004, REM-005, REM-016.
- **Description:** Run the complete staging validation plan in `REM-003_RATE_LIMIT_TECHNICAL_ASSESSMENT.md` on isolated staging/test infrastructure before production deployment.
- **Priority / rationale:** P0 — owner made staging validation a production gate; provisional configuration approval is not production readiness.
- **Dependencies:** REM-001, REM-002, REM-004, REM-005, REM-016 implemented and deployed to staging; isolated test credentials/data and multi-instance staging topology.
- **Suggested agent:** QA / Integration (proposed; assignment unconfirmed).
- **Files/components:** Backend auth/upload routes and middleware, PostgreSQL counters/session lifecycle, verification queue, staging deployment/metrics, assessment and release evidence.
- **Acceptance criteria:** 40-member peak and 60-device shared-IP stress pass defined acceptance criteria; 50 MB boundaries, 10-worker safety, 100 pending behavior, seven-day confirmation semantics, queue saturation, DB outage/recovery, and cross-instance atomicity are measured; failures are fixed/retested; exact environment, commands, counts, latency, memory, error rates and owner disposition are recorded.
- **Verification:** Staging test report with exact results; production release remains blocked until pass evidence and unresolved operational questions are dispositioned.
- **Status:** Not started — mandatory production gate.

## Cross-task release gates

- `DEC-023` is provisionally approved for staging implementation only; do not treat it as production authorization. REM-017 must pass before production deployment.
- Implementation order: REM-001 → REM-002 → REM-004 and REM-005 (coordinated PostgreSQL atomic design) → REM-016 → REM-017.
- Do not use process-local counters, unbounded counters, or allow-by-default behavior during PostgreSQL/counter failures.
- Do not describe `backup_reference` as automated backup verification. REM-007 must follow the manual process in `DEC-021`; any schema/API changes require a separate review and migration approval where applicable.
- Do not treat test source files or historical test reports as current passes. Record exact environment, commands, result, and verifier for every check.
- Do not deploy, change production settings, or run destructive tests/reset operations under this planning document.
- Agent names and role mappings remain proposals until `DEC-019` is approved.
