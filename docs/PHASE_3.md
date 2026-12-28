# Phase 3 — CR and Admin management

## Local scope

Apply migrations 001 through 003 in order only on a disposable test stack. No hosted migration or deployment was performed. [Integration checklist](SUPABASE_CHECKLIST.md) remains open.

## CR workflow

1. Under Topics, choose a subject in Individual topics. Save a private draft, then publish it. A blank title excludes that student from pending lists. Individual assignments are keyed by stable student IDs and published separately from the allocation document. Students see the published title in their dashboard. A saved revision prevents stale draft writes or publication.
2. Under Readiness, the class grid shows green completed, orange postponed, grey no topic, blue uploaded or red missing upload in that priority order. File and topic details remain visible independently. The directory allows pending, postponed or completed even before upload. Each change appends a revision. Undo appends the previous state only when the selected change is current, and undo cannot be repeated. A stale request returns 409.
3. Switch between upload and seminar lists, then copy all subjects. The frontend derives both from the existing combined readiness payload. Only active students with published topics count. The roster order and leading zeros are preserved. Suffixes expand from two to three characters or the full roll on collisions. Summary seminar totals use the same assignment rule.
4. Under Submissions, open details to restore a previous retained file. The expected current version must match. The transaction switches the active pointer without copying bytes or modifying seminar history. Storage shows the application budget, older versions and per-subject estimates from recorded sizes. Pending deletion and reservation bytes remain charged until cleanup. These are not provider-metered totals.
5. ZIP export requests a manifest and downloads the current files sequentially with fresh temporary URLs. A browser with a file picker writes the ZIP incrementally. The fallback holds archive parts in memory. Browser assembly avoids a hosted worker, permanent ZIP objects and double storage. A failed transfer aborts the operation. Downloads still consume provider egress.
6. Readiness distinguishes upload and preview mode. Local file availability remains unverified until device-side Phase 4 work. Online viewer compatibility is not inferred from upload success.

## Admin workflow

The authenticated Admin page has four cards and logout only. Choose an existing confirmed, eligible Auth account to assign CR. Revocation removes the management membership and invalidates sessions but preserves the Auth identity. Account creation is external to this portal. Subject deletion checks a server-generated snapshot, displays impact and removes the subject, files, topic records and seminar history in a transaction. The cleanup queue holds storage IDs for a delayed sweep on a subsequent upload reservation. Already issued read URLs can last until expiry. A failed Storage call leaves the queue intact. No timer runs while idle.

Delete Admin removes the linked Auth account, including self-removal if another eligible Admin remains. The migration uses a restricted SQL function and existing cascade protection. Verify managed Auth permissions and dependent foreign keys on the disposable Supabase stack before considering hosted use. Each destructive card uses one confirmation and cancel sends no write. Admin changes and version restorations are logged internally. CR and Admin endpoints have separate middleware and database checks.

## Validation and boundaries

- Run npm run typecheck and npm test from backend. The isolated suite uses PGlite with fake Auth and Storage catalogs and simulated provider HTTP. Test counts include the parent integration test.
- From the project root run node --test management-portal/tests/phase3.test.mjs. These are logic tests for grid labels, list formatting, CRC and ZIP structure, not browser interaction tests.
- Both portal TypeScript checks and production builds use temporary output. A separate .NET ZIP reader verified two sample entries and their contents.
- No new dependencies. The current scope stops before smart-board and offline features. No real account, storage object or database was changed.
