# Classora — Codex Frontend Remediation Plan Review

**Date:** 2026-12-07  
**Role:** Codex — Frontend Engineer  
**Scope:** Student Portal and Management Portal planning only  
**Restrictions observed:** No React, CSS, API client, type, backend, migration, dependency, deployment, or production files were changed. This document is the only file created for this review.

## 1. Executive summary

The previous frontend audit remains directionally useful, but several findings are stale because the current source has since added Admin Reset API methods, reset status/preview/execute wiring, `WIPE_COMPLETED` filtering, and corrected HTML titles. Those items should not be reimplemented as if they were absent.

The active frontend risks are:

- The Admin dashboard and Admin System page still contain unconditional “API unavailable” / “endpoint not mounted” copy even though the current API client and backend routes exist.
- Student dashboard background polling still clears the subject list and has no refresh-specific loading state or overlap cancellation.
- CR presentation and topic uploads still use one-shot manual TUS requests without chunking, retry, heartbeat, cancel, or central 401/error handling.
- Dialogs still lack initial focus, focus trapping, and focus restoration.
- There is still no frontend test runner or automated portal coverage.
- ZIP polling is now 800 ms, ignores persistent errors, and has no retry/backoff or visibility handling.
- API requests still put `Content-Type: application/json` on GETs and have no general timeout policy.

The Project Owner’s decisions are incorporated: passwordless student deletion remains; Microsoft Office Online Viewer remains the approved PPT/PPTX viewer; all CRs may manage all subjects; ZIP exports remain background jobs; the 50 MB presentation ceiling and bounded verification remain. No frontend task below should add password/PIN authentication, narrow CR subject access, replace Office Viewer, reduce the file ceiling, or invent a general upload worker queue.

## 2. Source verification and finding disposition

The audit was checked against the current portal source, API clients/types, mounted route names in the existing documentation, and the current upload/reset/ZIP implementations. No browser or live API session was run for this planning review.

