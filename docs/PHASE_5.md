# Phase 5 — Deployment readiness review

> [Classroom browser follow-up](CLASSROOM_BROWSER.md) brings the total to 13 of 23 checks completed. 10 remain open. Release remains on hold.

**2026-12-28 · Hold public release.** Local readiness checks passed. No hosting project was created, no provider credentials were used, no deployment was made and no live database was accessed. The next suitable environment is a disposable local Supabase stack. Hosted testing and any live changes require separate owner approval.

## Release evidence

| Check | Recorded result |
|---|---|
| Workspace | Windows, Node 24.14.1, npm 11.21.2. Git has no HEAD, zero tracked files and no reproducible release commit. |
| Backend | TypeScript passed. 22 Node test results passed including the parent suite. All three SQL migrations executed in disposable PGlite. Auth and Storage tables are fixtures. |
| Management | TypeScript and npm production build passed. 3 logic tests passed. Build output 501,589 bytes, 3 files. |
| Student | TypeScript and npm production build passed. 1 integrated offline Chrome test passed. Build output 5,294,566 bytes, 40 files. Vite warns about the lazy PDF renderer exceeding 500 kB. |
| Additional release tests | 5 test results passed including a nested capacity check. See [release.mjs](../backend/tests/release.mjs). |
| Dependency check | npm audit --omit=dev reported zero known vulnerabilities for each installed production dependency tree at review time. Development dependencies and source vulnerabilities are outside that result. |
| Total | 31 passing test results. Counts include parent suites. No staging or hosted tests were run. |
| Pending checks | [All 23 integration items](SUPABASE_CHECKLIST.md) reviewed. Partial local evidence is recorded next to each open item. |

The browser harness serves both compiled portals on loopback with the real Express handlers and disposable SQL. The login provider and PostgREST transport are simulated. Chrome checked suffix collisions and passwordless selection, Admin redirects from /students and /admin/reset, exactly four cards at 1280 and 390 px, cancellation with no subject write, CR assignment and removal, clipboard copying, CR isolation, session rejection after revocation and logout. It did not emulate Vercel edge processing.

## Free-tier assessment

These are published allowances reviewed on the date above. Actual account usage, project eligibility and competing workloads are unknown.

