# REM-003 — Hotspot-Aware Rate-Limit Technical Assessment

**Date:** 2026-12-05  
**Status:** `DEC-023` provisionally approved as configuration targets for staging; staging validation is mandatory and production deployment remains blocked. These are not proven capacity limits or production settings.  
**Authoring assignment:** Codex, as explicitly requested by the Project Owner. This does not approve the wider role assignments in `DEC-019`.

## Recommendation

Use PostgreSQL as the authoritative distributed enforcement point for upload reservations, session state, per-roll pending counts, and global capacity. Key student quotas by the normalized roll number resolved to the existing student ID, never by public IP. Key heartbeat and completion throttles by the upload session ID, after validating its session secret, ownership, and state. Retain generous IP limits only as a secondary flood-control layer. Keep login controls separate from student upload controls.

The Project Owner provisionally approved the numerical configuration targets below for a portal with approximately 40 peak members. Approval is provisional: staging validation must pass before production deployment, and actual provider/host capacity is unverified. The earlier 60-device same-IP burst remains a stress case. No rate limits, database changes, or migration were implemented in this assessment.

## Scope and source observations

- Student uploads are public and use an asserted `roll_number`; session creation resolves it to `students.id` and stores that `student_id` (`backend/src/routes/uploads.routes.js`, session creation around lines 113–181 and session insert around lines 209–230). There is no student credential proving the caller owns that roll number (`DEC-001`).
- Session creation uses a random session UUID and returns a session secret; the database stores a hash of the secret. TUS authorization is issued for the reserved opaque object (`uploads.routes.js` around lines 198–289).
- Heartbeat and completion require the session ID plus `X-Upload-Session-Secret`; heartbeat calls `record_upload_heartbeat`, which validates secret, authorization, active state, and expiry under a row lock (`uploads.routes.js` around lines 301–342; migration 006 around lines 1087–1147). Completion checks the secret and session state before verification (`uploads.routes.js` around lines 348–399).
- Existing DB functions already centralize session lifecycle rules, and `withServiceRoleTx` provides a PostgreSQL transaction under `service_role`. PostgreSQL therefore provides a natural cross-instance authority for reservation and state-bound counters.
- Management login is a distinct authenticated-user flow through Supabase Auth (`backend/src/routes/auth.routes.js` around lines 30–47); it is not the authentication path for public student uploads.
- `DEC-001` approves passwordless public roll-number selection and accepts impersonation risk. Roll-number quotas isolate normal students' counters, but cannot cryptographically distinguish a student from someone asserting that student's roll number.

## Previous proposal

The earlier REM-003 proposal in `CLASSORA_REMEDIATION_PLAN.md` suggested:

| Dimension | Previous proposal |
|---|---|
| Failed login | 5/account/15 min; 30/source IP/15 min |
| Session creation | 5/student/10 min; 60/source IP/10 min |
| Pending sessions | 2/student; 250 global |
| Concurrent uploads | 2/student; 100 global |
| Heartbeat | 1/session/10 sec; 120/source IP/min |
| Completion | 3/session/10 min; 10/student/10 min |
| Distributed design | Shared atomic counter store or PostgreSQL reservation/counter logic; avoid process-local counters |

The source-IP ceilings were not sized for the confirmed hotspot. A 60-device creation burst could reach the former IP ceiling, and a burst of 60 heartbeats would consume half the per-minute IP budget before retries or unrelated devices. Those IP thresholds are superseded by the prior hotspot-aware proposal in this assessment; they were never approved or implemented. The prior hotspot-aware values are also superseded by the 40-member proposals below and remain historical only.

## Provisional configuration targets

All figures are provisionally approved configuration targets and require staging validation. They are not proven capacity limits or production-ready settings. IP address is a secondary key only. For upload endpoints, apply IP buckets as flood protection, not as a substitute for per-student, per-session, or global limits.