| Audit finding | Current disposition | Evidence and planning consequence |
|---|---|---|
| F-01 Reset UI hard-disabled | **Outdated / substantially fixed** | `AdminSystemResetPage.tsx` now derives capability from `getAdminResetStatus`, maps `submissions`, `topic-allocations`, `subjects`, and `full-wipe`, and opens `ResetConfirmationModal`. `api.ts` has preview, execute, operation-detail, and retry-storage methods. The modal sends preview ID, password, destructive secret, confirmation phrase, backup reference, and `Idempotency-Key`. Remaining work is test/accessibility/integration verification, not rebuilding the missing client. |
| F-02 Admin dashboard says APIs are unavailable | **Genuine, Medium/P1** | `AdminDashboardPage.tsx` still renders `API unavailable`, an unmounted activity-log message, and `Not reported` for storage/uploads. The current client has `getAdminActivityLogs` and `getAdminHealth`; the page should fetch and render them with partial-failure states. |
| F-03 No frontend tests/tooling | **Genuine, High/P1** | Both portal `package.json` files still have only `dev`, `build`, `preview`, and `typecheck`; no frontend test files or test script were found. This blocks safe changes to reset, uploads, role routing, and ZIP UX. |
| F-04 Student poll replaces rows with skeletons | **Genuine, Medium/P1** | `student-portal/src/pages/DashboardPage.tsx` calls `setLoading(true)` for every 25-second refresh, renders skeletons instead of existing rows, and interval refreshes do not pass/cancel an `AbortSignal`. |
| F-05 Admin System fallback copy contradicts live calls | **Genuine, Medium/P1** | `AdminSystemPage.tsx` calls settings, admin health, and activity-log APIs but retains “not mounted” branches and copy. A genuine 404 should be distinguished from transient/network failure; current deployment/API availability must remain observable. |
| F-06 Last successful reset uses wrong action | **Outdated / fixed** | Current `AdminSystemResetPage.tsx` filters `WIPE_COMPLETED`, matching the backend reset service. Keep a regression test for this contract. |
| F-07 CR/topic uploads lack reliable TUS lifecycle | **Genuine, High/P1** | `CrUploadModal.tsx` and `TopicUploadModal.tsx` manually POST a TUS resource and PATCH the whole file once, then call completion with raw `fetch`. They lack resumable chunks, retry, heartbeat, progress, cancel, and central 401/error mapping. The Student `uploadManager.ts` is the reference implementation. |
| F-08 Modal focus management missing | **Genuine, Medium/P1** | `ConfirmDialog`, reset, upload, topic, ZIP, drawer, and other dialogs provide `role="dialog"`/Escape in places, but no shared focus trap, initial focus, background inerting, or focus restoration. |
| F-09 Context/provider instability | **Still present, Medium/P2** | `ManagementDataContext.tsx` passes an inline provider value and callback dependencies include mutable arrays. Profile before/after; do not refactor without regression tests for roster, subjects, readiness, and dashboard consumers. |
| F-10 N+1 dashboard requests | **Still present, Medium/P2** | Student dashboard requests presentations per subject; Management readiness/topic pages request per subject. Frontend-only concurrency limiting is possible, but aggregate endpoints require Antigravity agreement. |
| F-11 Table semantics | **Still present, Medium/P2** | Main tables lack captions and `scope="col"`; sort/filter state is not consistently announced. Mobile card alternatives are a strength to preserve. |
| F-12 GET headers/timeouts | **Still present, Medium/P2** | Both API helpers always set JSON `Content-Type`, including GETs, and have no default timeout. Direct upload completion calls also have no timeout. |
| F-13 Duplicate primitives/dead navbar | **Still present, Medium/P2** | Portal UI primitives remain duplicated; Student and Management `Button` implementations differ; the unused `LiquidGlassNavbar.tsx` remains. Shared-package extraction is architectural and should be staged after behavior fixes. |
| F-14 Admin spacing/bottom-nav padding | **Still present, Low/P2** | Reset/log pages use different top/bottom spacing from other Admin pages while the mobile bottom nav is fixed. Verify at the existing 320–1440 px checkpoints. |
| F-15 Topic failures shown as none | **Genuine, Medium/P2** | `TopicsPage.tsx` converts every non-404 failure to `null`, indistinguishable from no published allocation. Preserve 404-as-empty and surface other failures with retry. |
| F-16 Non-Admin routes silently redirect | **Genuine, Low/P2** | `App.tsx` only registers Admin routes for Admins and falls through to `/`; backend authorization is intact, but a CR receives no explanation for a bookmarked Admin URL. |
| F-17 Session expiry/upload 401 UX | **Genuine, Medium/P2** | Central Management `request` clears tokens on 401, but raw fetches in CR/topic uploads bypass that handler. There is no idle warning or draft-preservation policy. Do not change the token model without owner/backend agreement. |
| F-18 Hardcoded CR greeting | **Still present, Low/P3** | Management dashboard greeting remains fixed text rather than time/name-aware copy. |
| F-19 Activity pagination skeleton flash | **Still present, Low/P3** | Activity-log page uses the same loading state for initial load and page/filter fetches. Keep existing rows while fetching. |
| F-20 Configuration history query is broad | **Partially fixed / verify** | `AdminSystemPage.tsx` now filters returned items to global pause/maintenance actions, but still requests an unfiltered eight-item page. If relevant events fall outside that page, history can remain incomplete; either use established backend filters or rename the section. |
| F-21 ZIP polling | **Genuine, Medium/P2** | `ZipExportModal.tsx` polls every 800 ms, ignores all poll errors, has no backoff/failure threshold/visibility pause, and has no explicit retry action for a failed job. It does handle queued/running/ready/failed/expired display and auto-download. |
| F-22 HTML metadata/title | **Partially outdated, Low/P3** | Current titles use valid em dashes. Management still has no favicon or description metadata; add only as polish. |
| F-23 Error boundary | **Still present, Low/P3** | No React error boundary is present in either `App.tsx`. |
| F-24 Lint/format/CI | **Still present, Low/P3** | No portal lint, formatter, test, or CI scripts/configuration are present. |

