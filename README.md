# Classora

Classora helps a class collect seminar presentations, open them on a shared smart board and track who still needs to present.

**[Student portal](https://uploadppt.vercel.app/)** · **[CR and Admin sign-in](https://ececr.vercel.app/)**

## Using Classora

1. **Before class**, the class representative (CR) imports the roster, creates subjects and publishes topic allocations. Students search by roll number, check the full match and upload a PDF, PPT or PPTX up to 25 MiB.
2. **On the board**, open the student portal, choose the presenter and select **Present**. Presentations can run in any order. For unreliable connections, prepare PDFs while online and confirm they open offline on the same browser profile. PowerPoint viewing needs internet access.
3. **After class**, the CR records seminar progress, reviews pending uploads and presentations separately, and can export a subject ZIP. Clear offline copies on shared devices when the class no longer needs them.

The Admin page has exactly four operations — **Assign CR**, **Remove CR**, **Delete Subject** (including its presentations) and **Delete Admin**. The last active Admin is protected. Admins cannot use CR management routes.

> **Privacy** — Students do not sign in. A roll number selects a record and does not prove identity. Anyone with access to the student portal can potentially view or replace presentations. Use only material approved for sharing. Private storage and short-lived links do not make the portal confidential.

## Repository

| Directory | Responsibility | Local address |
| --- | --- | --- |
| [student-portal](student-portal/) | React and Vite student interface, resumable uploads, PDF viewer and offline storage | http://localhost:5173 |
| [management-portal](management-portal/) | React and Vite CR and Admin interface | http://localhost:5174 |
| [backend](backend/) | Node.js and Express API, access checks, signed file permissions and verification queue | http://localhost:4000/api/v1 |
| [supabase](supabase/) | PostgreSQL migrations, Auth and private Storage configuration | Local Supabase CLI stack |

The browser transfers files directly to Supabase Storage using backend-issued permissions. Each API process verifies up to two files at once and queues up to ten additional checks. [Shared-IP tests](docs/CLASSROOM_BROWSER.md) cover ten concurrent student uploads and a board session on loopback.

## Local development

Use Node.js 24.x (24.2 or later), npm, Docker and the Supabase CLI. Run these commands from the repository root in a fresh checkout.

```sh
npm --prefix backend ci
npm --prefix student-portal ci
npm --prefix management-portal ci
supabase start
```

Copy [backend/.env.example](backend/.env.example) to `backend/.env`. Use the **local** values from `supabase status` for `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`. Keep the secret key on the backend. Leave `VITE_API_BASE_URL` unset so both Vite servers proxy API requests to port 4000.

Start each service in its own terminal.

```sh
npm --prefix backend start
npm --prefix student-portal run dev
npm --prefix management-portal run dev
```

Check [API health](http://localhost:4000/api/v1/health). A successful response confirms the Express process is running. For a fresh local stack, follow the [first Admin instructions](docs/DEPLOY.md#2-prepare-a-fresh-supabase-project) using local Auth and SQL. The CLI already applies the migrations on first start. Assign a confirmed CR account before adding a test roster.

## Testing and deployment

With desktop Chrome installed, run `node verify-release.mjs` from the root for type checks, production builds and local regression tests. For classroom file tests, [generate the synthetic fixtures](docs/CLASSROOM_BROWSER.md) and run `node verify-release.mjs --files`. Run `node --test backend/tests/shared-ip.mjs` separately for the concurrency test.

- [Deployment guide](docs/DEPLOY.md) covers Supabase, Render and the two Vercel projects. A commit subject containing `[skip vercel]` skips both portal builds.
- [API contract](docs/API_PLAN.md) and [feature decisions](docs/FEATURES.md) describe role boundaries and workflows.
- [Integration checklist](docs/SUPABASE_CHECKLIST.md) and [Teachmint acceptance plan](docs/TEACHMINT_ACCEPTANCE.md) track remaining validation. Local simulation does not establish physical-board performance.

Keep real rosters, presentations, completed classroom worksheets and credentials out of Git. Run provider integration tests only on disposable local infrastructure.
