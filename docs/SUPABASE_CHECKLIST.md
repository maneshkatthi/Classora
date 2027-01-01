# Pending integration verification

**Release hold** — Migration 004 addresses the late upload leak. [Timed retests](DURATION_TESTS.md) missed the last-minute retry window. Hosted quota evidence also remains open.

[Teachmint classroom acceptance plan](TEACHMINT_ACCEPTANCE.md) and [results sheet](TEACHMINT_RESULTS.csv) are ready for the physical rehearsal. No classroom results recorded yet.

13 of 23 checks completed across [isolated Supabase](ISOLATED_SUPABASE.md) and [local browser and classroom files](CLASSROOM_BROWSER.md). 10 remain open or partial. Release remains on hold.

## Phase 1 carryover

- [x] Start the local Docker and Supabase CLI stack from a clean database. Verify migration order, default grants and exposed schemas.
  - Integration evidence - Clean Docker CLI stack, verified versions 001 through 003, direct privilege inspection and schema rejection.
- [x] Bootstrap a confirmed test Admin once. Verify second bootstrap fails and real password login works for Admin and CR only.
  - Integration evidence - Confirmed identities created through local Auth. Bootstrap repeat failed. Valid unassigned user denied. CR and Admin login succeeded.
- [x] Exercise actual PostgREST RPC calls with server keys. Confirm anonymous and authenticated browser roles cannot call the RPC functions, read private tables or list private objects.
  - Integration evidence - PostgREST RPC calls with service credentials worked. Anonymous and authenticated callers denied private schema, both RPCs and private objects.
- [x] Verify browser login, session restoration, rotation, logout, role changes, bans and account revocation. Check inactive sessions after 30 minutes and the revised active CR and Admin deadlines.
  - Integration evidence - Chrome login, restore and revocation plus real API logout, rotation and bans passed. A wall-clock run rejected the idle CR at minute 31. The Admin worked at minute 59 and expired by minute 61 while an active CR remained authorized.
- [x] Use independent connections to attempt concurrent final-Admin deletion. Only one of two removals may succeed. Repeat through Auth cascade, deactivation and demotion.
  - Integration evidence - Four distinct races using independent psql connections each retained exactly one active Admin.
- [x] Verify backend routing, browser origin, API error handling and private bucket policies with real Supabase services.
  - Integration evidence - Local same-origin Express and Chrome, real bucket restrictions, API denials and cross-origin Storage reads passed. Hosted proxies remain separate.

## Phase 2 additions

- [x] Test open selection and suffix collisions, changed rolls, CSV import conflicts, draft privacy, publication and CR-only writes through both portals.
  - Integration evidence - Chrome exercised suffix collisions, mixed CSV preview and import, stale selection after a roll edit, private individual assignments and five document publications through both portals. Prior real API checks cover rollback and role enforcement.
- [ ] Confirm signed TUS creation, signatures, chunked transfers, interrupted uploads, retries, expiry, cancellation, object isolation and no overwrites. Reject arbitrary storage keys.
  - Migration 004 passed simultaneous retries and a simulated final-minute retry with the same token. Interrupted transfers resumed exactly. Both timed repeats reached the retry after expiry and returned 409. Cleanup retained two expected objects and zero saved grants. Repeat with continuous uptime to verify the same token at minute 119 and direct Storage rejection after cleanup.
- [ ] Check real PDF, PPT, PPTX and allocation documents. Verify object size headers, invalid content rejection, signed URL expiration, Office Viewer and original downloads.
  - Integration evidence - Generated PDF and allocation, byte checks, invalid content and short signed-read expiry passed. Generated PPT, PPTX, DOC, DOCX, XLS and XLSX reopened in LibreOffice and round-tripped through Chrome. External Microsoft viewer rendering and actual classroom files remain.
- [x] Race two real replacements and change subject locks or roster state mid-transfer. Verify the old version remains usable on failure.
  - Integration evidence - Real replacement race yielded one winner. Lock between transfer and commit rejected completion while keeping the previous PDF downloadable.