### Decisions that close or constrain audit questions

- Student deletion remains roll-number based. No password, PIN, or new student-auth UI is planned; retain clear confirmation and backend ownership checks.
- Microsoft Office Online Viewer remains the approved PPT/PPTX path. Frontend work should document the existing `OFFICE_VIEWER`/signed-URL behavior and validate classroom usability; it should not replace the viewer.
- All CRs may manage all subjects. Do not add subject ownership filters to CR pages or clients.
- ZIP processing is background. The frontend must consume the established job lifecycle and must not assume synchronous completion.

## 3. Recommended remediation sequence

1. **FE-PLAN-001 — Establish frontend test foundation and contract fixtures (P1).** Add the agreed test tooling only after approval; cover API client envelopes/errors, reset state transitions, upload state transitions, ZIP states, and role routing. This is a prerequisite for safely enabling or refactoring high-risk flows.
2. **FE-PLAN-002 — Verify and harden Admin Reset integration (P0/P1).** The implementation exists; add tests and an integration checklist for status, preview expiry, blocker display, manual backup attestation, confirmation phrase, idempotency, HTTP 207/interrupted handling, retry-storage, and 401/403 behavior. Do not enable production execution without backend/staging sign-off.
3. **FE-PLAN-003 — Remove stale Admin capability claims (P1).** Replace dashboard/System “not mounted” text with live data, neutral error states, retry, and request references. Use only existing client methods and response shapes.
4. **FE-PLAN-004 — Make Student refresh non-disruptive (P1).** Separate initial loading from background refresh, abort/serialize polls, pause hidden-tab polling, and show a small refresh/error indicator.
5. **FE-PLAN-005 — Unify Management TUS uploads (P1).** Reuse the Student upload lifecycle or a shared implementation for CR presentations and topic allocations. Preserve the separate established session-creation contracts, idempotency keys, session secret, and completion semantics.
6. **FE-PLAN-006 — Shared modal accessibility pass (P1).** Introduce or adopt one focus-managed dialog primitive and migrate reset/delete/upload first.
7. **FE-PLAN-007 — ZIP job experience hardening (P1/P2).** Keep queued/preparing/running/ready/failed/expired states, add bounded polling/backoff, visibility pause, retry, and expired-download recovery.
8. **FE-PLAN-008 — API resilience and semantic errors (P2).** Remove body headers from GETs, add composed request timeouts, normalize network/401/403/413/429/5xx messages, and preserve session-expiry behavior.
9. **FE-PLAN-009 — Accessibility/responsive markup (P2).** Add table captions/scope/sort/filter state, standardize mobile bottom-nav clearance, and verify Smart Board/fullscreen flows.
10. **FE-PLAN-010 — Performance and maintainability (P2/P3).** Stabilize context callbacks/value, reduce N+1 calls only with an agreed backend aggregate contract, consolidate primitives, remove the dead navbar after import verification, add error boundaries, metadata, and CI.

## 4. Student Portal task breakdown