| Service | Published allowances and constraints | Classora assessment |
|---|---|---|
| [Vercel Hobby limits](https://vercel.com/docs/plans/hobby) and [eligibility](https://vercel.com/pricing) | Personal, non-commercial use. 100 GB fast transfer, 10 GB fast origin transfer and 1 million CDN requests in the included monthly allowance. | Both Vite sites are small. Confirm ownership and eligibility if the institution operates the service. Direct Storage transfers bypass the API proxy. API JSON still consumes transfer. |
| [Render Free](https://render.com/docs/free) | 750 free instance hours per workspace per calendar month. Sleeps after 15 idle minutes. Restart takes about a minute. Ephemeral filesystem. Render advises against production use and may suspend unusually high service-initiated traffic. | One always-running instance could consume 744 hours in 31 days. Little room for other free services. Treat as a pilot only. Allow warm-up before class and prepare PDFs while online. |
| [Render bandwidth](https://render.com/docs/outbound-bandwidth) and [build minutes](https://render.com/docs/build-pipeline) | Hobby workspace includes 5 GB outbound and 500 build minutes monthly. Excess usage can incur charges or service restrictions. | No hosted ZIP worker or file proxy. Verification pulls full objects from Supabase. Check the workspace plan, billing controls and shared usage before authorizing hosting. |
| [Supabase Free](https://supabase.com/pricing) and [file limits](https://supabase.com/docs/guides/storage/uploads/file-limits) | 500 MB database, 1 GB file storage, 5 GB egress and 5 GB cached egress, 50,000 monthly active users, at most two active projects. Inactive free projects can pause after one week. Global file maximum 50 MB. | The 25 MiB bucket limit fits. Storage and ordinary egress are the likely bottlenecks. Verify project availability after breaks and configure the provider limit at least as high as the bucket limit. Do not sum the two egress pools as interchangeable capacity. |

### Capacity model

No actual seminar files or confirmed roster sizes were available in this workspace. The estimates use 65 students and six subjects, 390 slots, decimal MB and GB. Each column excludes documents, old removals, uncommitted transfers and provider overhead.

| Mean per presentation | One current copy per slot | Three copies per slot | Against 900 MB application cap |
|---|---:|---:|---|
| 0.5 MB | 195 MB | 585 MB | Fits these file assumptions |
| 1 MB | 390 MB | 1,170 MB | Current copies only fit |
| 2 MB | 780 MB | 2,340 MB | 120 MB spare with current copies |
| 3 MB | 1,170 MB | 3,510 MB | Current copies exceed cap |
| 5 MB | 1,950 MB | 5,850 MB | Current copies exceed cap |

At full three-version retention the theoretical average must be below 0.7693 MB per file before any other use. One version allows 2.3077 MB. Retention is a ceiling, not reserved space. No retention or upload policy was silently changed.

The SQL capacity test seeded 390 active records at 2,000,000 bytes each, plus 100,000,000 queued bytes. A 20,000,000-byte reservation reached the cap and one additional byte was rejected. This measures declared-byte accounting. It does not upload 900 MB or prove actual provider quota enforcement. A separate test used two concurrent synthetic 25 MiB buffers and verified that a third check receives backpressure and a size mismatch is rejected. No live transfers were performed.

[Supabase egress](https://supabase.com/docs/guides/platform/manage-your-usage/egress) includes API and Storage responses. At 2 MB per slot, one complete verification read, one board preparation and one whole-class export total about 2.34 GB. A further four full-class downloads bring that to 5.46 GB before other traffic. This assumes all reads count against uncached egress and all current files are PDFs. Preparing only the needed subject, reusing unchanged versions and avoiding redundant exports reduces demand. Browser ZIP creation still reads each file.

65 first-time student devices fetching the full uncompressed shell would transfer about 344 MB. Browser cache reuse and compression can lower this. A PDF library update can trigger another cache installation. Measure the actual classroom network before relying on it.

## Configuration review

The old Vercel configurations routed API requests to index.html. Both portals now use [Vercel programmatic configuration](https://vercel.com/docs/project-configuration/vercel-ts) and [external rewrites](https://vercel.com/docs/routing/rewrites). The local test imports both configurations and validates their order and rejection cases. Real Vercel configuration evaluation, forwarding of authorization and custom headers, response caching and service worker deep links remain unverified.

| Target | Future settings, only after approval |
|---|---|
| Render | Root backend. Node 24.x at least 24.2, using [Render's runtime settings](https://render.com/docs/node-version). Build npm ci --omit=dev. Start npm start. Use provider PORT. GET /api/v1/health is liveness only and does not test Supabase. |
| Backend environment | SUPABASE_URL is the project HTTPS origin without path. SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY are distinct and server-side. Do not place the secret in either Vite project. Only example files were present. |
| Each Vercel portal | Separate root student-portal or management-portal. Build npm run build, output dist. CLASSORA_API_ORIGIN must be the exact approved https://<service>.onrender.com origin without trailing slash or path. Leave VITE_API_BASE_URL unset or /api/v1. Preview builds must never point at a live writable backend without approval. |
| Origin policy | The browser calls its own origin. Express does not provide a general cross-origin API. The rewrite is routing, not authorization. Check both actual portal origins against Storage CORS for signed reads and TUS POST, PATCH, HEAD, OPTIONS, Location and offset headers. Avoid trusting unverified forwarding headers. |
| Supabase | Use an isolated project with signups disabled, only the required public API schema exposed and private Storage. Verify grant defaults, Auth redirect/site settings and migration order 001 through 004 per [deployment guide](DEPLOY.md). The local config has localhost URLs. Never copy local credentials or use them in production. |

The compile-time bundle scan checked HTML and JS/CSS for backend secret markers and local service URLs. It is a limited regression check. The env validation does not prove the keys are valid. Browser origins, the backend hostname and actual provider accounts have not been provisioned or approved here.

### Operational issues to resolve before release

1. **Hosted authorization.** Verify server-only RPC execution and Auth account cascade permissions. Migration 003 deletes Admin identities through the managed Auth table. Confirm permitted behaviour with disposable identities. Verify revocation and concurrent last-Admin protection with two database connections. Management sessions are independent of provider sign-out.
2. **Upload lifetime and cleanup.** The read signer requests 600 seconds. [Supabase signed upload permissions](https://supabase.com/docs/reference/javascript/storage-from-createsigneduploadurl) last two hours. The application deadline is measured from reservation. Re-signing on retry can extend a provider capability beyond the application deadline. Test late uploads, stale links, interrupted transfers and orphan cleanup before release. Cleanup runs on subsequent reservations and can remain queued while idle. Actual object size can differ from declared bytes until checked.
3. **Origin and proxy limits.** In-process login and upload limits use req.ip. With unverified proxy hops, multiple clients can share one limit. Verify forwarding on the approved platform and test a realistic shared classroom network before tuning. Run both portals through a real cold start. No hosted restart time was measured.
4. **Acceptability and privacy.** Roll selection does not prove identity. Forwarded links permit class access and replacement. Confirm link distribution, local clearing on shared devices and permission for temporary PowerPoint URLs to reach the Office viewer. File checks cover signatures and markers, not comprehensive validation or malware scanning.
5. **Release baseline and recovery.** Record a reviewed commit and lockfiles after checking for secrets. Prepare database and object recovery on disposable infrastructure. Rehearse restoring both together, including presentation pointers. Do not treat reverting a frontend build as reversing a data migration. Keep the prior application build and matching schema recovery point available.
6. **Go/no-go.** Obtain representative file sizes, confirm usage and acceptable availability, complete the integration checklist and document evidence. Require explicit owner approval before any deployment or live database change. Automatic conversion and phone remote remain deferred.

## Reproduce the local checks

The commands below assume dependencies are installed in each project. Build directories are ignored. Use Node 24 and local Chrome. No hosted credentials are needed. Leave VITE_API_BASE_URL unset when building local test artifacts.

- In backend run `npm run typecheck` and `npm test`.
- In management-portal run `npm run typecheck`, `npm run build -- --outDir .release-test` and `node --test tests/*.test.mjs`.
- In student-portal run `npm run typecheck`, `npm run build -- --outDir .release-test` and `npm run test:board`.
- From the project root run `node --test backend/tests/release.mjs` after both release builds. This opt-in suite uses loopback servers only. The illustrative Render hostname is used for configuration assertions only.
- In each package run `npm audit --omit=dev` to refresh production advisory results. This contacts the public npm registry.