| Operation / dimension | Proposed threshold | Primary key and behavior |
|---|---:|---|
| Failed management login | 5 failures/account/15 min; secondary IP bucket 120/IP/15 min | Account bucket is primary for guessing resistance. IP is secondary and generous for shared NAT. Return generic auth errors and avoid account enumeration. Separate from public student uploads. |
| Public upload-session creation | 5 reservations/student/10 min; secondary IP burst 120/min | Resolve roll number to database `student_id`; per-student quota key is the ID. IP only constrains aggregate burst; global capacity is separate. |
| Pending sessions per student | 2/student | Count states defined in “Pending-session accounting” below for resolved student ID. Independent of IP. |
| Global pending sessions | 100 | Count the same eligible pending states across all callers/instances. At 40 students × 2 sessions, 80 are occupied, leaving 20; accounting excludes awaiting-confirmation rows after their seven-day deadline even if historical rows remain. |
| Concurrent active TUS uploads | 2/student; 50 global | Count only active TUS reservation/transfer states as defined below. At 40 peak users with one upload each, uses 40/50 (10 slots, 25% headroom); 40 users requesting two each means 80 demand and 30 must wait/retry. In the 60-device stress burst, 10 must wait/retry. |
| Heartbeat | 1/session/10 sec; secondary IP bucket 600/min | Validate session UUID, session secret, active state, expiry and associated student before charging session bucket. At 15-second cadence: ~160/min for 40 and ~240/min for 60. |
| Completion attempts | 3/session/10 min; 10/student/10 min | Validate session secret, associated `student_id`, and eligible state before charging. Independent global verification worker capacity. |
| Concurrent completion verification | Maximum 10 workers initially | Provisional cap only. Not safe to claim until bounded-memory verification is implemented and staging measures memory and latency. |

The 100 pending, 50 active, and 10 verification values are provisional targets, not measured capacity limits. Forty active uploaders fit under the 50-upload cap if each has one upload; two per student creates demand of 80, so 30 will wait/retry. For 40 files each at 50 MB, upload payload can reach 2 GB. Validate peak member composition, retry behavior, and hosting/storage limits in staging before production.

### Pending-session accounting

Use database state and timestamps, not process memory, for all counts:

- **Per-student pending (maximum 2):** Count `started`, `uploading`, and `completing` sessions for the resolved `student_id` while `session_expires_at > now()`. Also count `awaiting_confirmation` for that student only while `confirmation_expires_at > now()`.
- **Global pending (maximum 100):** Use the same state and expiry predicate across all students and management actors. Exclude `completed`, `expired`, `failed`, and `cancelled`. An `awaiting_confirmation` row stops consuming quota after its seven-day confirmation deadline even if retained as historical data pending cleanup.
- **Active TUS uploads (maximum 2/student, 50 global):** Count only `started` and `uploading` sessions whose `session_expires_at` is still in the future. `completing` consumes verification-worker capacity instead. `awaiting_confirmation` is not an active TUS upload and never consumes active-upload capacity; it remains unsubmitted and can be confirmed only by retrying with the same idempotency key (`DEC-004`).
- **Verification workers (maximum 10):** Count in-flight completion verification, including a session being retried from `awaiting_confirmation` after a worker permit is acquired. Acquire capacity before downloading/reading the stored object; release it on all success/error paths. Keep DB commit atomic after verification.

These predicates prevent seven-day retained records from consuming active-upload capacity or pending quota indefinitely. However, source inspection found the `mark_upload_expired` database function but no backend scheduler/worker invocation that sweeps expired/stalled sessions. Therefore transition, object cleanup, and capacity reconciliation for stale `started`/`uploading`/`awaiting_confirmation` sessions remain an implementation dependency. The timestamp predicate gives a bounded quota definition, but it does not itself perform state transition or storage cleanup. Add explicit expiry/reconciliation behavior and test it before treating these limits as release-ready; do not change the seven-day retention or same-key confirmation rule.

### Capacity assessment: 10 verification workers and 50 MB files

Ten simultaneous 50 MB objects imply at least approximately 500 MB of file payload held during verification (about 500 MB decimal, or roughly 477 MiB), before Node.js, SDK, HTTP, database, and other request memory. The current completion route downloads the entire object and calls `arrayBuffer()` before making a `Buffer` (`uploads.routes.js` around lines 420–433); it has no worker semaphore in the inspected implementation. The 50 MB ceiling is approved but not yet implemented, and REM-002 bounded/streamed verification remains open. Therefore **10 workers cannot currently be called safe**. Treat 10 as a provisional configuration target only after REM-001 and REM-002; measure peak RSS and headroom under mixed 50 MB PDF/PPT/PPTX verification and concurrent normal API traffic. If that fails, lower the worker count or use bounded streaming/isolated workers before production.