- [ ] Measure quota usage including failed transfers, old copies and verification egress. Test cleanup failures, later retry and recovery under storage pressure.
  - Integration evidence - Injected DELETE failure and queue retry passed. An interrupted real local PATCH exposed zero completed objects at interruption. A previous, active and cancelled upload totaled 6,591,515 bytes with the same verification response volume. Synthetic queued bytes exercised the 900 MB limit and recovery. Provider billing and transient multipart storage remain unmeasured.
- [ ] Verify direct management URLs, four-card Admin isolation, student access without credentials and role-specific API denials on classroom Chrome.
  - Integration evidence - Windows Chrome passed desktop and narrow viewports and route checks. Classroom device pending.
- [ ] Before any separately authorized release, check cold starts, free allowances, proxy routing, browser compatibility and actual classroom file sizes.
  - Integration evidence - Hosting, cold start, proxy and actual workload measurements require separate approval or representative data.

## Phase 3 additions

- [x] Verify migration 003 on a disposable Supabase stack, including Auth schema permissions, service-only RPC execution and linked Auth account removal.
  - Integration evidence - Migration 003, service-only RPC and removal of disposable linked Auth identities passed.
- [x] Use two CR sessions for draft publication, seminar revision conflicts, undo and competing restores. Confirm student dashboard visibility and inactive roster handling.
  - Integration evidence - Two independent CR sessions exercised publication, stale updates, seminar undo, inactive roster and competing restores.
- [x] Verify four cards only on mobile and desktop, confirmation cancellation, revoked sessions, role isolation, self-removal and simultaneous last-Admin attempts.
  - Integration evidence - Chrome four cards, cancel and revoked sessions. Self-removal and simultaneous last-Admin API attempts verified.
- [x] Test stale subject deletion previews, outstanding signed uploads, delayed Storage cleanup, retries and preservation of unrelated objects.
  - Integration evidence - Stale snapshot denied. A prior grant allowed a late transfer but completion failed. Advanced queue timestamp, injected a failed delete, retried and preserved unrelated object.
- [ ] Check clipboard permissions, ZIP downloads on classroom Chrome, memory fallback, actual object usage and egress. Verify local readiness on the device in Phase 4.
  - Integration evidence - Local Chrome clipboard and local Storage object checks passed. Chrome Blob fallback ZIP matched all originals and a simulated writable stream. Native picker, device memory and billable egress remain.

## Phase 4 device and Storage checks

- [ ] On Teachmint X Chrome, verify installation over HTTPS, touch target sizes, fullscreen transitions, wake lock and recovery after sleep. Check whether device policy clears browser data on restart.
  - Integration evidence - Desktop Chrome coverage only. No Teachmint hardware or HTTPS installation.
- [ ] Prepare actual class PDFs including equations, diagrams, uncommon fonts, scans and long decks. Check several pages, browser restart, power cycle, offline cold reload and resume on the same device.
  - Integration evidence - Two-page and 48-page generated PDFs rendered offline. Chrome resumed slide 24 after reload. Actual faculty decks, physical restart and power cycle remain.
- [x] Verify the real signed Storage response, browser CORS, URL expiry, reconnect and selective download after replacement. Confirm private file URLs never appear in Cache Storage or IndexedDB.
  - Integration evidence - Actual signed Storage read via Chrome, short expiry, offline rendering, reconnect, ready-file reuse and replacement refresh passed. Checked Cache Storage URLs and IndexedDB metadata.
- [ ] Test actual storage pressure and eviction, clearing all offline copies, class-link access on a shared profile, and cleanup after removal. Verify PowerPoint online and original downloads.
  - Integration evidence - Desktop Chrome shared copies between tabs and isolated a second profile. Cancel retained both PDFs. Clearing IndexedDB on the disposable origin removed Ready indicators and re-preparation succeeded. Actual disk pressure, automatic eviction, classroom profile policy and Office rendering remain open.
- [ ] Exercise the smart board on the real classroom network before release. Local automated Chrome checks and their limitations are documented in PHASE_4.md.
  - Integration evidence - Requires actual classroom network and hardware.
