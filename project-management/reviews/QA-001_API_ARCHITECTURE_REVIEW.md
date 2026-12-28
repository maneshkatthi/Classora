# QA-001 — API and Architecture Review

**Date:** 2026-12-05  
**Method:** Static comparison of the assigned documents, `backend/src/routes/*.js`, `backend/src/app.js` mounts, and the portal API clients (`student-portal/src/lib/api.ts`, `management-portal/src/lib/api.ts`, and their `types/api.ts` payloads). No HTTP calls were executed. Modal and page components were not re-opened.

Mounted paths, methods, bearer auth, the `{ success, data, meta }` envelope, and the live client calls agree for auth, health, students, subjects, completion, public reads, upload session create/heartbeat/complete/cancel, presentation view/download/delete, topic allocation, ZIP export, activity logs, admin users, settings, health, and `/admin/reset/*`.

## 1. Prior findings rechecked

These were already reported in the same-day cross-document audit. Status only:

| Prior finding | Still unresolved? |
|---|---|
| Viewer order: approved U10 text stops at download; the handler returns `OFFICE_VIEWER` before `DOWNLOAD_FALLBACK` | Yes. `presentations.routes.js` comment at lines 87–93 omits Office Online; lines 179–204 return it. `docs/API_DOCUMENTATION.md` Module 6 (lines 313–316) stops at `DOWNLOAD_FALLBACK`. `docs/ARCHITECTURE.md` line 66 and `project-management/ARCHITECTURE.md` §5 describe `OFFICE_VIEWER` as a normal mode. |
| Design wipe API versus mounted four-mode reset | Yes, as documentation. Clients and `adminReset.routes.js` use `/api/v1/admin/reset/*`, `backup_reference`, and four operation slugs. `docs/API_DOCUMENTATION.md` Module 13 (lines 471–483) still specifies `/admin/wipe/*`, phrase `DELETE ALL CLASS DATA`, `backup_confirmed`, abort, and resume. No abort or resume route is registered. |
| `API_CONTRACTS.md` §H and `project-management/ARCHITECTURE.md` §5 still say `RESET_SERVICE_AVAILABLE = false` and cite `SYSTEM_RESET_COMPLETED` | The sentences are still in those files (contracts lines 233–234; architecture line 94). `GET /admin/reset/status` still returns `execution_enabled: true` (`adminReset.routes.js` line 83). The reset page was not in this file list, so that page was not re-read. |
| `GET /management/presentations/recoverable` and `POST .../restore` called but not mounted | Yes. See defect D-01. |
| `docs/ARCHITECTURE.md` says CRs upload with `tus-js-client`; agent architecture says Management modals use a manual TUS PATCH | The two sentences still disagree (`docs/ARCHITECTURE.md` line 64; `project-management/ARCHITECTURE.md` §8). The modal files were not re-opened. |
| Topic files: contracts say PDF; design doc and complete-handler accept PDF, XLS, XLSX, DOC, DOCX | Yes. `API_CONTRACTS.md` line 151 versus `uploads.routes.js` lines 442–451 and `docs/API_DOCUMENTATION.md` lines 371–375. |
| `429 RATE_LIMITED` and open-session caps are specified and not present on these routes | Yes. No `429` appears under `backend/src/routes/`. `docs/API_DOCUMENTATION.md` still names rate limits (for example login line 127 and upload caps line 245). |

## 2. Confirmed defects

### D-01 — Management client calls recovery routes that are not mounted

- **Severity:** High
- **Files:** `management-portal/src/lib/api.ts` lines 478–499; `backend/src/app.js` lines 29–41; `backend/src/routes/presentations.routes.js` (view, download, preview-status, delete only)
- **Expected:** `GET /api/v1/management/presentations/recoverable` and `POST /api/v1/management/presentations/:versionId/restore` exist, or the client does not call them.
- **Actual:** `listRecoverablePresentations` and `restorePresentation` call those paths. Neither `app.js` nor `presentations.routes.js` registers them. The request falls through to `notFoundHandler`.
- **Recommended action:** Choose one contract and apply it: mount the two routes, or remove the client methods. `API_CONTRACTS.md` §E.6 and §H already record the gap. This review does not choose which side changes.

