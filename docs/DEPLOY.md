# Classora deployment guide

Start with an isolated staging project after owner approval. Keep production disconnected until the [release checks](SUPABASE_CHECKLIST.md) and [classroom rehearsal](TEACHMINT_ACCEPTANCE.md) are signed off. These instructions do not publish anything automatically.

## 1. Verify the source locally

Use Node 24.2 or newer in the 24.x line and desktop Chrome. Run from the repository root with no local overrides in portal environment files.

```sh
npm --prefix backend ci
npm --prefix management-portal ci
npm --prefix student-portal ci
node verify-release.mjs
```

For the two extra file tests, [prepare the synthetic fixtures](CLASSROOM_BROWSER.md) and run `node verify-release.mjs --files`. The command checks types, builds both portals and runs local tests. The [isolated provider tests](ISOLATED_SUPABASE.md) and [timed tests](DURATION_TESTS.md) require separate disposable infrastructure.

Review the release commit for all four migrations, both vercel.json files and check-origin.mjs guards, backend changes and all three lockfiles. Exclude secrets, classroom data, build outputs and logs. Keep auto-deploy off until release approval.

## 2. Prepare a fresh Supabase project

Disable public signups, enable email/password login for provisioned accounts and expose only public through the Data API. Keep classora private. Run each SQL file in supabase/migrations once in filename order, stopping on error.

1. 202612270001_foundation.sql
2. 202612270002_classroom.sql
3. 202612270003_management.sql
4. 202701010004_upload_grants.sql

Verify classora-private is private and browser roles cannot invoke the management or classroom RPCs. Create a confirmed first Admin in Auth, copy its UUID and run once in the SQL editor after replacing both placeholders.

```sql
select classora.bootstrap_admin('<confirmed-user-uuid>'::uuid, '<display-name>');
```

Provision confirmed CR candidates in Auth separately. Assign CR in the Admin portal. Students need no Auth accounts.

For an existing database, back up both database and private objects and rehearse recovery first. Stop old writers, wait at least 130 minutes after the last old grant, check for unfinished transfers and reconcile existing orphan objects before switching. Migration 004 cannot revoke previously issued tokens. Keep the new backend paired with 004.

## 3. Configure the three services

| Service | Repository root | Build | Runtime or output |
|---|---|---|---|
| Render Node web service | backend | npm ci --omit=dev | npm start |
| Vercel student site | student-portal | npm run build | dist |
| Vercel management site | management-portal | npm run build | dist |

Use Node 24.x on all three. On Render alone set SUPABASE_URL to the HTTPS project origin and set SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY from that same project. Use the provided PORT. Check GET /api/v1/health for process liveness. A successful login is still needed to verify Auth and SQL.

On both Vercel projects set CLASSORA_API_ORIGIN to `https://classora-api.onrender.com` in Production only. Leave VITE_API_BASE_URL unset. Keep the vercel.json build command and automatic Vercel system environment variables enabled. The guard checks the literal rewrite destination and rejects preview builds. If the host changes, update both rewrites and the production variables together. Never put Supabase secrets into a frontend build.

### Uptime monitoring

After deployment, configure an HTTPS GET monitor for `https://<service>.onrender.com/api/v1/health`. Expect HTTP 200 and JSON with `data.status` equal to `ok`. HEAD also returns 200 without a body. No credentials are required. This endpoint checks only the Express process. It does not test Supabase or the portals.

## 4. Check staging before sharing links

- From each portal check /api/v1/health returns JSON. Refresh a deep link, verify login, logout, authorization and idempotency headers through the proxy, then repeat after a cold start.
- Verify exactly Assign CR, Remove CR, Delete Subject and Delete Admin. Check last-Admin protection and direct CR route denial. Use synthetic accounts and files.
- Exercise a passwordless upload, interrupted retry, download, PDF offline reopen and deletion. Inspect private object cleanup and quota usage. Check current free allowances, usage alerts and provider restrictions against expected classroom traffic.
- Record the commit, migration versions and recovery point. If checks fail, stop writes, keep links private and restore a tested compatible application, database and object set together. Reverting only the portal cannot undo database changes.

See [Phase 5](PHASE_5.md) for hosting limits, privacy and approval gates.