| Task | Description | Priority | Primary owner | Dependencies | Affected modules | Acceptance criteria | Verification |
|---|---|---:|---|---|---|---|---|
| FE-S-101 | Non-disruptive dashboard refresh | P1 | Codex | Existing `getSubjects`/`getSubjectPresentations` contracts | `student-portal/src/pages/DashboardPage.tsx` | Existing subject rows remain mounted during refresh; only initial load uses skeletons; overlapping polls cannot commit stale results; hidden tabs do not poll; failed refresh leaves data visible and shows retry/status. | Timer/abort tests; browser test with slow/out-of-order responses; 320–1440 px check. |
| FE-S-102 | Student upload UX boundary and recovery | P1 | Codex | Existing upload session/completion routes; backend REM-001/002 and 50 MB behavior | `uploadManager.ts`, `SubjectUploadControl.tsx`, `student-portal/src/lib/api.ts` | Client gives early 50 MB feedback while backend remains authoritative; retry/cancel/heartbeat/awaiting-confirmation states remain intact; no automatic submission or new student authentication. | Mock TUS lifecycle tests, exact-limit/over-limit UI tests, same-key retry test, staging TUS flow. |
| FE-S-103 | Student session/error resilience | P2 | Codex | Agreement on timeout and session-expiry UX | `student-portal/src/lib/api.ts`, upload controls, `App.tsx` | Aborts/timeouts produce actionable messages; 401/expired sessions do not leave indefinite spinners; active upload cancellation remains best effort and visible. | API mock tests for network/401/410/413/429/5xx; browser reload/expiry scenario. |
| FE-S-104 | Viewer and Smart Board verification | P1 | Codex + Integration | Owner-approved Office Viewer; `PresentationViewerPayload` contract; Teachmint hardware | PDF uses `NATIVE_PDF`; PPT/PPTX uses established `OFFICE_VIEWER` or backend fallback; download/fullscreen/Escape remain usable; no new viewer provider is introduced. | Chrome/Teachmint field run, signed URL expiry check, keyboard and responsive pass. |
| FE-S-105 | Student accessibility and responsive cleanup | P2 | Codex | None | ConfirmDialog, TopicAllocationModal, tables/cards, headers | Dialog focus enters/traps/restores; controls are keyboard operable; fixed navigation never hides content; Smart Board controls have accessible names and visible focus. | RTL/a11y tests plus keyboard and viewport matrix. |

## 5. Management Portal task breakdown

| Task | Description | Priority | Primary owner | Dependencies | Affected modules | Acceptance criteria | Verification |
|---|---|---:|---|---|---|---|---|
| FE-M-101 | Admin dashboard live capability states | P1 | Codex | Existing `getAdminActivityLogs`, `getAdminHealth`, `getPublicStatus` shapes | Dashboard displays recent logs and admin health when available; partial failures are labeled as current request failures; no “not mounted” claim for mounted routes; retry does not blank unrelated cards. | MSW/API tests; staging Admin dashboard smoke test. |
| FE-M-102 | Admin System neutral fallback and filtered history | P1 | Codex | Confirm backend action names/filter fields with Antigravity | Settings, health, and activity failures say unavailable/failed with retry; only documented capability signals produce “not implemented”; configuration history cannot silently omit relevant events due to a too-small unfiltered page. | Contract fixture tests; 404/500/timeout scenarios; verify global pause/maintenance controls. |
| FE-M-103 | Reset integration verification and accessibility | P0/P1 | Codex + Antigravity integration | Existing reset endpoints/types; DEC-021 manual backup evidence; backend/staging approval | Existing preview/execute flow displays backend scopes/blockers/expiry; requires manual backup attestation, password, destructive secret, exact phrase, and idempotency; interrupted/unknown outcomes offer safe status/retry; no secret is persisted; focus is managed throughout. | Mock and staging tests for preview expiry, 401/403, 207, retry-storage, replay, and focus return. |
| FE-M-104 | Resumable CR presentation and topic uploads | P1 | Codex + Antigravity contract coordination | Existing presentation/topic session endpoints and TUS response shape; no new backend endpoint assumed | Both flows use chunked resumable TUS, bounded retry, progress, heartbeat, cancel, and central completion/error handling; CRs retain all-subject access; presentation ceiling remains 50 MB; topic allocation format/limit follows its established backend contract. | Mock TUS tests; network interruption/resume/cancel; 50 MB presentation boundary; staging multi-instance flow. |
| FE-M-105 | ZIP background job UX | P1/P2 | Codex + Antigravity integration | Established endpoints: POST queue, GET job status, GET download; backend durable job behavior | UI explicitly represents queued/preparing/running/ready/failed/cancelled/expired; polling has backoff and max failures; hidden tabs pause; failed jobs show retry; expired download re-fetches status or offers a new queue; no assumption of synchronous completion. | Fake-timer tests; queued-to-ready, failed/retry, expired-link, 401/403/404/5xx tests; staging job restart test with backend owner. |
| FE-M-106 | CR/Admin accessibility and responsive semantics | P1/P2 | Codex | None for markup; backend not involved | All dialogs manage focus; tables have captions/scope and announced filter/sort state; fixed bottom nav clearance works; reset and upload dialogs fit at 320 px and Smart Board dimensions. | axe-style tests, keyboard-only pass, 320/360/390/767/768/1023/1024/1440 checks. |
| FE-M-107 | Management session-expiry and error consistency | P2 | Codex + owner decision on session model | Existing central 401 handler; raw upload fetches must be removed or wrapped | Raw upload calls no longer bypass 401 handling; timeouts and status codes map to actionable notices; no token is copied into persistent non-session storage; any idle warning preserves or clearly discards drafts by agreed policy. | API client tests and expiry during upload/reset preview. |
| FE-M-108 | Context/performance and maintainability hardening | P2/P3 | Codex | React profiling; aggregate endpoint only if approved by Antigravity | Provider value/callbacks are stable; N+1 calls are capped or replaced only with an agreed endpoint; duplicated primitives are consolidated incrementally; dead navbar removal is confirmed by import search; error boundary and metadata are added without workflow changes. | React profiler comparison, typecheck/build, import-boundary check, visual regression. |

