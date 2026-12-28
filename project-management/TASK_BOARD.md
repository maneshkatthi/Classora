# Classora — Task Board

> **Admin scope override** — [Four-card requirements](../docs/FEATURES.md#admin), [API restrictions](../docs/API_PLAN.md#admin-boundaries) and [implementation and acceptance plan](../docs/ROADMAP.md#admin-implementation-plan) supersede all conflicting Admin instructions below. Broader Admin features, APIs and release checks are historical only. No additional Admin feature is authorized.

This is the reconstructed task register. The previous file contained a task prompt rather than a board. Entries below are reconstructed from QA reports, the decision log, release checklist, and testing strategy; prior assignments and completion history were not available in the former file and are **unconfirmed**. Do not interpret this board as evidence that work or tests passed.

Role-based ownership in `TEAM_ROLES.md` remains proposed under `DEC-019`. REM-003 is explicitly assigned to Codex by the Project Owner's current instruction; other suggested roles below are not approved assignments.

## Active remediation plan

The detailed descriptions and acceptance/verification criteria are in [CLASSORA_REMEDIATION_PLAN.md](reviews/CLASSORA_REMEDIATION_PLAN.md).

| Task ID | Summary | Priority | Dependency / decision gate | Suggested agent (proposed) | Status |
|---|---|---:|---|---|---|
| REM-001 | Enforce 50 MB at reservation, Storage write, and completion | P0 | `DEC-020`; Migration 012 and TUS verification | Backend / Platform | Implementation added; tests and Migration 012 verification pending |
| REM-002 | Stream completion verification with bounded memory | P0 | REM-001; Supabase stream behavior | Backend / Storage | Implementation and focused tests added; execution/integration verification pending |
| REM-003 | Propose distributed abuse thresholds | P0 | `DEC-022`; thresholds staged under provisional `DEC-023` | Codex (explicitly requested for this proposal) | Provisional targets recorded; staging validation pending |
| REM-004 | Implement distributed rate limits | P0 | REM-003; PostgreSQL atomic design; staging only | Backend / Platform | Not started; production blocked on REM-017 |
| REM-005 | Enforce per-student/global session and concurrency caps | P0 | REM-001, REM-003, REM-004; lifecycle reconciliation | Backend / Database | Not started; production blocked on REM-017 |
| REM-006 | Publish manual backup verification procedure | P0 | `DEC-021` approved | Security / Operations documentation | Planned; not started |
| REM-007 | Admin reset safeguards | — | Reset excluded | — | Superseded |
| REM-008 | Verify migrations 010–012 and privileges | P0 | Isolated test target; verify presentation size trigger | Database / Security | Planned; 010–012 pending, migration 012 unapplied |
| REM-009 | Validate production env and database TLS | P0 | Deployment/provider details | Platform / Operations | Planned; deployment unverified |
| REM-010 | Decide missing recoverable-presentation routes | P1 | `DEC-015` owner decision | Project Owner; implementation roles proposed | Awaiting owner decision |
| REM-011 | Correct API contracts and documentation | P1 | REM-010 for recovery routes | API documentation coordinator | Planned; not started |
| REM-012 | Align native PDF preview-status semantics | P2 | Select consistent API meaning | Backend / API contract | Planned; semantics not selected |
| REM-013 | Resolve viewer fallback order | P1 | Owner decision; `DEC-008`, `DEC-017` | Project Owner | Awaiting decision / field evidence |
| REM-014 | Reset API and UI scope | — | DEC-018 | Documentation | Excluded by owner |
| REM-015 | Verify PDF preview status and viewer readiness | P1 | `DEC-017`; hardware field test | Frontend / Integration | Planned; verification pending |
| REM-016 | Add bounded completion verification workers and backpressure | P0 | REM-001, REM-002, REM-004/005 | Backend / Storage | Not started; 10 workers provisional, staging required |
| REM-017 | Validate rate limits and capacity in staging | P0 | REM-001/002/004/005/016 | QA / Integration | Not started; mandatory production gate |

## Reconstructed project tracker items

The status below is transcribed from the named source documents as of their recorded content; task history, owner assignment, and later changes are unconfirmed. “Open (source)” is not a fresh verification.

| Existing ID / item | Summary | Documentary status | Source / notes |
|---|---|---|---|
| BE-001 | Backend route/service and integration verification | Pending in release checklist | `RELEASE_CHECKLIST.md` §2, §8; exact owner/progress unconfirmed |
| DB-001 | Migrations 001–011 and privilege lockdown verification | Partial; 001–009 audited, 010–011 pending | `RELEASE_CHECKLIST.md` §2–4; latest target state unconfirmed |
| FE-M-001 | Exclude reset and all legacy Admin screens and routes | Planned | DEC-018 |
| FE-M-002 | Single four-card Admin page and role isolation | Planned | Verify UI and APIs |
| FE-M-003 | Management upload workflow | Open in release checklist | Prior scope/progress unconfirmed |
| FE-M-004 | Frontend automated test tooling | Missing per testing strategy | Not implemented per recorded strategy; current state unverified |
| FE-S-001 | Student dashboard polling/skeleton behavior | Open (P1) in release checklist | Prior scope/progress unconfirmed |
| FE-S-002 | Shared modal accessibility/focus behavior | Open in release checklist | Prior scope/progress unconfirmed |
| FE-S-003 | Table semantics/accessibility | Listed in release checklist | Exact completion status unconfirmed |
| FE-S-004 | Linting and CI | Missing per testing strategy | Current workflow state unverified |
| QA-001 | API and architecture review | Report exists | See `reviews/QA-001_API_ARCHITECTURE_REVIEW.md`; follow-ups in REM-010–014 |
| QA-002 | Security and release readiness review | Report exists | See `reviews/QA-002_SECURITY_RELEASE_REVIEW.md`; follow-ups in REM-001–009 |
| REL-001 | Teachmint X / Chrome field validation | Blocked (hardware needed) in release checklist | `RELEASE_CHECKLIST.md` §6; current hardware access unconfirmed |
| REL-002 | Release readiness and owner sign-off | Pending gates in release checklist | Release checklist §8–10; no release approval recorded here |

## Open owner decisions

| Decision | Current status | Board handling |
|---|---|---|
| DEC-015 — Recoverable-presentation endpoints | NEEDS OWNER DECISION | REM-010; do not implement either direction until chosen |
| DEC-016 — Lost idempotency key / `awaiting_confirmation` | NEEDS OWNER DECISION | Preserve current state; implementation policy remains open |
| DEC-017 — Teachmint X and PDF preview necessity | NEEDS OWNER DECISION | REM-015; await field evidence and owner direction |
| DEC-018 — Reset UI | EXCLUDED | Owner restricted Admin to four operations |
| DEC-019 — Agent role structure | PROPOSED | All suggested roles remain unassigned/proposed |
| DEC-023 — Numeric abuse thresholds | PROVISIONALLY APPROVED | Targets approved for staging only; REM-017 must pass before production; unresolved cleanup/queue operational details remain |

## Board update rules

- Update status only with evidence; record exact verification environment and commands for tests.
- Preserve unresolved decision states until an explicit Project Owner decision is recorded.
- Do not infer an owner from the suggested-agent column or `TEAM_ROLES.md`.
- Do not run production destructive operations or reset tests against production.
