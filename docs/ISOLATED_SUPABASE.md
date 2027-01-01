# Isolated Supabase integration report

Migration 004 follow-up passed all 13 reported non-browser results using fresh local Supabase. Concurrent and simulated final-minute retries reused the stored upload grant. See [timing limitations](DURATION_TESTS.md) and [deployment guide](DEPLOY.md).

The [follow-up verification](LOCAL_TEST_ACTIVITY.md#follow-up-verification) passed all 15 reported results on a fresh loopback-only Supabase stack with Linux Chromium. The earlier setup and cleanup notes below describe the original run.

> [Classroom browser follow-up](CLASSROOM_BROWSER.md) brings the total to 13 of 23 checks completed. 10 remain open. Release remains on hold.

This report updates the local evidence in [Phase 5](PHASE_5.md). The [checklist](SUPABASE_CHECKLIST.md) records which requirements still need additional evidence. Public release remains on hold.

## Environment and scope

- Disposable Docker 27.5.1 daemon inside Ubuntu on WSL. Supabase CLI 3.8.0, PostgreSQL image 17.12.0.012, GoTrue v2.200.0, PostgREST v16.8, Storage v1.112.34 and Kong 2.8.1.
- Copied only the local project configuration and SQL migrations into an unlinked directory. Only the local gateway and database were published, on 127.0.0.1 ports 54321 and 54322. The CLI reported its generic network warning. Docker port inspection confirmed the loopback mappings.
- Temporary containers and synthetic accounts, rolls and files. No production credentials, live databases, deployment or classroom data. Local resource use does not measure provider billing.
- Fresh initialization applied 202612270001, 202612270002 and 202612270003 in sequence. Postgres and service_role had access to the two public RPCs. No anon, authenticated or PUBLIC table privileges were found in classora. Both browser roles were denied RPCs, private schema access and reads of private objects. Listing returned no objects even while files existed.

## Findings

The original backend issued the bearer-token TUS route with a signed upload credential. Real Storage returned HTTP 400 for both allocation and presentation uploads. The installed service registers signed uploads at /storage/v1/upload/resumable/sign. The backend now issues this path to both existing upload clients. The clients retain x-signature and disabled overwrite. A release regression assertion checks the URL. There are no UI, dependency, policy or schema changes.

An early setup failure came from missing container DNS support in WSL. Temporary Ubuntu helpers restored name resolution. The browser test initially stalled due to an incorrectly nested test and now has a suite timeout. Four simultaneous open reservations for one student and subject correctly triggered HTTP 429. The test now checks this limit and cancels an existing reservation.

## Evidence

- Confirmed Auth identities, one-time Admin bootstrap, password login for assigned users, rejection of a valid unassigned account, assignment, removal, session invalidation, ban, refresh rotation, logout and timeout checks. Session timestamps were advanced using fixture SQL. The tests check 29 versus 30 minutes idle, eight hours for CRs and one hour for Admins.
- Chrome used both production builds with a local same-origin Express API. Verified roll suffix collisions, student access, direct URLs, four cards at 1280 and 390 pixels, cancellation without a deletion request, clipboard text, revocation on reload and logout.
- Independent PostgreSQL sessions attempted simultaneous removal of two active Admins via management deletion, Auth cascade, deactivation and demotion. Each pair produced one commit and one LAST_ADMIN rejection. Also verified linked Auth removal through the Admin endpoint.
- Two CR sessions exercised import rollback, draft privacy, stale revisions, publishing, seminar conflicts, undo and inactive roster handling. Allocation uploads used signed Storage. Public reads failed before publication.
- Synthetic PDF transfer crossed a 6 MiB chunk boundary, checked HEAD offset, resumed, completed idempotently and downloaded byte for byte. Invalid content and a subject lock left the old file available. Competing replacement and restore requests each produced one winner.
- A short-lived signed read worked immediately and failed after expiry. This uses a one-second test grant. The application still requests 600 seconds. A generated two-page PDF was prepared through actual Storage in Chrome, rendered offline and replaced after reconnect. A ready file did not redownload. Cache Storage request URLs and serialized IndexedDB values were checked for signed Storage references. Offline copies were cleared.

- Verified changed roll numbers, a closed reservation after advancing its expiry, duplicate object denial, and a successful Admin self-removal followed by immediate session denial. Simultaneous Admin self-removal requests yielded one success and one HTTP 409 LAST_ADMIN.
- After subject deletion, a previously signed grant still accepted a late upload. The backend denied completion. Cleanup waited until eligibility, survived an injected HTTP 503 for the first delete and then removed the subject objects while preserving an unrelated object. The retry timestamp was advanced in SQL. This test does not prove safety for grants reissued near the reservation deadline.

## Results and reproduction

The final integrated run reported 15 passes, zero failures and zero skips in 51.4 seconds, including parent tests. The backend, management and release regression run reported 30 passes and the existing offline board run one more. The student build retained its large-chunk warning. The integrated application used local publishable and secret keys in the final run. The earlier baseline also exercised legacy local JWT keys.

1. Use a new disposable local Docker daemon and a fresh, unlinked checkout. Set DOCKER_HOST to the daemon's local Unix socket and leave DOCKER_CONTEXT unset. Ensure Docker and the Supabase CLI are available on PATH. Start the local stack from the repository root using supabase start. Skip optional services if needed. Never point this fixture at a shared development database.
2. Install the locked dependencies in the three project directories. In each portal run npm run build -- --outDir .release-test with the default same-origin API. Use Node 24 and local Chrome.
3. From the repository root run CLASSORA_DISPOSABLE=yes CLASSORA_CHROME=yes node --test backend/tests/isolated.mjs on a Unix shell. The test expects an empty local Auth and Storage project, classora-local containers, four migrations and the loopback gateway. It creates and deletes synthetic identities. Discard the dedicated test stack after use.
4. For this Windows run, an ephemeral WSL command adapter connected Windows Node and Chrome to the private Linux socket. The adapter was removed after verification so the retained harness uses native CLI commands without elevated WSL invocation. The native launch path was syntax and guard checked only. Reuse a fresh empty stack on each run.

The temporary services, Docker network, volumes, runtime and temporary logs were removed. No deploy or hosted tests were run.

## Release gate

At the end of that run, 12 of 23 composite checks were complete. The then-remaining 11 are detailed individually in the checklist. They include full portal workflows, actual long-lived upload grant expiry and interrupted transfers, representative Office and classroom decks, realistic quota and bandwidth, classroom network and Teachmint hardware, and approved hosting verification. Test management portal CSV and publication end to end. Check ZIP memory, shared profiles, storage eviction, HTTPS installation and recovery after a physical restart. No hosted environment or external Office Viewer request is authorized by this test run.
