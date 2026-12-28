# Classora — Team Roles & Collaboration Structure

> **Admin scope override** — [Four-card requirements](../docs/FEATURES.md#admin), [API restrictions](../docs/API_PLAN.md#admin-boundaries) and [implementation and acceptance plan](../docs/ROADMAP.md#admin-implementation-plan) supersede all conflicting Admin instructions below. Broader Admin features, APIs and release checks are historical only. No additional Admin feature is authorized.

> **Status:** Proposed initial role assignment — subject to approval or reassignment by the Project Owner at any time.

This document defines the collaboration model, module ownership boundaries, workflow, handover protocol, and escalation rules for the three AI coding agents working on the **Classora** (`class ppt/`) repository: **Antigravity**, **OpenCode**, and **Cursor**.

Read [AGENTS.md](../AGENTS.md) and [docs/TASK_OWNERSHIP.md](../docs/TASK_OWNERSHIP.md) before starting any task.

---

## 1. Proposed Initial Role Structure

The roles below map the three AI coding agents onto the functional areas defined in [docs/TASK_OWNERSHIP.md](../docs/TASK_OWNERSHIP.md). This is an initial proposed arrangement that the Project Owner may modify as needed.

### 1.1 Antigravity — Backend & Infrastructure Owner

- **Maps to `docs/TASK_OWNERSHIP.md` areas:** Backend / Platform, Backend / Management, Storage & Media, Security & Operations, Database / Security.
- **Owned Paths:**
  - `backend/` (`src/app.js`, `src/server.js`, `src/config/`, `src/middleware/`, `src/routes/`, `src/services/`, `src/utils/`, `tests/`, `package.json`, `.env.example`)
  - `docs/database/migrations/` (`001_foundation.sql` – `011_zip_export_start_fix.sql` and future approved migrations)
  - `docs/database/tests/` (`01_audit_schema_and_privileges.mjs` – `04_default_privileges_and_triggers_check.mjs`)
- **Primary Responsibilities:**
  - Express.js REST APIs (`/api/v1/*`) and modular route handlers.
  - Backend services (`resetInfrastructure.service.js`, `resetExecution.service.js`) and middleware (`auth.js`, `cors.js`, `errorHandler.js`, `requestId.js`, `validate.js`).
  - Supabase integration (`@supabase/supabase-js`, Supabase Auth verification, `seminar-files` storage capabilities).
  - PostgreSQL queries (`withServiceRoleTx` in `src/config/db.js`) and database migrations.
  - Authentication, CR/Admin authorization, and `system_write_gate` safeguards.
  - Storage, TUS upload session/commit infrastructure, magic-byte validation, presentation viewer payloads, and async ZIP export jobs.
  - Backend automated tests (`node --test --test-concurrency=1 tests/*.test.js`).
  - Backend environment and deployment configuration.
- **Restrictions:**
  - Do not independently change frontend implementations in `student-portal/` or `management-portal/`.
  - Coordinate any `/api/v1` API contract, payload, or status-code changes with OpenCode before modifying them.
  - Never modify already-applied migrations (`001`–`011`) or execute production migrations or destructive database/storage operations without explicit Project Owner approval.

---

### 1.2 OpenCode — Frontend & Integration Owner

- **Maps to `docs/TASK_OWNERSHIP.md` areas:** Frontend (Student), Frontend (Management).
- **Owned Paths:**
  - `student-portal/` (`src/pages/`, `src/components/`, `src/lib/`, `src/styles/`, `src/types/`, `public/`, `index.html`, `vite.config.ts`, `tsconfig.json`, `vercel.json`, `package.json`, `.env.example`)
  - `management-portal/` (`src/pages/`, `src/components/`, `src/context/`, `src/lib/`, `src/styles/`, `src/types/`, `index.html`, `vite.config.ts`, `tsconfig.json`, `vercel.json`, `package.json`, `.env.example`)
- **Primary Responsibilities:**
  - Student & Smart Board Portal (`student-portal/`): roll-number selection, dashboard, `uploadManager.ts` / `tus-js-client` resumable uploads, class presentation browsing, and fullscreen Smart Board `PresentationViewerPage`.
  - Admin & CR Management Portal (`management-portal/`): login & session handling, student roster & CSV import, subject management & locking, topic allocations, submissions & readiness tracking, `ZipExportModal`, `AdminActivityLogsPage`, `AdminUsersPage`, `AdminSystemPage`, and `AdminSystemResetPage`.
  - React components, UI primitives (`components/ui/`), Tailwind CSS v4 styling, responsive layouts, and classroom Smart Board accessibility.
  - Frontend state management (`ManagementDataContext.tsx` and page/component state).
  - Backend API integration (`lib/api.ts` and `types/api.ts` in both portals).
  - Upload and presentation-viewer user experience (`NATIVE_PDF`, `PDF_PREVIEW`, `OFFICE_VIEWER`, `DOWNLOAD_FALLBACK`).
  - Frontend typechecking and production builds (`npm run typecheck && npm run build`).
- **Restrictions:**
  - Do not independently modify backend APIs (`backend/`), database schemas, or migrations (`docs/database/`).
  - Coordinate required backend endpoints, response shapes, or error codes with Antigravity.
  - Never expose server-side secrets (`SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `TEST_DATABASE_URL`, `DESTRUCTIVE_WIPE_SECRET`) in frontend code; use `VITE_*` public variables only.

---

### 1.3 Cursor — Independent QA & Architecture Reviewer

- **Maps to `docs/TASK_OWNERSHIP.md` areas:** Cross-cutting independent verification across all modules (no default implementation ownership).
- **Primary Responsibilities:**
  - Independent code reviews across `backend/`, `student-portal/`, `management-portal/`, and `docs/database/`.
  - Architecture consistency checks against [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/DB_Architecture.md](../docs/DB_Architecture.md), and [docs/PROJECT_REQUIREMENTS.md](../docs/PROJECT_REQUIREMENTS.md).
  - Security and regression reviews (auth boundaries, `system_write_gate`, magic-byte checks, opaque storage keys, secret hygiene).
  - Test strategy and test coverage assessment (`backend/tests/*.test.js` and `docs/database/tests/*.mjs`).
  - API contract verification between `backend/` routes, [docs/API_DOCUMENTATION.md](../docs/API_DOCUMENTATION.md), and frontend `lib/api.ts` / `types/api.ts`.
  - Cross-module integration review and production-readiness assessment.
  - Identification of bugs, edge cases, and operational risks.
- **Restrictions:**
  - Default to **read-only review**.
  - Do not modify implementation files while reviewing.
  - Do not approve its own implementation work (if explicitly assigned an implementation task by the Project Owner, another agent or the Project Owner must review it).
  - When fixes are required, report the exact issue, affected file(s)/line(s), and recommended owner (Antigravity or OpenCode).
  - Any implementation changes by Cursor require explicit assignment from the Project Owner.

---

## 2. Ownership Rules

1. **Single primary owner:** Every task must have one clearly identified primary owner.
2. **No unauthorized takeover:** Other agents may review or assist, but must not independently take over an assigned task.
3. **Owner accountability:** The primary owner is responsible for implementation, verification, and reporting.
4. **Shared files require coordination:** Changes to shared files (such as `docs/API_DOCUMENTATION.md`, `docs/ARCHITECTURE.md`, `AGENTS.md`, or `project-management/*`) require coordination with affected owners and Project Owner approval where appropriate.
5. **Cross-boundary contract changes:** Database migrations and `/api/v1` API contract changes require coordination between Antigravity and OpenCode before implementation.
6. **Independent verification:** Cursor should independently verify completed work wherever practical.
7. **Final authority:** The Project Owner has final authority over architectural decisions, task assignments, and releases.

---

## 3. Collaboration Workflow

1. **Task definition:** User (Project Owner) defines the task and assigns or confirms the primary owner.
2. **Inspection:** Primary owner inspects the relevant code, migrations, Git status, and documentation.
3. **Plan:** Owner explains the implementation plan and lists affected files.
4. **Approval:** User approves significant, destructive, or cross-module changes before implementation begins.
5. **Implementation:** Owner implements the task within its assigned ownership boundaries.
6. **Verification:** Owner runs relevant checks (`node --test --test-concurrency=1 tests/*.test.js`, `npm run typecheck && npm run build`, or `docs/database/tests/*.mjs`) and reports exact results.
7. **Independent review:** Cursor independently reviews the implementation when appropriate.
8. **Remediation:** Owner addresses review findings and re-runs verification.
9. **Completion:** User decides whether the task is complete.

**Parallel work rule:** Parallel work is permitted only when tasks are genuinely independent and file ownership boundaries do not overlap.

---

## 4. Handover Protocol

Whenever an agent hands work off to another agent (for implementation continuation, integration, or review), it must provide a structured handover containing:

1. **Task Identifier and Objective:** Task name/ID and what it aims to achieve.
2. **Work Completed:** Summary of implemented changes.
3. **Files Modified:** Exact repository paths created or modified.
4. **API or Schema Changes:** Any `/api/v1` endpoint, payload, error format, environment variable, or database schema/migration changes.
5. **Tests Executed and Results:** Exact commands run and whether each passed, failed, or could not be run (with reason).
6. **Known Issues:** Any remaining bugs, edge cases, or unverified paths.
7. **Remaining Work:** Outstanding steps needed to complete the feature or fix.
8. **Action Expected from Receiving Agent:** Exact next action required (e.g., integrate endpoint in `student-portal/src/lib/api.ts`, or perform security/regression review).

---

## 5. Disagreement and Escalation

- **Conflicting implementation recommendations:** If two agents propose different designs or approaches, both must document the trade-offs concisely and escalate to the Project Owner for a decision.
- **Issue outside ownership:** If an agent discovers a bug or missing capability outside its owned files, it must report the finding with reproduction details and hand it off to the responsible owner rather than editing the other owner's files.
- **Shared API or schema change required:** If a task requires changing a `/api/v1` contract or PostgreSQL schema, the requesting agent must pause before altering shared contracts, coordinate with the counterpart owner (Antigravity ↔ OpenCode), and obtain Project Owner approval for breaking or architectural changes.
- **Blocked or incomplete task:** If an agent cannot complete an assigned task (e.g., missing credentials, ambiguous requirements, or cross-module dependency), it must stop, report the exact blocker, and request guidance.
- **Critical security or data-integrity finding:** If a reviewer (such as Cursor) identifies a critical security, secret-exposure, auth-bypass, or data-integrity issue, it must immediately flag the severity, affected files, and recommended owner, and halt release approval until resolved and re-verified.

The Project Owner makes all final decisions. Agents must never silently override approved architectural decisions (such as the finalized decisions in [docs/DB_Architecture.md](../docs/DB_Architecture.md)).

---

## 6. Flexibility & Workspace Isolation

Roles are operational responsibilities, not permanent restrictions. The Project Owner may reassign agents at any time based on:

- **Task complexity**
- **Agent capability**
- **Availability**
- **Workspace access**
- **Project phase**

**Workspace & Git boundary rule:** Do not assume that an agent can access another agent's local workspace, uncommitted changes, environment files, or local Git branches. All handovers and coordination must be explicit through documented artifacts, committed/merged branches, or user-relayed context.