## 6. Backend dependencies and API contract requirements

Frontend work must consume existing contracts and coordinate any contract change with Antigravity. The following are known shapes; no new endpoint is invented here.

| Integration | Current established contract | Frontend requirement | Dependency/status |
|---|---|---|---|
| Admin reset | `GET /api/v1/admin/reset/status`; `POST /api/v1/admin/reset/:operation/preview`; `POST /api/v1/admin/reset/:operation`; `GET /api/v1/admin/reset/operations/:operationId`; `POST .../retry-storage`. Types include `can_execute`, blockers, scopes, expiry, operation status, phase, counts, and failure fields. | Use the existing slugs and response fields; preserve manual backup attestation, idempotency, interrupted state, and secret non-retention. | Source is wired; staging/backend verification remains required. |
| Admin health/activity/settings | `GET /api/v1/admin/health`, `GET/ PATCH /api/v1/admin/settings`, `GET /api/v1/admin/activity-logs`. | Render actual response data and distinguish 404, 401/403, timeout, and 5xx. Do not call a route “unimplemented” solely because a request failed. | Existing client methods; current dashboard/System copy is stale. |
| Presentation uploads | Existing session creation and completion response with `tus.endpoint`, bucket, opaque object key, token, session secret, and status. | Management uploader must preserve `Idempotency-Key`, `X-Upload-Session-Secret`, same-key semantics, 2-hour lifetime, cancellation, and 50 MB backend limit. | No new endpoint required; shared transport can be frontend-only. |
| Topic uploads | Existing `POST /api/v1/management/subjects/:subjectId/topic-allocations/upload-sessions` returns the same TUS session shape; completion uses `/uploads/sessions/:id/complete`. | Use established topic format and session contract; do not apply presentation-only 50 MB policy without backend agreement. | Current modal calls raw fetch; coordinate only if error/status semantics need clarification. |
| ZIP exports | `POST /api/v1/management/subjects/:subjectId/zip-exports` returns `{ zip_export_id, status: 'queued', queued_at }`; `GET /api/v1/management/zip-exports/:zipId` returns `ZipExportJob`; download returns `{ download_url, filename, expires_at }`. | Treat as durable background job. Display queued/preparing/running/ready/failed/cancelled/expired and retry/re-download behavior. | Backend background processing is approved; progress fields are optional in current type and must not be invented. |
| Aggregate dashboard data | None established in the inspected client/types. | If N+1 reduction is desired, Antigravity must agree an endpoint and response shape first; otherwise use bounded concurrency/cache only. | Contract decision required before API work. |
| Session expiry | Central Management client clears session on 401; raw upload fetches bypass it. | Either route calls through the central client or provide an agreed shared unauthorized hook; do not silently alter auth/session model. | Frontend-only wrapper is feasible; cookie/refresh redesign needs owner/backend approval. |

