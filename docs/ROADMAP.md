# Delivery roadmap

[Deployment guide](DEPLOY.md) · [Upload grant regression](DURATION_TESTS.md)

[Teachmint classroom acceptance plan](TEACHMINT_ACCEPTANCE.md) and [results sheet](TEACHMINT_RESULTS.csv) are ready for the physical rehearsal. No classroom results recorded yet.

> [Classroom browser follow-up](CLASSROOM_BROWSER.md) brings the total to 13 of 23 checks completed. 10 remain open. Release remains on hold.

## 0. Audit first

Open the folder containing the frontend. Follow AGENTS.md. Deliver the screen-to-API map, confirmed stack, missing features, proposed data relationships and implementation sequence. Do not edit the frontend in this step.

## 1. Foundation

[Local implementation report](PHASE_1.md) — TypeScript and isolated PostgreSQL/HTTP tests passed. Full local Supabase integration and two-connection concurrency verification remain open. See the [pending real Supabase checklist](SUPABASE_CHECKLIST.md).

After the audit, agree on routes and data model. Build an isolated development database, management authentication and role checks. Verify that anonymous users can browse class files but cannot perform management operations. Test final-Admin protection.

## 2. Core classroom flow

[Local implementation report](PHASE_2.md) covers both portals, the classroom migration and HTTP tests. Live integration remains unverified. See the Phase 3 status below.

Connect roster, subjects, allocations, upload reserve/commit and viewing. Test PDF, PPT and PPTX, interrupted transfers, locked subjects, concurrent replacements and invalid files. Verify failed uploads leave the previous file usable.

## 3. CR and Admin tools

[Local implementation and validation](PHASE_3.md) covers the four operations, CR tools and pending integration checks. See the Phase 4 local report below.

### Admin implementation plan

1. Split the role branches in `management-portal/src/App.tsx`. Mount CR pages and CR data loading only for CRs. Give Admin one authenticated route at `/`. Redirect obsolete Admin URLs and unauthorized deep links to the signed-in role's home without rendering restricted content or fetching its data.
2. Reuse the existing Admin page and header styling. Replace dashboard content with the [four operation cards](FEATURES.md#admin) and retain logout. Remove menu links, excluded pages, their data requests and general account forms from the Admin flow. Move subject deletion out of the shared CR screen.
3. Connect only the [approved API operations and helpers](API_PLAN.md#admin-boundaries). Keep logging and file cleanup server-side.
4. Verify exactly four cards on desktop and mobile, login/logout, cancellation, successful operations, stale sessions, direct URLs and API calls in both role directions. Test concurrent last-Admin deletion and subject cleanup retries on disposable data. Confirm unrelated subjects and CR workflows remain intact.

### CR tools and shared verification

Connect the grid, combined lists, undo, readiness, storage and version restore. Check missing uploads, postponed students, empty subjects and leading zeros. Test deletion on disposable data and verify unrelated subjects remain intact.

## 4. Smart board

[Phase 4 implementation and classroom guide](PHASE_4.md) — Local production-build Chrome checks passed. Physical Teachmint X and real Supabase checks remain open. See the Phase 5 readiness review below.

Test touch controls, search, fullscreen and resume on classroom Chrome. Prepare PDFs, switch off the network and reload. Open multiple files, then reconnect and replace one file. Verify only changed files download again. Test insufficient space and clearing cached files.

## 5. Deployment readiness

[Local readiness report](PHASE_5.md) completed. Release remains on hold. No deployment or live database change is authorized.

Check current free limits, storage, bandwidth and cold starts with representative class files. Verify environment variables, allowed origins and signed URL expiry. Run the actual project build and tests. Record failures and manual checks still needed. Defer conversion and remote control until measured free capacity permits them.