When all 40 peak members complete together, 10 workers process up to 10 at once. Recommended implementation: keep a bounded FIFO queue of up to 30 waiting requests so the first 40-request burst can be admitted. Keep queue entries lightweight; do not download or buffer objects until a worker permit is acquired. Deduplicate queued/in-flight work by session ID. Requests beyond the bounded queue receive a retryable `503` (or documented capacity response) with `Retry-After`, before any session transition or object download; clients retry with jitter using the same session ID and secret. Queue overflow must not change a session into failed/completed or lose its retry eligibility. Queue depth 30 is a staging target, not a separately approved production capacity value. Preserve idempotent completed-session behavior and atomic database commit.

### Capacity assessment: 100 pending sessions

At 40 peak members and 2 pending sessions per student, the theoretical maximum for those users is 80, leaving 20 global slots (25% above that 80-session envelope). If only one upload per member is pending, 60 slots remain. Abandoned started/uploading sessions remain counted until expiry/cancellation/cleanup; `awaiting_confirmation` counts toward pending quota only until its seven-day confirmation deadline, but never consumes active-upload capacity. This bounds quota occupancy, but the absent expiry/sweeper invocation means stale database state and storage cleanup still require implementation and staging verification. Same-key recovery under `DEC-004` remains mandatory; the unresolved lost-key case (`DEC-016`) is not changed by this accounting rule.

## Hotspot and identity impact

- All student devices may share one public IP. A restrictive IP-only quota would punish unrelated students; therefore IP buckets allow the expected 60-device burst and cannot be the primary upload quota.
- Each ordinary student's reservations are charged to their own resolved student ID. One student's normal activity does not consume another student's per-student quota.
- Because the portal is passwordless, a malicious caller can assert a different student's roll number. The backend will then charge the asserted student's quota. No rate-limit key can establish the caller's true identity under `DEC-001`; preventing deliberate quota exhaustion of another roll requires changing the approved identity model or adding a separate owner-approved proof. This is the accepted impersonation risk, not something this design can eliminate.
- An attacker cycling roll numbers remains constrained by generous source-IP secondary limits and global pending/concurrency capacity. Those limits contain total impact but cannot selectively distinguish the attacker from students behind the same hotspot.
- Login limiting is scoped separately to management accounts. Student upload traffic does not consume account-login quotas; a single generously sized IP bucket may still affect a management login sharing the hotspot, which is why account-specific enforcement is primary and IP thresholds are high.

## Distributed atomic design proposal

### PostgreSQL as the authority

Use PostgreSQL transactions for decisions that must not race across backend instances:

1. Normalize and resolve the roll number to `student_id` (the quota identity used by the system). Do not use the client-supplied string as a trusted identity without checking the student is active.
2. Within one transaction, serialize reservations for that student (for example by locking a stable student row or a transaction-scoped advisory lock), check that student's pending and active counts, and atomically reserve the global capacity before inserting the session/storage reservation. Roll back all reservations if any limit rejects.
3. Use atomic time-window counter updates for per-student and secondary-IP request limits. The counter operation must return an explicit allowed/denied result in the same transaction as the reservation. Do not read-then-increment without serialization.
4. For heartbeat/completion, first validate session ID, secret hash, owner association, status, and expiry. Then atomically charge session and student counters. Completion must also acquire global verification capacity and release it in a guaranteed cleanup path.
5. Reconcile counters from authoritative session rows or use state transitions as the capacity source of truth so crashes do not leak permits indefinitely. Session expiry/cancellation/completion must have defined release semantics.

The current schema does not establish general rate-window counters, and existing DB functions do not enforce the proposed hotspot-aware thresholds. This design may require new counter/capacity tables or database functions. Any schema change needs a separately reviewed new migration, RLS/privilege lockdown review, and test-database verification; do not edit applied migrations 001–011.

### Secondary IP counters

