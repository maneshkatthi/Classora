# Classora — Project Decision Log

> **Admin scope override** — [Four-card requirements](../docs/FEATURES.md#admin), [API restrictions](../docs/API_PLAN.md#admin-boundaries) and [implementation and acceptance plan](../docs/ROADMAP.md#admin-implementation-plan) supersede all conflicting Admin instructions below. Broader Admin features, APIs and release checks are historical only. No additional Admin feature is authorized.

This document is the centralized, authoritative decision log for the **Classora** (`class ppt/`) project. It records Project Owner decisions, their rationale, current status, and implementation implications, as well as unresolved decisions awaiting Project Owner input.

---

## 1. Purpose and Authority

- **Purpose:** Preserve finalized Project Owner decisions (`docs/DB_Architecture.md`, `docs/PROJECT_REQUIREMENTS.md`, SQL migrations) and track open architectural or product questions so AI coding agents (**Antigravity**, **OpenCode**, **Cursor**) do not re-open settled choices or make unauthorized assumptions.
- **Authority:** Only the **Project Owner** can approve, reject, defer, or supersede a decision. Agent recommendations and audit findings remain `PROPOSED` or `NEEDS OWNER DECISION` until explicitly approved by the Project Owner.

---

## 2. Decision Statuses

- `PROPOSED` — Suggested by an agent or audit report; awaiting Project Owner review.
- `APPROVED` — Explicitly approved by the Project Owner; authoritative for implementation.
- `PROVISIONALLY APPROVED` — Project Owner has approved configuration targets for staging/implementation assessment, but production readiness remains conditional on stated verification gates. This status does not assert that the targets are safe or production-ready.
- `REJECTED` — Explicitly rejected by the Project Owner.
- `SUPERSEDED` — Replaced by a newer `APPROVED` decision (must link to the superseding ID).
- `DEFERRED` — Postponed by the Project Owner to a later phase.
- `NEEDS OWNER DECISION` — Open question or discrepancy requiring an explicit Project Owner choice before implementation proceeds.

---

## 3. Decision Register

| Decision ID | Title | Status | Source Reference | Related Tasks / Docs | Date (if known) |
|---|---|---|---|---|---|
| `DEC-001` | Public roll-number student access (no student password/PIN/OTP) | `APPROVED` | `docs/PROJECT_REQUIREMENTS.md` §4.1, `docs/DB_Architecture.md` §3.1 | `docs/PROJECT_REQUIREMENTS.md` | Unknown (v1.3 spec) |
| `DEC-002` | Absolute 2-hour upload-session lifetime (`N1`) | `APPROVED` | `docs/DB_Architecture.md` §2 (`N1`), §2.1, §9.5 | `backend/src/routes/uploads.routes.js`, `002_storage_and_presentations.sql` | Unknown (v1.3 spec) |
| `DEC-003` | 30-minute stalled-upload timeout (`DB-Q5`) | `APPROVED` | `docs/DB_Architecture.md` §2 (`DB-Q5`), §9.4 | `backend/src/routes/uploads.routes.js` | Unknown (v1.3 spec) |
| `DEC-004` | `awaiting_confirmation` requires same-idempotency-key retry; no auto-submit (`Q2`) | `APPROVED` | `docs/DB_Architecture.md` §2 (`Q2`), §9.3–9.4 | `002_storage_and_presentations.sql`, `uploads.routes.js` | Unknown (v1.3 spec) |
| `DEC-005` | 7-day retention for `awaiting_confirmation` uploads | `APPROVED` | `002_storage_and_presentations.sql` lines 377, 492–493 | `002_storage_and_presentations.sql` | Unknown (migration `002`) |
| `DEC-006` | 72-hour fixed recovery window for deleted/replaced presentation versions | `APPROVED` | `docs/DB_Architecture.md` §6, `docs/PROJECT_REQUIREMENTS.md` §10.4 | `002_storage_and_presentations.sql`, `presentations.routes.js` | Unknown (v1.3 spec) |
| `DEC-007` | Problem presentations appear in Copy Pending as "Needs re-upload" (`N7`, `Q1`) | `APPROVED` | `docs/DB_Architecture.md` §2 (`N7`, `Q1`) | `subjects.routes.js` (`/readiness`) | Unknown (v1.3 spec) |
| `DEC-008` | In-browser viewer priority & external viewer as last resort (`U10`) | `APPROVED` | `docs/DB_Architecture.md` §2 (`U10`), `student-portal/FIELD_VALIDATION.md` | `presentations.routes.js`, `PresentationViewerPage.tsx` | Unknown (v1.3 spec) |
| `DEC-009` | CR/Admin 30-minute shared-board inactivity timeout (`DB-Q6`) & password-only MVP Admin auth (`N3`) | `APPROVED` | `docs/DB_Architecture.md` §2 (`N3`, `DB-Q6`) | `backend/src/middleware/auth.js` | Unknown (v1.3 spec) |
| `DEC-010` | Topic allocation draft, republish, confirmation & deletion rules (`N4`, `N5`, `DB-Q1`–`DB-Q4`, `DB-Q7`) | `APPROVED` | `docs/DB_Architecture.md` §2 | `topicAllocations.routes.js`, `subjects.routes.js` | Unknown (v1.3 spec) |
| `DEC-011` | Emergency wipe PNR abort/roll-forward (`W1`), student message (`N6`), and global pause persistence (`N2`, `Q3`) | `APPROVED` | `docs/DB_Architecture.md` §2 (`N2`, `N6`, `W1`, `Q3`) | `adminReset.routes.js`, `reset*.service.js`, `public.routes.js` | Unknown (v1.3 spec) |
| `DEC-012` | Production destructive System Reset requires explicit Project Owner approval | `APPROVED` | `AGENTS.md` §E, `docs/DB_Architecture.md` §1.3 | `FE-M-001`, `REL-002` | Unknown (baseline rule) |
| `DEC-013` | Least-privilege `service_role` & zero `anon`/`authenticated` privileges (`008`+`009`) | `APPROVED` | `docs/database/DB_AUDIT_REPORT.md`, `DB_SECURITY_REPORT.md` | `008_*.sql`, `009_*.sql`, `DB-001` | 2026-12-03 |
| `DEC-014` | Student roll-number selection never auto-clears on inactivity (`U7`) | `APPROVED` | `student-portal/FIELD_VALIDATION.md` (`U7`) | `student-portal/` (`Switch Roll` control) | Unknown |
| `DEC-015` | Recoverable presentations endpoints: implement backend routes vs. remove unused frontend client methods | `NEEDS OWNER DECISION` | `project-management/API_CONTRACTS.md` §H, `management-portal/src/lib/api.ts:478-500` | `API_CONTRACTS.md` §H, `presentations.routes.js` | 2026-12-05 |
| `DEC-016` | Lost-idempotency-key / new-session behavior when `awaiting_confirmation` object exists | `NEEDS OWNER DECISION` | `docs/DB_Architecture.md` §2.1, §9.2–9.4 | `uploads.routes.js`, `uploadManager.ts` | Unknown |
| `DEC-017` | Teachmint X hardware & Chrome compatibility (`U3`) and `PDF_PREVIEW` necessity (`U4`) | `NEEDS OWNER DECISION` | `student-portal/FIELD_VALIDATION.md` (`U3`, `U4`) | `REL-001` | Unknown (pending field test) |
| `DEC-018` | Exclude System Reset from Admin | Owner decision | docs/FEATURES.md | FE-M-001 | Current scope |
| `DEC-019` | Proposed 3-agent role structure (`TEAM_ROLES.md`) | `PROPOSED` | `project-management/TEAM_ROLES.md` | `TEAM_ROLES.md`, `TASK_BOARD.md` | 2026-12-05 |
| `DEC-020` | 50 MB maximum presentation upload size | `APPROVED` | Project Owner decision in chat, 2026-12-05 | `REM-001`, `REM-002`; upload session, storage authorization, completion verification | 2026-12-05 |
| `DEC-021` | Manual backup verification and evidence before destructive reset | `APPROVED` | Project Owner decision in chat, 2026-12-05 | `REM-006`, `REM-007`; System Reset runbook and safeguards | 2026-12-05 |
| `DEC-022` | Distributed abuse controls are required | `APPROVED` | Project Owner decision in chat, 2026-12-05 | `REM-003`–`REM-005`, `REM-016`; auth, upload sessions, heartbeat/completion, distributed limiter | 2026-12-05 |
| `DEC-023` | Numerical thresholds for distributed rate and concurrency limits | `PROVISIONALLY APPROVED` | Project Owner provisional approval in attached request; target values and staging gate in `reviews/REM-003_RATE_LIMIT_TECHNICAL_ASSESSMENT.md` | `REM-003`–`REM-005`, `REM-016`; `backend/src/` abuse controls | 2026-12-05 |

---

## 4. Individual Decision Details

### `DEC-001` — Public Roll-Number Student Access (`APPROVED`)
- **Decision:** Students select an active `roll_number` from a public list without passwords, PINs, OTPs, or student names.
- **Context / Problem:** Classroom Smart Board (Teachmint X) usage requires fast frictionless presentation access without student credential management.
- **Rationale:** Accepted security trade-off for a single college class MVP (`docs/PROJECT_REQUIREMENTS.md` §4.1).
- **Consequences & Implementation Implications:** Deactivated students (`is_active = false`) must not appear in `/api/v1/public/students`. Student names are never collected or stored.
- **Related Tasks / Docs:** `docs/PROJECT_REQUIREMENTS.md` §4.1, `docs/DB_Architecture.md` §3.1.
- **Decision Date:** Unknown (recorded in v1.3 requirements/architecture).

### `DEC-002` — Absolute 2-Hour Upload-Session Lifetime (`N1` — `APPROVED`)
- **Decision:** Every upload session has an immutable maximum lifetime of 2 hours from `started_at` (`session_expires_at = started_at + 2 hours`).
- **Context / Problem:** Prevent indefinite or silently extended upload authorizations.
- **Rationale:** Bounds provider-signed TUS capabilities and simplifies cleanup/drain guarantees.
- **Consequences & Implementation Implications:** Heartbeats cannot extend `session_expires_at`; reissuing an authorization cannot reset the 2-hour deadline; expired attempts require a new session and idempotency key (unless PoC proves safe continuation within policy).
- **Related Tasks / Docs:** `docs/DB_Architecture.md` §2 (`N1`), §2.1, §9.5; `002_storage_and_presentations.sql`; `BE-001`.
- **Decision Date:** Unknown (v1.3 spec).

### `DEC-003` — 30-Minute Stalled-Upload Timeout (`DB-Q5` — `APPROVED`)
- **Decision:** Upload sessions with 30 minutes of no progress timeout.
- **Context / Problem:** Direct TUS uploads do not pass bytes through Express, so the backend cannot observe provider-side progress directly.
- **Rationale:** Bounds abandoned sessions while avoiding premature deletion of slow uploads.
- **Consequences & Implementation Implications:** Browser sends throttled heartbeats; workers must check whether a complete object exists before expiring a stalled session (moving complete objects to `awaiting_confirmation` instead of deleting them).
- **Related Tasks / Docs:** `docs/DB_Architecture.md` §2 (`DB-Q5`), §9.4; `student-portal/src/lib/uploadManager.ts`; `FE-M-003`.
- **Decision Date:** Unknown (v1.3 spec).

### `DEC-004` — `awaiting_confirmation` Same-Idempotency-Key Retry (`Q2` — `APPROVED`)
- **Decision:** A completed-but-unconfirmed upload enters `awaiting_confirmation` and is **never** automatically submitted; confirmation requires the student to retry using the same `idempotency_key`.
- **Context / Problem:** Browser connection may drop after all bytes reach Supabase Storage but before `/complete` succeeds.
- **Rationale:** Prevents silent or unintended submission state changes without client confirmation.
- **Consequences & Implementation Implications:** `awaiting_confirmation` sessions do not create a `submission_versions` row until a same-key retry executes the verification + short commit transaction.
- **Related Tasks / Docs:** `docs/DB_Architecture.md` §2 (`Q2`), §9.3–9.4; `002_storage_and_presentations.sql`.
- **Decision Date:** Unknown (v1.3 spec).

### `DEC-005` — 7-Day Retention for `awaiting_confirmation` Uploads (`APPROVED`)
- **Decision:** Uploads in `awaiting_confirmation` are retained for **7 days** (`now() + 7 days` set by database trigger upon entering `awaiting_confirmation`).
- **Context / Problem:** Students need a reasonable window to retry confirmation with the same idempotency key before unconfirmed storage objects are purged.
- **Rationale:** Enforced in `002_storage_and_presentations.sql` (lines 377, 492–493) to prevent premature cleanup while bounding orphaned storage.
- **Consequences & Implementation Implications:** Cleanup workers must respect the 7-day retention window on `awaiting_confirmation` sessions before transitioning to `expired` and scheduling storage deletion.
- **Related Tasks / Docs:** `docs/database/migrations/002_storage_and_presentations.sql` (lines 377, 492–493, 938–939).
- **Decision Date:** Unknown (applied in migration `002`).

### `DEC-006` — 72-Hour Recovery Window for Deleted/Replaced Presentations (`APPROVED`)
- **Decision:** Replaced or deleted presentation versions remain recoverable for a fixed **72-hour** window (`purge_after = now() + 72 hours`), not configurable by Admin.
- **Context / Problem:** Accidental replacements or deletions before class need a predictable recovery window.
- **Rationale:** Fixed constant simplifies lifecycle guarantees and exceeds the 24-hour ZIP export lifetime.
- **Consequences & Implementation Implications:** Soft-deleted/replaced versions retain their `storage_objects` until `purge_after` passes.
- **Related Tasks / Docs:** `docs/DB_Architecture.md` §6, `docs/PROJECT_REQUIREMENTS.md` §10.4, `002_storage_and_presentations.sql`.
- **Decision Date:** Unknown (v1.3 spec).

### `DEC-007` — Problem Presentations in Copy Pending (`N7`, `Q1` — `APPROVED`)
- **Decision:** Active presentations with missing or mismatched storage objects are classified as `Problem`, excluded from `Submitted` counts, and shown in Copy Pending labelled **Needs re-upload** (separate from `Pending`).
- **Context / Problem:** Operators need accurate readiness counts when a storage object is corrupt or missing.
- **Rationale:** Prevents false-positive submission counts before class.
- **Consequences & Implementation Implications:** Readiness queries (`/management/subjects/:subjectId/readiness`) and UI must distinguish `Submitted`, `Problem`, and `Pending`.
- **Related Tasks / Docs:** `docs/DB_Architecture.md` §2 (`N7`, `Q1`), §6; `subjects.routes.js`.
- **Decision Date:** Unknown (v1.3 spec).

### `DEC-008` — Presentation Viewer Priority (`U10` — `APPROVED`)
- **Decision:** Presentation viewing follows the fallback hierarchy: (1) Native PDF (`NATIVE_PDF`), (2) Server-side PPT/PPTX-to-PDF preview (`PDF_PREVIEW`, conditional on feasibility), (3) Original file download fallback (`DOWNLOAD_FALLBACK`), (4) External viewer (`OFFICE_VIEWER`) only as last resort with explicit owner approval.
- **Context / Problem:** Teachmint X Chrome browser compatibility for `.ppt`/`.pptx` files.
- **Rationale:** Minimize reliance on external viewers while guaranteeing reliable classroom access.
- **Consequences & Implementation Implications:** `presentations.routes.js` returns `NATIVE_PDF`, `PDF_PREVIEW`, `OFFICE_VIEWER`, or `DOWNLOAD_FALLBACK`; `PDF_PREVIEW` remains conditional on `REL-001`.
- **Related Tasks / Docs:** `docs/DB_Architecture.md` §2 (`U10`), `student-portal/FIELD_VALIDATION.md`, `REL-001`.
- **Decision Date:** Unknown (v1.3 spec).

### `DEC-009` — CR/Admin Auth & 30-Minute Inactivity Timeout (`N3`, `DB-Q6` — `APPROVED`)
- **Decision:** Admin uses password authentication only for MVP (`N3`, no mandatory MFA); CR and Admin sessions enforce a **30-minute server-side inactivity timeout** (`DB-Q6`).
- **Context / Problem:** Shared classroom/admin devices require automatic session expiry without blocking MVP rollout on MFA.
- **Rationale:** Enforced server-side in `public.authorize_management_session` (`management_sessions.last_activity_at`).
- **Consequences & Implementation Implications:** Frontends clear bearer tokens on `401` and redirect to login (`FE-M-006` tracks adding an expiry warning).
- **Related Tasks / Docs:** `docs/DB_Architecture.md` §2 (`N3`, `DB-Q6`), `backend/src/middleware/auth.js`.
- **Decision Date:** Unknown (v1.3 spec).

### `DEC-010` — Topic Allocation Lifecycle & Subject Deletion Rules (`N4`, `N5`, `DB-Q1`–`DB-Q4`, `DB-Q7` — `APPROVED`)
- **Decision:** One draft per subject (`DB-Q1`); CR/Admin may republish superseded/unpublished versions (`N4`); drafts may be removed directly while published/superseded/history removal requires confirmation (`N5`, `DB-Q4`); CR/Admin allocation uploads remain allowed during subject lock/global pause except during emergency-wipe freeze/drain (`DB-Q3`); subject deletion is blocked until allocation versions are explicitly removed (`DB-Q2`), but may clean empty slots, purged versions, finished sessions, and ZIP records in the same transaction (`DB-Q7`).
- **Context / Problem:** Prevent accidental loss of published topic allocations or orphaned references on subject deletion.
- **Rationale:** Separates reversible draft edits from destructive history/subject removal.
- **Consequences & Implementation Implications:** Enforced by `topicAllocations.routes.js`, `subjects.routes.js`, and PostgreSQL `RESTRICT` foreign keys.
- **Related Tasks / Docs:** `docs/DB_Architecture.md` §2, `003_topic_allocations_and_completions.sql`.
- **Decision Date:** Unknown (v1.3 spec).

### `DEC-011` — Emergency Wipe PNR, Student Message & Global Pause (`N2`, `N6`, `W1`, `Q3` — `APPROVED`)
- **Decision:** Admin may abort a wipe before `rows_deleted` (Point of No Return), after which it must roll forward (`W1`); global pause remains enabled after wipe completion (`N2`) or pre-PNR abort (`Q3`) until Admin manually re-enables it; student-facing message during wipe is `System reset in progress` (`N6`).
- **Context / Problem:** Ensure crash-safe, auditable, non-corrupting emergency resets.
- **Rationale:** Prevents partial-wipe states from leaving the system open to new writes.
- **Consequences & Implementation Implications:** Enforced by `system_write_gate`, `resetInfrastructure.service.js`, `resetExecution.service.js`, and `public.routes.js`.
- **Related Tasks / Docs:** `docs/DB_Architecture.md` §2 (`N2`, `N6`, `W1`, `Q3`), `007_emergency_wipe.sql`, `010_reset_operations_support.sql`.
- **Decision Date:** Unknown (v1.3 spec).

### `DEC-012` — Production Destructive System Reset Approval Gate (`APPROVED`)
- **Decision:** Production destructive database/storage operations and System Reset execution require **explicit Project Owner approval**, plus technical safeguards (Admin re-authentication, `preview_id`, `DESTRUCTIVE_WIPE_SECRET`, exact confirmation phrase, and `backup_reference`).
- **Context / Problem:** Irreversible data loss risk on live class data.
- **Rationale:** Defense-in-depth combining technical gates and human authorization.
- **Consequences & Implementation Implications:** Agents must never execute destructive resets against shared/live environments without explicit Project Owner approval.
- **Related Tasks / Docs:** `AGENTS.md` §E, `FE-M-001`, `REL-002`.
- **Decision Date:** Unknown (baseline project rule).

### `DEC-013` — Least-Privilege `service_role` Lockdown (`APPROVED`)
- **Decision:** `PUBLIC`, `anon`, and `authenticated` have zero privileges on `public` tables, sequences, and functions; `service_role` holds only least-privilege grants (`008` + `009`), and runtime queries execute via `withServiceRoleTx` (never as `postgres` owner).
- **Context / Problem:** Initial DB audit (`2026-12-03`) found Supabase default privileges granted `TRUNCATE, REFERENCES, TRIGGER` to `service_role` on new tables.
- **Rationale:** Minimizes blast radius and enforces append-only `activity_logs` and storage deletion triggers.
- **Consequences & Implementation Implications:** Any future migration creating objects in `public` must re-apply the `008` + `009` lockdown pattern (`DB-001`).
- **Related Tasks / Docs:** `docs/database/DB_AUDIT_REPORT.md`, `DB_SECURITY_REPORT.md`, `008_*.sql`, `009_*.sql`, `DB-001`.
- **Decision Date:** 2026-12-03.

### `DEC-014` — No Inactivity Auto-Clear of Selected Roll Number (`U7` — `APPROVED`)
- **Decision:** Inactivity-based roll-number auto-clear is **omitted**; students use the explicit **Switch Roll** control.
- **Context / Problem:** Auto-clearing during a classroom presentation on Teachmint X would disrupt the presenter.
- **Rationale:** Documented as `Unapproved (Omitted)` in `student-portal/FIELD_VALIDATION.md` (`U7`).
- **Consequences & Implementation Implications:** `student-portal/` must not add idle timers that clear the selected roll number.
- **Related Tasks / Docs:** `student-portal/FIELD_VALIDATION.md` (`U7`).
- **Decision Date:** Unknown.

### `DEC-020` — 50 MB Maximum Presentation Upload Size (`APPROVED`)
- **Decision:** A presentation file may be no larger than 50 MB. Enforce the ceiling when creating an upload session and again during completion; storage authorization and backend verification must not provide a bypass.
- **Context / Problem:** QA-002 found no size ceiling and full-object buffering during completion, allowing oversized requests to consume backend resources.
- **Rationale:** A clear product ceiling bounds storage and verification work while allowing the intended presentation workflow.
- **Consequences & Implementation Implications:** Use one documented byte conversion consistently across request validation, storage authorization, and completion; confirm the conversion convention if the UI/provider requires a byte value; validate before issuing storage authorization and validate actual stored bytes at completion before commit. Ensure retry/replay, CR uploads, and provider-signed TUS paths cannot bypass either check. No application code was changed by recording this decision.
- **Related Tasks / Docs:** `REM-001`, `REM-002`; `backend/src/routes/uploads.routes.js`; upload verification tests.
- **Decision Date:** 2026-12-05.

### `DEC-021` — Manual Backup Verification Before Destructive Reset (`APPROVED`)
- **Decision:** Backup verification is a manual operator procedure. Before destructive execution, an operator must verify backup existence and record evidence including backup reference, timestamp, scope, and restore-readiness evidence. Do not claim the current free-text `backup_reference` performs automated verification. Do not add a backup-provider integration without further Project Owner approval.
- **Context / Problem:** QA-002 found the existing API accepts a free-text reference and records an attestation without confirming backup existence or restorability.
- **Rationale:** The Project Owner chose a human-verified control without authorizing a provider integration.
- **Consequences & Implementation Implications:** Document a repeatable pre-execution procedure and determine how evidence is captured and checked before the destructive boundary. Exact technical fields/UI/storage changes remain in the remediation task and must not be inferred beyond this decision.
- **Related Tasks / Docs:** `REM-006`, `REM-007`; `adminReset.routes.js`, `resetExecution.service.js`, release checklist and reset procedure.
- **Decision Date:** 2026-12-05.

### `DEC-022` — Distributed Abuse Controls Required (`APPROVED` direction)
- **Decision:** Prepare and implement appropriate server-side abuse controls covering shared campus NAT, per-student limits, login attempts, upload-session creation, heartbeat, completion, global pending sessions, and concurrent uploads. They must work across multiple backend instances/distributed deployment. Numeric targets are recorded under `DEC-023`.
- **Context / Problem:** QA-001/QA-002 found documented rate limits/session caps absent from the backend.
- **Rationale:** Server-side controls are required to resist credential guessing and resource exhaustion; shared campus NAT and horizontal scaling make simplistic in-memory/IP-only counters unsuitable.
- **Consequences & Implementation Implications:** All students share the Smart Board hotspot and may appear under one NAT public IP; public IP must not be the primary student identity or upload quota key. Use roll number/resolved student ID for student upload quotas, validated upload session ID for heartbeat/completion, and IP only for generous secondary abuse controls. Use PostgreSQL-backed distributed atomic enforcement; do not use process-local or unbounded counters. Provisional numeric targets and the mandatory staging gate are specified by `DEC-023`.
- **Related Tasks / Docs:** `REM-003`, `REM-004`, `REM-005`; `backend/src/routes/auth.routes.js`, `uploads.routes.js`, backend middleware/config; `TESTING_STRATEGY.md`.
- **Decision Date:** 2026-12-05.

### `DEC-023` — Provisional Distributed Rate-Limit Configuration Targets (`PROVISIONALLY APPROVED`)
- **Decision:** The Project Owner provisionally approves these initial configuration targets for a portal of approximately 40 peak members: failed management login 5/account/15 minutes; login secondary IP 120/IP/15 minutes; session creation 5/student/10 minutes; session-creation IP burst 120/IP/minute; pending sessions 2/student and 100 global; concurrent uploads 2/student and 50 global; heartbeat 1/session/10 seconds and secondary IP 600/IP/minute; completion attempts 3/session/10 minutes and 10/student/10 minutes; global completion verification maximum 10 workers, subject to staging validation.
- **Context / Problem:** Students share one Smart Board hotspot/NAT address. Prior 60-device analysis showed an IP-primary policy could block legitimate students, and verification/storage capacity is not yet measured.
- **Rationale:** Student/session/global keys isolate independent quotas while generous IP controls provide a secondary abuse boundary. A lower initial worker cap constrains verification load pending measurement.
- **Consequences & Implementation Implications:** These are provisional configuration targets, not proven capacity limits or production settings. PostgreSQL-backed atomic enforcement must work across instances; no in-memory or unbounded counters. Production deployment remains blocked until the staging plan in `REM-003_RATE_LIMIT_TECHNICAL_ASSESSMENT.md` passes. Queue saturation must use bounded queuing or retryable backpressure without losing or prematurely completing a session. The 50 MB upload limit (`DEC-020`) and manual backup verification (`DEC-021`) remain unchanged. Staging must validate 40-member peak and 60-device hotspot stress, session accounting, 50 MB verification, queue behavior, DB recovery, and multi-instance enforcement.
- **Related Tasks / Docs:** `REM-003`, `REM-004`, `REM-005`, `REM-016`; `REM-003_RATE_LIMIT_TECHNICAL_ASSESSMENT.md`; `TESTING_STRATEGY.md`; release checklist.
- **Decision Date:** 2026-12-05 (provisional).

---

## 5. Unresolved Decisions Register (`NEEDS OWNER DECISION` / `PROPOSED`)

| Decision ID | Open Question / Proposal | Status | Options / Context | Related Tasks / Docs |
|---|---|---|---|---|
| `DEC-015` | **Recoverable presentations endpoints (`GET /management/presentations/recoverable`, `POST /management/presentations/:versionId/restore`)** | `NEEDS OWNER DECISION` | `management-portal/src/lib/api.ts:478-500` calls both endpoints, but neither is mounted in `backend/src/app.js`. **Options:** (A) Implement the missing backend routes, or (B) Remove the unused frontend API client methods. | `project-management/API_CONTRACTS.md` §H |
| `DEC-016` | **Lost-idempotency-key / new-session behavior for `awaiting_confirmation` uploads** | `NEEDS OWNER DECISION` | `Q2` requires retrying with the same idempotency key, and `002` retains `awaiting_confirmation` for 7 days. Behavior when a student loses the original `idempotency_key` / `upload_session_secret` and starts a new upload session for the same slot remains undecided. | `docs/DB_Architecture.md` §2.1, §9.2–9.4 |
| `DEC-017` | **Teachmint X Smart Board hardware & `PDF_PREVIEW` feasibility (`U3`, `U4`)** | `NEEDS OWNER DECISION` | Physical Teachmint X + Chrome version (`U3`) and inline `NATIVE_PDF` / `DOWNLOAD_FALLBACK` behavior (`U4`) must be tested on classroom hardware before deciding whether server-side PPT/PPTX-to-PDF conversion (`PDF_PREVIEW`) is needed. | `student-portal/FIELD_VALIDATION.md`, `REL-001` |
| `DEC-018` | System Reset | CLOSED | Excluded from Admin routes and APIs by owner. | docs/FEATURES.md |
| `DEC-019` | **Proposed 3-agent role assignments (`Antigravity`, `OpenCode`, `Cursor`)** | `PROPOSED` | Initial role mapping in `project-management/TEAM_ROLES.md` awaiting Project Owner confirmation or reassignment. | `project-management/TEAM_ROLES.md` |

---

## 6. Decision Change and Supersession Protocol

1. **Identify trigger:** A requirement, security finding, or integration discrepancy requires a new decision or change to an existing `APPROVED` decision.
2. **Propose:** The discovering agent adds or updates an entry as `PROPOSED` or `NEEDS OWNER DECISION` with options, trade-offs, and affected files/tasks—without implementing the change prematurely.
3. **Owner review:** The **Project Owner** approves, rejects, or defers the decision.
4. **Supersede cleanly:** If an existing `APPROVED` decision is replaced, mark the old entry `SUPERSEDED` (linking the new `DEC-xxx` ID) and record the new `APPROVED` entry with the decision date. Never delete historical decisions.
5. **Propagate:** Update affected `project-management/` docs (`TASK_BOARD.md`, `API_CONTRACTS.md`, `ARCHITECTURE.md`) and `docs/` as directed.

---

## 7. Rules for Agents

- **Respect `APPROVED` decisions:** Never override or work around an `APPROVED` decision without explicit Project Owner approval.
- **Stop on `NEEDS OWNER DECISION`:** Do not guess or pick an option on behalf of the Project Owner (e.g., do not unilaterally implement or delete recoverable-presentation endpoints for `DEC-015`).
- **Do not promote recommendations:** Audit suggestions (such as those in `docs/audit/frontend-audit.md`) are not `APPROVED` architectural decisions until scheduled or approved by the Project Owner.
- **Record dates honestly:** Only record a decision date when verified in repository records; otherwise mark `Unknown`.
