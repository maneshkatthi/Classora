# Phase 2 — Core classroom flow

> Historical record. [Phase 3](PHASE_3.md) activates the four cards, structured assignments, seminar tracking and version restoration.

## Scope and status

The written [roadmap](ROADMAP.md) governs this phase. Local code and isolated checks cover the roster, subjects, published allocation documents, transfers and viewing. No live database or deployment was used. Run both migrations in order only in an isolated test environment. See the [real integration checklist](SUPABASE_CHECKLIST.md) before treating the system as release ready.

## Session review

New CR logins use an eight-hour absolute application session, allowing a teaching day without hourly login. Supabase verifies the password at login. The application token is separate from the provider token. The CR deadline does not extend on rotation. Admin retains the earlier of one hour and provider expiry. Existing sessions retain their original deadlines. Both roles expire after 30 minutes without authenticated requests. The portal also clears local access after 30 minutes without keyboard or pointer input. CR input after 15 minutes without an authenticated request can trigger a single session check. No idle keepalive loop runs. External Auth sign-out alone does not revoke the app session. Role changes revoke sessions, and each check verifies the active account.

## Data and interface

- Students use UUIDs and ordered uppercase roll strings. Search uses suffixes, displays all matches and preserves leading zeros. A renamed or inactive selection returns to selection. Legacy roll-only browser sessions must select once. Anyone with the class link can select any roll. This does not establish ownership.
- The CR can add, rename and deactivate students, preview one-column CSV and commit validated rows. The optional first line can be roll_number or roll no. The file limit is 500,000 bytes, with up to 5,000 rolls. Duplicate conflicts roll back a batch. Roll numbers accept letters, digits, underscore and hyphen up to 32 characters. Subject names are unique ignoring case.
- Subject locks are rechecked at reserve and commit. Only a verified CR can use the assisted upload path while locked. Viewing and downloads remain available. Student deletion and CR subject deletion are excluded.
- The files table combines upload session state and version metadata. A partial unique index enforces a single active version per student and subject. Replacement locks the subject and checks the expected current version. Publication uses a similar comparison. The allocation workflow uses the existing file-based draft and publication UI. Structured individual topic assignment and seminar tracking are separate later work.
- Student dashboards use one aggregate request without a 25-second poll. Refresh or reopen to see another device's changes. CR readiness uses one request across subjects. Counts describe current uploads only. Seminar fields remain at defaults until the tracking phase.
- The Admin branch mounts no CR data provider or legacy menu. Only logout and the four required cards appear. The cards are disabled pending Phase 3 operations and confirmations. No Admin management endpoints were added.

## Storage and hosting assumptions

- Existing student TUS transfers and shared CR chunked transfers use 6 MiB chunks. The API issues object-specific upload permissions for opaque UUID keys and checks a separate upload session secret. Student access requires no account. CR and topic completion also require the reserving CR. Never expose the privileged key in Vite.
- Maximum file size is 25 MiB. Reservations expire after two hours. Three concurrent reservations per student and subject, a process-local burst limit and a 900,000,000-byte application budget constrain normal use. The budget counts declared sizes in this application, not actual total project usage. Signed direct upload grants cannot enforce every declaration before transfer. Configure provider limits and measure usage before release.
- The API reads the stored object once for verification, with at most two concurrent checks per process. This consumes Storage egress. Checks cover byte size and PDF, ZIP/Office or OLE signatures and markers, not complete document parsing, malware detection or slide renderability. Only a verified commit replaces the previous version. The current and two prior presentation versions are retained. Expired, cancelled and excess versions become eligible for bounded cleanup after a grace interval. The next reservation triggers cleanup at most once every five minutes per process, with a shorter retry on failure. No always-on worker. Objects can remain while idle.
- Read URLs last ten minutes. Existing signed URLs may work until expiry after a replacement. PDF uses native viewing. Opening PowerPoint online passes a temporary read URL to Microsoft Office Viewer. Download originals when online rendering is unavailable. No conversion or offline support in Phase 2.
- Both portals expect the same-origin /api proxy. Before deploying, put a Vercel API rewrite to the approved Render origin ahead of the SPA fallback. No deployment URL is configured. Allow for Render cold starts. Confirm trusted proxy settings and shared limits before scaling. Frontend uploads go straight to Storage. Verify [Render free service limits](https://render.com/docs/free), [Vercel limits](https://vercel.com/docs/functions/limitations), [Supabase quotas](https://supabase.com/pricing) and [TUS requirements](https://supabase.com/docs/guides/storage/uploads/resumable-uploads) with real files. No guarantee of zero cost at any class size.

## Verification

Run npm run typecheck and npm test in backend. The test suite runs both migrations in PGlite and exercises HTTP with simulated Auth, PostgREST and Storage. The Office and PDF fixtures are synthetic signature samples. Conflicting replacements are interleaved sequentially. These are not full document, browser, network or two-connection tests. Both portals were checked with tsc --noEmit and Vite builds in temporary output directories. No new npm dependencies.

## Implementation map

- backend/src/app.ts, server.ts, classroom.ts and routes.ts implement guards, validation, bounded cleanup, Storage and API contracts.
- supabase/migrations/202612270002_classroom.sql replaces the session function and adds private tables, views, indexes and the service-only classroom RPC.
- backend/tests/foundation.test.ts and classroom.ts contain the regression and workflow tests.
- student-portal/src covers App, roll selection, dashboard, browse, SubjectUploadControl, api and uploadManager.
- management-portal/src covers App, ManagementDataContext, api, transfer, API types, Students, Subjects, Topics, CrUploadModal and TopicUploadModal.