Store IP buckets in the same shared PostgreSQL authority as student/session/global counters. Do not store counters in Node process memory. Minimize retention and avoid logging raw IP addresses in activity logs; use a short-lived keyed hash or an approved privacy-preserving key if implementation needs IP bucketing. `trust proxy` behavior must be explicitly configured to avoid spoofable forwarded IP headers.

## Failure behavior

- **PostgreSQL unavailable:** Because PostgreSQL is authoritative for limits and upload state, fail closed for session creation, heartbeat state mutation, completion, and any request whose quota/ownership/state cannot be checked. Return retriable 503; do not issue TUS authorization without a committed reservation/limit decision. Do not fall back to process-local counters.
- **Rate/capacity write failure:** Treat a failed atomic PostgreSQL counter/capacity operation as denied/retryable. Do not allow a request because a counter operation timed out or returned an ambiguous result. Retry only with idempotency and session-state checks.
- **Secondary-IP limiting:** Store IP buckets in PostgreSQL too, so there is no separate counter service with an independent availability mode. A future separate counter service requires owner review and must not bypass authoritative student/session/global caps.
- **PostgreSQL counter/capacity inconsistency:** Reject new reservations temporarily, emit a safe operational signal, and reconcile against authoritative upload-session states. Never repair by silently increasing capacity or deleting active sessions.
- **Limiter restart or multiple instances:** No reset in effective limits; counters and capacity state live in shared storage with expiry/reconciliation semantics.
- **External TUS provider unavailable:** Existing backend/provider error behavior applies; do not consume or leak capacity permanently. Reservation failure and authorization failure paths must release or expire the reservation safely.

## Scenario test design

| Scenario | Expected result / applicable limit | Legitimate users blocked? | Recovery |
|---|---|---|---|
| 60 students behind one public IP create sessions at approximately the same time | All 60 pass the 120/min burst IP bucket if each roll has capacity. Global pending 100 can admit all reservations if initially below capacity; global active uploads cap at 50, so at most 50 start TUS concurrently and 10 wait/retry. | No IP-based blocking. Ten may be delayed by global active capacity; none should consume another student's per-student quota in ordinary use. | Admit as active slots free; if all slots are taken, bounded queue/retryable capacity response with `Retry-After`; preserve idempotency. |
| 60 students send heartbeats concurrently | 60 one-off heartbeats pass per-session 1/10 sec and the 600/min shared-IP bucket. | No under the proposed thresholds. Rapid repeats on one session are throttled without affecting other sessions. | Retry after guidance; invalid/expired sessions remain rejected. |
| Multiple students complete uploads simultaneously | Every request validates secret/owner/state; verification has 10 active workers. For 40 completions, 10 run and 30 wait/retry; for 60, 10 run and 50 wait/retry. | No IP-based blocking. Capacity increases latency; bounded-queue overflow can cause legitimate retryable rejections. | Bounded queue or retryable response before verification begins; clients retry with jitter and same session credentials. Never duplicate a verification for one session. |
| One student repeatedly creates sessions | Resolve the asserted roll to one student ID; cap at 5 attempts/10 min and at 2 pending sessions. IP secondary control also applies. | That student's further creates are rejected; other rolls remain eligible. | Retry after the rate window or after own pending session becomes terminal/eligible. |
| One student attempts to exceed their pending-session limit | The serialized DB reservation sees two pending sessions and rejects the next; concurrent requests cannot race past the per-student cap. Global pending 100 independently rejects reservations when full. | Only that student's excess reservation is blocked unless the global 100 cap is full, which can affect everyone. | Complete/cancel/expire an existing session; cleanup/reconciliation frees only eligible capacity according to approved lifecycle rules. |
| Malicious user repeatedly requests sessions for different roll numbers | Each request is charged to the asserted roll's bucket; secondary IP limit and global pending/concurrency capacity bound aggregate activity. | At sufficient malicious volume, shared-IP flood limit could affect legitimate hotspot users; generous burst/sustained thresholds reduce but cannot eliminate this risk. | `Retry-After`, monitor aggregate denials, expire/cancel abusive pending reservations; consider identity-model change if targeted roll exhaustion is unacceptable. |
| Multiple backend instances process requests simultaneously | PostgreSQL row/advisory locks and atomic counters serialize each relevant quota/capacity operation; all instances observe the same state. | No additional blocking beyond the approved thresholds/capacity; transaction contention may add latency. | Retry serialization/deadlock/transient errors safely; reconcile capacity after instance failure. Never fall back to per-process counters. |