### D-02 — PDF `preview_status` disagrees between the list and the preview-status route

- **Severity:** Medium
- **Files:** `backend/src/routes/public.routes.js` lines 196–198; `backend/src/routes/presentations.routes.js` lines 297–301
- **Expected:** One meaning of `preview_status` for a native PDF.
- **Actual:** The public presentation list sets `preview_status` to `ready` when the PDF object is available. `GET /presentations/:versionId/preview-status` returns `not_required` for `detected_format === 'PDF'`.
- **Recommended action:** Make both responses use the same value for a native PDF, and state that value in `API_CONTRACTS.md` §E.4 and §E.6. Neither client calls `preview-status` today (`API_CONTRACTS.md` line 142).

## 3. Documentation inconsistencies

These do not break the current clients. The clients match the route schemas. `API_CONTRACTS.md` says it describes mounted behavior, so the mismatches below are in that current-contract document or in architecture text.

### C-01 — Upload session body and heartbeat field in the current contract do not match the route or the clients

- **Severity:** High
- **Files:** `project-management/API_CONTRACTS.md` lines 130–131; `backend/src/routes/uploads.routes.js` lines 16–22 and 31–35; `student-portal/src/lib/api.ts` lines 110–143; `management-portal/src/lib/api.ts` lines 434–448
- **Expected:** Contract fields are the fields Zod accepts.
- **Actual:** The contract lists `mime_type`, `file_size_bytes`, and heartbeat `{ bytes_uploaded }`, and allows `idempotency_key` in the body. The route requires `purpose: 'PRESENTATION'`, `roll_number`, `subject_id`, `original_filename`, `expected_size_bytes`, header `Idempotency-Key`, and optional heartbeat `bytes_received_reported`. Both clients send the route shape. `docs/API_DOCUMENTATION.md` lines 230–238 matches the route, not `API_CONTRACTS.md`.
- **Recommended action:** Replace the §E.5 request columns with the schema and client fields.

### C-02 — Subject update field name in the current contract is not the field the route accepts

- **Severity:** High
- **Files:** `project-management/API_CONTRACTS.md` line 112; `backend/src/routes/subjects.routes.js` lines 33–42; `management-portal/src/lib/api.ts` lines 362–370
- **Expected:** `PATCH /management/subjects/:subjectId` documents `student_uploads_enabled`.
- **Actual:** The contract says `student_uploads_locked`. The route refine accepts `name` and/or `student_uploads_enabled`. The client sends `student_uploads_enabled`. A body built only from the contract fails validation.
- **Recommended action:** Change the contract column to `student_uploads_enabled`.

### C-03 — Contract auth notes overstate CR bearer use on delete and upload-session follow-ups

- **Severity:** Medium
- **Files:** `project-management/API_CONTRACTS.md` lines 33–34 and 144; `backend/src/routes/presentations.routes.js` lines 18–23 and 316–322; `backend/src/routes/uploads.routes.js` lines 101–106, 306, 353, 705, 764
- **Expected:** Notes match the handlers.
- **Actual:** §C says `DELETE /presentations/:versionId` uses `resolveOptionalManagementAuth`. The delete handler does not import it. It always requires body `roll_number` and checks that roll against the version. §C also says `X-Upload-Session-Secret` is required only when the caller is not CR/Admin. Heartbeat, complete, cancel, and `GET /:sessionId` always require the secret. `docs/API_DOCUMENTATION.md` lines 225 and 330–332 repeat the “CR/Admin may omit `roll_number`” and “secret or CR/Admin auth” rules. `studentApi.deletePresentation` sends `roll_number` and matches the route. `managementApi` has no presentation-delete method.
- **Recommended action:** Describe delete as roll-number gated, and describe the upload secret as always required.

### C-04 — `docs/API_DOCUMENTATION.md` still specifies routes and bodies the server does not implement

