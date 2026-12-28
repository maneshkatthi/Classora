# Phase 1 backend foundation

> Historical Phase 1 record. [Phase 2](PHASE_2.md) supersedes the CR session deadline and portal status. See the [pending verification checklist](SUPABASE_CHECKLIST.md).

## Scope and evidence

Local implementation and isolated tests passed. No hosted resources were created, no live database was accessed and nothing was deployed. Neither portal was edited. Existing legacy Admin screens are still present in source. The API supplies no dashboard, reset, user editing or CR privileges for Admin. The four cards and their operations belong to later work.

The backend uses Node 24.2+ with native TypeScript execution, Express 5 and built-in fetch. Express is the only direct production dependency. Both existing Vite proxies expect port 4000. Use same-origin /api routing. No permissive CORS, persistent worker, file proxy or paid service is required by this foundation. Hosting quotas, proxy topology and cold starts still need measurement before deployment.

## Reproduce offline tests

From backend with dependencies installed, run `npm run typecheck` and `npm test`. For a fresh checkout install the lockfile with `npm ci --ignore-scripts` first. The suite creates disposable in-memory PostgreSQL using PGlite, substitutes the Auth and Storage catalog tables, runs the migration and sends real loopback HTTP requests. A local transport substitutes for Supabase Auth and PostgREST, executing the RPC under service_role. Tests do not read backend/.env.

Nine tests passed including the parent integration suite. Coverage includes startup rejection, configuration, provider errors, API envelopes, request size and syntax, login throttling, unaffiliated accounts, both roles, unauthorized and excluded routes, expiry, rotation, logout, deactivation, SQL grants, bucket privacy flag, bootstrap and final-Admin protection including cascaded deletion. Single-connection testing does not establish multi-transaction behaviour.

## Local Supabase integration procedure

Requires a working Docker engine and Supabase CLI. Neither was available during this run. Use a fresh local project only. From the project root run `supabase start` using the included config and migration. Do not link a hosted project. Check the API URL is loopback. Copy backend/.env.example to backend/.env and supply the local publishable and secret keys (legacy local anon and service_role JWTs are supported). Keep keys outside both frontend environments. From backend run `npm start`. The health endpoint only tests HTTP liveness.

With signups disabled, use the local Auth operator interface to create a confirmed test account. In the local SQL editor as database owner invoke `select classora.bootstrap_admin('<confirmed-auth-uuid>'::uuid, 'Classora Admin');` after replacing the placeholder. This is a one-time operator action. No password, email or account creation capability is embedded in the portal. For isolated CR tests use a second confirmed Auth UUID and insert a disposable CR into classora.management_users through the local SQL editor. Never seed production credentials.

Before sign-off on the full stack, verify real Auth password grants, PostgREST RPC grants, secret-key handling, private bucket object denial, login and logout in the management client, and concurrent deletion attempts from two independent connections with two disposable Admins. Exactly one removal may succeed. Confirm anonymous browsing once the roster and file endpoints exist. No Phase 2 data is included.

## Session and safety model

The API verifies passwords through Supabase Auth. It discards provider tokens and returns an opaque Classora bearer token using the existing LoginResponse fields. PostgreSQL stores only a SHA-256 digest. Every authenticated request checks the active management role and confirmed, non-deleted, unbanned Auth account. A role update invalidates existing Classora sessions. Logout removes the current Classora session. External provider sign-out alone does not revoke this separate app token. Disable management access to revoke all app sessions for a user.

Sessions expire after 30 minutes without authenticated requests or at the earlier of provider expiry and one hour. Refresh rotates the bearer without extending that hard deadline. The existing client does not automatically refresh. Login removes expired sessions. The in-process login limit allows ten requests per IP per minute window, supplementary to provider limits. Configure trusted proxy handling only after verifying deployment topology. Multi-instance deployments need shared enforcement.

The migration creates a private schema, role-triggered session revocation, a serialized active Admin count, a private event table and a service-only session function. Only the bootstrap operator can establish the first Admin through the private function. The database rejects a transition from one active Admin to zero. Later deletion handlers must map LAST_ADMIN to HTTP 409. The migration creates an empty private bucket and grants no client object policies. File transfer and cleanup belong to later phases.

## Files

- Root .gitignore and local Git initialization. No commit, staging or remote.
- backend/package.json, package-lock.json, tsconfig.json and .env.example.
- backend/src/config.ts, server.ts, app.ts and auth.ts.
- backend/tests/foundation.test.ts.
- supabase/config.toml and supabase/migrations/202612270001_foundation.sql.
- This report, API plan and roadmap.
