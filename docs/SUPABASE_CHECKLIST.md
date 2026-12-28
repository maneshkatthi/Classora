# Pending integration verification

All 23 real-environment checks remain open. See [Phase 5 evidence](PHASE_5.md) for the completed local review. Use disposable local Supabase accounts and objects. Do not link or change a live project or deploy without explicit owner approval. Record evidence before checking any item.

## Phase 1 carryover

- [ ] Start the local Docker and Supabase CLI stack from a clean database. Verify migration order, default grants and exposed schemas.
  - Local review — All migrations applied to isolated PGlite fixtures. No Docker, Supabase CLI or native PostgreSQL server was found.
- [ ] Bootstrap a confirmed test Admin once. Verify second bootstrap fails and real password login works for Admin and CR only.
  - Local review — Bootstrap and second-bootstrap rejection passed in PGlite. Browser sign-in used simulated Auth.
- [ ] Exercise actual PostgREST RPC calls with server keys. Confirm anonymous and authenticated browser roles cannot call the RPC functions, read private tables or list private objects.
  - Local review — Local SQL grants and service-role execution passed with fixture roles. No actual PostgREST or Storage authorization test.
- [ ] Verify browser login, session restoration, rotation, logout, role changes, bans and account revocation. Check inactive sessions after 30 minutes and the revised active CR and Admin deadlines.
  - Local review — Local Chrome restored an Admin session and rejected a revoked CR. Local tests exercised expiry, rotation and logout. Actual provider bans and timed sessions remain open.
- [ ] Use independent connections to attempt concurrent final-Admin deletion. Only one of two removals may succeed. Repeat through Auth cascade, deactivation and demotion.
  - Local review — Sequential cascade, demotion, deactivation and last account cases passed. PGlite does not supply the required two independent connections.
- [ ] Verify backend routing, browser origin, API error handling and private bucket policies with real Supabase services.
  - Local review — Both local portal origins reached Express. Local rewrite imports and API error handling passed. No hosted origin or bucket was contacted.

## Phase 2 additions

- [ ] Test open selection and suffix collisions, changed rolls, CSV import conflicts, draft privacy, publication and CR-only writes through both portals.
  - Local review — Chrome verified duplicate suffix results and student selection. SQL and HTTP tests cover rename, CSV rollback, drafts and role restrictions. Full cross-portal validation remains open.
- [ ] Confirm signed TUS creation, signatures, chunked transfers, interrupted uploads, retries, expiry, cancellation, object isolation and no overwrites. Reject arbitrary storage keys.
  - Local review — Local session-capability, missing-object, retry and cancellation tests passed. Real TUS was not exercised.
- [ ] Check real PDF, PPT, PPTX and allocation documents. Verify object size headers, invalid content rejection, signed URL expiration, Office Viewer and original downloads.
  - Local review — Generated PDF rendered in Chrome. Office fixtures were marker samples. The read signer requests 600 seconds. Real expiration and Office rendering remain open.
- [ ] Race two real replacements and change subject locks or roster state mid-transfer. Verify the old version remains usable on failure.
  - Local review — Interleaved commits and subject lock checks passed sequentially. Two-connection and mid-transfer races remain open.
- [ ] Measure quota usage including failed transfers, old copies and verification egress. Test cleanup failures, later retry and recovery under storage pressure.
  - Local review — The 900 MB accounting boundary, two 25 MiB buffers and a failed cleanup followed by successful retry were tested locally. No provider usage measured.
- [ ] Verify direct management URLs, four-card Admin isolation, student access without credentials and role-specific API denials on classroom Chrome.
  - Local review — Chrome verified Admin redirects, four cards, student access and CR isolation on loopback. Classroom hardware remains open.
- [ ] Before any separately authorized release, check cold starts, free allowances, proxy routing, browser compatibility and actual classroom file sizes.
  - Local review — Public quota documentation and local rewrite configuration reviewed in PHASE_5.md. Actual account usage, cold starts and class files unavailable.

## Phase 3 additions

- [ ] Verify migration 003 on a disposable Supabase stack, including Auth schema permissions, service-only RPC execution and linked Auth account removal.
  - Local review — Migration 003 applied against fixture Auth tables. Real managed-schema privileges and constraints remain open.
- [ ] Use two CR sessions for draft publication, seminar revision conflicts, undo and competing restores. Confirm student dashboard visibility and inactive roster handling.
  - Local review — Revision conflicts, undo, competing expected versions and student dashboard data were tested with local SQL and HTTP. Two CR browser sessions remain open.
- [ ] Verify four cards only on mobile and desktop, confirmation cancellation, revoked sessions, role isolation, self-removal and simultaneous last-Admin attempts.
  - Local review — Desktop and mobile-width Chrome confirmed four cards and cancellation. CR revocation passed. Real self-removal and concurrent transactions remain open.
- [ ] Test stale subject deletion previews, outstanding signed uploads, delayed Storage cleanup, retries and preservation of unrelated objects.
  - Local review — Stale preview, unrelated subject and failed cleanup retry passed with simulated Storage. Late signed transfers need real Storage.
- [ ] Check clipboard permissions, ZIP downloads on classroom Chrome, memory fallback, actual object usage and egress. Verify local readiness on the device in Phase 4.
  - Local review — Chrome clipboard copy and independent ZIP extraction passed locally. Large-file memory behaviour, real egress and board checks remain open.

## Phase 4 device and Storage checks

- [ ] On Teachmint X Chrome, verify installation over HTTPS, touch target sizes, fullscreen transitions, wake lock and recovery after sleep. Check whether device policy clears browser data on restart.
  - Local review — Touch-enabled Chrome tested fullscreen and simulated lock release. No physical device or power-cycle test.
- [ ] Prepare actual class PDFs including equations, diagrams, uncommon fonts, scans and long decks. Check several pages, browser restart, power cycle, offline cold reload and resume on the same device.
  - Local review — New offline tab, reload, PDF switching and resume passed with generated test PDFs. No real decks or physical restart.
- [ ] Verify the real signed Storage response, browser CORS, URL expiry, reconnect and selective download after replacement. Confirm private file URLs never appear in Cache Storage or IndexedDB.
  - Local review — Local replacement-only downloads and cache allowlist checks passed. Provider CORS, actual expiry and inspection of real stored data remain open.
- [ ] Test actual storage pressure and eviction, clearing all offline copies, class-link access on a shared profile, and cleanup after removal. Verify PowerPoint online and original downloads.
  - Local review — Simulated quota denial, clear and removal passed. Physical eviction and profile access checks remain open.
- [ ] Exercise the smart board on the real classroom network before release. Local automated Chrome checks and their limitations are documented in PHASE_4.md.
  - Local review — No classroom network or Teachmint device was connected.