- **Severity:** Medium
- **Files:** `docs/API_DOCUMENTATION.md` lines 159–160, 327–328, 391, 427, 471–483; corresponding absences in `backend/src/routes/`
- **Expected:** Either the design doc is labeled historical at each stale module, or the routes exist.
- **Actual, beyond the wipe and restore items already listed in §1:**
  - Student import preview is documented as a multipart CSV/XLSX upload. `students.routes.js` lines 41–49 accept JSON `csv_text` or `roll_numbers`. `managementApi.previewStudentImport` sends `{ csv_text }` (`api.ts` lines 327–333). There is no XLSX parse in that handler (lines 155–159).
  - `GET /api/v1/management/subjects/:subjectId/students/:studentId/activity` is documented and is not mounted. No client calls it.
  - `DELETE /api/v1/management/subjects/:subjectId/topic-allocations` (bulk history) is documented and is not mounted. The client deletes one version (`api.ts` lines 554–561), which is mounted.
- **Recommended action:** Mark Module 2 import, Module 7 restore, Module 9 bulk delete, Module 11 per-student activity, and Module 13 wipe as design-only until a decision replaces them. `project-management/ARCHITECTURE.md` line 172 already says the design doc is pre-implementation; the module text itself still reads as the API.

### C-05 — Architecture text calls topic handling “PDF” and “restore”

- **Severity:** Low
- **Files:** `docs/ARCHITECTURE.md` line 52; `project-management/ARCHITECTURE.md` line 90; `topicAllocations.routes.js` lines 311–338
- **Expected:** The words match the routes.
- **Actual:** Both architecture docs say topic upload is a PDF and that versions are restored. The mounted topic routes are list, upload-session, publish, unpublish, and delete. Publish accepts `draft`, `superseded`, and `unpublished` (republish). There is no topic restore route. File types are the set in D-01’s related prior row (complete-handler formats), not PDF only.
- **Recommended action:** Say “republish” instead of “restore”, and list the formats the complete handler accepts.

### C-06 — Activity-log query columns in the current contract are narrower than the route and the client

- **Severity:** Low
- **Files:** `project-management/API_CONTRACTS.md` line 177; `adminActivityLogs.routes.js` lines 244–261; `management-portal/src/lib/api.ts` lines 242–253
- **Expected:** The contract lists the filters the client sends.
- **Actual:** The route and client also use `search`, `category`, `startDate`, and `endDate`. The contract lists only `cursor_seq`, `limit`, `action`, `actor_type`, `outcome`, `roll_number`, and `subject_name`.
- **Recommended action:** Add the four query fields to §E.10.

## 4. Unresolved owner decisions that still block a single API story

This review does not approve or close these. They remain open because the documents and the handler still disagree:

1. **Viewer order.** Keep `OFFICE_VIEWER` ahead of download, or change `presentations.routes.js` lines 179–204 so download is next after `PDF_PREVIEW`. `docs/API_DOCUMENTATION.md` Module 6 and the route comment describe the second option. `docs/ARCHITECTURE.md` line 66 describes the first.
2. **Whether `/admin/reset` supersedes `/admin/wipe`.** Clients follow reset. Module 13 does not.
3. **Whether recovery HTTP routes should be added or the Management client methods removed.** D-01.
4. **Whether Express rate limits and session caps remain required.** Specified in `docs/API_DOCUMENTATION.md`, absent from these routes.

`PDF_PREVIEW` is still conditional in code (returned only when a ready preview object exists, `presentations.routes.js` lines 148–177). Both architecture docs already say “if converted.” That part is consistent. Whether conversion must exist in production is outside this file list.

## 5. Out of scope and not re-verified

UI copy, page-level reset flags, upload modal `fetch` calls, database migrations, and runtime or hardware checks were not inspected. `GET /uploads/sessions/:sessionId` and `GET /presentations/:versionId/preview-status` are mounted and have no client method. That matches `API_CONTRACTS.md` lines 134 and 142.

## 6. Completion note

No application code and no existing documentation were modified. The only file added is this report.