## Staging validation plan (mandatory before production)

Before production release, test on isolated staging/test infrastructure:

- Simulate approximately 40 concurrent portal members, including realistic student and management activity; record whether all 40 are student uploaders or a mixed population.
- Route 40 simultaneous student devices through one public IP (Smart Board hotspot). Session creation must not be rejected by the secondary IP bucket when per-student/global limits permit it.
- Repeat with the 60-device shared-IP stress scenario. Per-student limits remain independent; global pending 100 can hold all 60 if capacity remains, while 50 active uploads start and excess requests are delayed/retried.
- Upload files near the approved 50 MB ceiling from multiple users; confirm enforcement at session creation and completion before verifying worker capacity.
- 60 authenticated sessions send simultaneous heartbeat requests and continue at 15-second intervals for at least 10 minutes; no unrelated session is throttled due to another session's activity.
- Exercise 40 and 60 concurrent upload/completion requests with files near 50 MB. Enforce 2/student and 50 global active uploads; verify at most 10 completions run concurrently; bounded queue depth 30 admits the first 40 work items and saturation is retryable without state corruption.
- One student cannot exceed 2 pending sessions under concurrent reservation requests; the per-student reservation count never exceeds the proposed threshold across multiple backend instances.
- Requests for different roll numbers do not increment the same per-student counter during legitimate operation. Separately demonstrate and document that roll-number impersonation can target another roll's quota under `DEC-001`.
- A single source IP can sustain the proposed hotspot load without exceeding the secondary IP buckets; burst and sustained IP limits, account limits, and `Retry-After` boundaries are tested independently.
- Verify the two-per-student and 100-global pending limits, including 81–100 eligible reservations and rejection of 101. Verify active-upload limits separately from pending limits.
- Exercise `awaiting_confirmation` through the seven-day retention boundary: it remains unsubmitted; only same-idempotency-key retry confirms it; it never counts as active TUS capacity; after expiry it no longer consumes quota even if the historical row awaits cleanup. Simulate abandoned sessions and cleanup/reconciliation across multiple days.
- At 10 concurrent verifications of 50 MB files, measure peak RSS, CPU, latency, and error rates. Do not treat 10 workers as safe until REM-001 and REM-002 are complete and measured memory headroom passes.
- Two or more backend instances share counter state; restart one instance during a test without resetting quotas or leaking global capacity.
- Inject PostgreSQL outage and recovery; verify fail-closed behavior, 503/retry responses, no TUS token without committed reservation, no process-local fallback, and capacity reconciliation after recovery.
- Saturate 10 workers and the bounded waiting queue; verify queue-full retry responses carry `Retry-After`, do not transition or lose sessions, same-session retries work, and commits remain atomic/idempotent.
- Record environment, synthetic data, exact commands, peak latency/error rates, memory, accepted/rejected counts, and results. No production load tests.

## Remaining Project Owner questions

1. Confirm whether the 40-member peak is 40 simultaneous student uploaders or includes CR/Admin users; workload composition changes capacity conclusions.
2. Confirm the operational status/cleanup process for expired and stalled sessions. The DB contains `mark_upload_expired`, but no scheduler/worker invocation was found; timestamp-based quota exclusion alone does not transition state or clean storage.
3. Confirm queue depth 30 and timeout/response behavior after staging latency measurements; queue depth is not part of the provisional threshold table.
4. The approved `DEC-001` passwordless model permits asserted-roll impersonation and targeted quota exhaustion. If unacceptable, a separate student proof/authentication decision is required.
5. Review any new PostgreSQL counter/capacity tables/functions and migration as a separate schema change before implementation; enforcement remains PostgreSQL-backed.
6. Confirm privacy/retention for short-lived IP abuse keys and trusted-proxy configuration.

## Approval boundary

This document records the Project Owner's provisional `DEC-023` approval; it does not certify staging validation or production readiness. It does not alter the 50 MB upload decision (`DEC-020`) or manual backup verification (`DEC-021`), authorize a provider integration, or permit production deployment. Production remains blocked until the staging plan passes and implementation dependencies are resolved.