## 7. Testing strategy

The first implementation slice should establish deterministic frontend tests before enabling or refactoring destructive and upload flows.

- Component/integration tests for API envelopes, status-code mapping, reset preview/execute, blockers, expiry, idempotent replay, interrupted cleanup, and retry-storage.
- Student tests for roll selection, dashboard initial/background load, abort/out-of-order responses, upload validation, TUS retry/heartbeat/cancel, same-key confirmation, delete confirmation, viewer mode, download, fullscreen, and Escape.
- Management tests for Admin capability cards, settings/health/log partial failures, role routing, CR upload/topic upload progress and cancellation, ZIP queued-to-ready/failed/expired states, CSV import, readiness filters, and activity pagination.
- Mock TUS and API responses rather than uploading real files in unit tests. Use a staging or seeded integration environment for actual TUS and signed URL behavior.
- Accessibility checks should cover dialog focus, table semantics, keyboard-only operation, live regions, accessible names, and reduced-motion behavior. Manual NVDA/VoiceOver and Teachmint Chrome checks remain necessary.
- Run `npm run typecheck && npm run build` for both portals. Add the agreed frontend test command and CI gate only after owner approval; no test dependencies were installed in this review.

## 8. Acceptance criteria for the frontend plan

The frontend contribution is ready for implementation review when:

1. Every P0/P1 item has a named task, dependency, acceptance criterion, and verification method.
2. Reset uses the current backend slugs and typed response shapes; no stale hard-disable assumption remains.
3. Student deletion, Office Viewer, global CR permissions, 50 MB ceiling, bounded verification, and background ZIP decisions are preserved.
4. Management upload work does not invent a worker queue or change server authorization; it reuses the established TUS/session contract.
5. ZIP UX handles queued/preparing/running/ready/failed/cancelled/expired without treating polling success as proof of backend durability.
6. Any aggregate endpoint, auth/session redesign, or new error field is explicitly handed to Antigravity for contract agreement.
7. Tests cover destructive, upload, role, error, and responsive/accessibility paths before release sign-off.

## 9. Responsive and accessibility verification requirements

Verify Student and Management portals at 320, 360, 390, 767, 768, 1023, 1024, and 1440 px, plus the classroom Smart Board Chrome viewport. Check that fixed headers/bottom navigation do not cover content, dialogs fit within the viewport and safe-area insets, upload progress and reset notices remain readable, and viewer controls remain reachable in fullscreen.

For keyboard and screen-reader review, verify focus enters each dialog, is contained while open, returns to the trigger on close, and never reaches destructive/background controls accidentally. Add dialog labels/descriptions, table captions and header scope, `aria-sort`/`aria-pressed`/`aria-current` where state exists, live announcements for upload/ZIP/reset progress, visible focus indicators, and a reduced-motion path.

## 10. Implementation order and release risks

Recommended order is FE-PLAN-001 → FE-PLAN-002/003 → FE-PLAN-004/005 → FE-PLAN-006 → FE-PLAN-007 → FE-PLAN-008/009 → FE-PLAN-010. Reset and Management uploads should not be enabled in production based on static typecheck alone. The main integration risks are reset status/HTTP 207 behavior, TUS resume/token expiry and duplicate-key semantics, backend ZIP durability/progress fields, 50 MB enforcement at the Storage boundary, and any proposed aggregate dashboard or session-model change.

## 11. Review limitations and approval boundary

This is a read-only plan review. No frontend tests, browser sessions, screen-reader runs, performance profiles, staging requests, or production requests were executed. The current source was inspected statically; audit claims requiring runtime, hardware, or backend deployment evidence remain open. Implementation of these tasks should wait for Project Owner approval and, where noted, Antigravity API-contract agreement.

