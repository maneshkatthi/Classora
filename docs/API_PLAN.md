# Classora REST contract

## Phase 1 implemented locally

All endpoints below use /api/v1. Responses carry success, data or error, and meta with request_id and timestamp_ist. See [session rules and verification](PHASE_1.md).

| Method and route | Contract |
|---|---|
| GET /health | Public liveness only, status ok |
| POST /auth/login | Email and password JSON. Returns access_token, expires_at and user with id, display_name, role and is_active |
| GET /auth/me | Bearer required. Returns user |
| POST /auth/refresh | Valid bearer required. Returns a rotated login response with the same absolute expiry |
| POST /auth/logout | Valid bearer required. Revokes current session and returns logged_out true |

The bearer is an opaque Classora session issued after Supabase password authentication. Invalid sessions return 401. The /admin prefix requires ADMIN and /management and /cr require CR. Unimplemented handlers return 404 after applicable guards. Login can return 400, 413, 415, 429 or 503 for input, size, encoding, throttling or dependency failures.

## Phase 2 implemented locally

The base is /api/v1. [Phase 2](PHASE_2.md) defines the revised CR session limit, transfer accounting and verification boundaries.

| Access | Routes | Contract |
|---|---|---|
| Class | GET /public/status, /public/students, /public/subjects | Availability flags, active roster and subjects |
| Class | GET /students/:id/dashboard | Current roll and rows containing subject and nullable current presentation |
| Class | GET /public/subjects/:id/presentations, /public/subjects/:id/topic-allocation | Current files with optional roll_number filter, or published allocation only |
| Class | GET /presentations/:versionId/view or /download | Current version only, signed URL and viewer or filename |
| Class or CR | POST /uploads/sessions | Idempotency-Key UUID, purpose PRESENTATION, roll_number, subject_id, original_filename, expected_size_bytes. Student requests also require student_id and expected_version_id (null for first upload). CR sends bearer. |
| Session holder | POST /uploads/sessions/:id/heartbeat, /cancel or /complete | X-Upload-Session-Secret and matching CR bearer for management transfers. Completion is idempotent. |
| CR | GET or POST /management/students, PATCH /management/students/:id | Optional active filter, create roll, change roll_number or is_active |
| CR | POST /management/students/import/preview or /commit | csv_text preview or roll_numbers batch |
| CR | GET or POST /management/subjects, PATCH /management/subjects/:id | List, create, rename or set student_uploads_enabled explicitly |
| CR | GET /management/readiness or /management/subjects/:id/readiness | All subjects or single-subject upload readiness |
| CR | POST /management/subjects/:id/topic-allocations/upload-sessions, GET /management/subjects/:id/topic-allocations | Reserve a draft document with idempotency key, or list versions |
| CR | POST /management/topic-allocations/:id/publish, DELETE /management/topic-allocations/:id | Compare expected_published_version_id, or remove with confirm true |

## Phase 4 implemented locally

Both public routes use /api/v1. See [the board guide](PHASE_4.md). No student bearer is required. Never persist signed URLs.

| Access | Method and path | Contract |
|---|---|---|
| Class | GET /subjects/:id/offline-manifest | Returns subject and current presentations with version_id, roll_number, original_filename, file_size_bytes, detected_format and readiness. Only submitted PDFs qualify. |
| Class | POST /presentations/download-urls | Send subject_id and version_ids (1–8 distinct UUIDs). Returns files with version_id and temporary url or per-item UNAVAILABLE / SIGNING_FAILED. Invalid input returns 400. |

## Phase 3 implemented locally

All routes use /api/v1. The dashboard and both pending views consume the existing combined readiness response. See [Phase 3 behaviour](PHASE_3.md).

| Access | Method and path | Contract |
|---|---|---|
| CR | GET or PUT /management/subjects/:id/topics | Private draft keyed by student UUID with revision |
| CR | POST /management/subjects/:id/topics/publish | Publish saved revision |
| CR | PATCH /management/subjects/:id/students/:studentId/seminar | state and revision, returns change_id |
| CR | POST /management/seminar-changes/:id/undo | Only latest non-undo change |
| CR | GET /cr/storage | Used and limit in bytes, subject breakdown |
| CR | GET /management/presentations/recoverable?subject_id=…&student_id=… | Retained previous versions |
| CR | POST /management/presentations/:versionId/restore | expected_active_version_id and confirm_replace true |
| CR | GET /management/subjects/:id/export | Current versions and roll labels for local ZIP assembly |
| Admin | GET /admin/users?purpose=assign-cr, remove-cr or delete-admin | Minimal eligible target IDs and labels for the selected card only. Require one valid purpose. |
| Admin | GET /admin/subjects/:id/deletion-check | Read-only impact counts for the selected subject from the class subject list |
| Admin | POST /admin/crs, DELETE /admin/crs/:id | Assign or revoke CR role |
| Admin | DELETE /admin/subjects/:id | Require snapshot from deletion-check. Delete subject and queue associated file cleanup |
| Admin | DELETE /admin/admins/:id | Remove Admin with last-Admin protection |

## Admin boundaries

The table defines the complete Admin management API allowlist. The two GET helpers support selection and confirmation only. Use the existing class subject list for subject selection. Keep login, session validation, renewal and logout available. No general account CRUD, role editor or Admin creation API. Assign CR accepts only an eligible account ID and grants only CR. Remove CR revokes the role and associated management access.

Authorize each request against the current active role. Reject missing or expired management sessions with 401 and wrong roles with 403. Do not mount excluded operations. Deny Admin access to CR endpoints, including management upload modes and shared handlers. Deny CR access to Admin endpoints, including subject deletion through any legacy path. Preserve open class access.

Recheck destructive targets at execution. Serialize Admin deletions and check the remaining active Admin count in the same transaction. Reject a last-Admin deletion with 409, including concurrent requests. Invalidate deleted accounts' access. For subject deletion, make the subject inaccessible and durably queue cleanup of associated originals, versions, previews and exports. Retry failed cleanup internally. Record management changes internally without exposing log or cleanup controls.

## Pending list example

```json
{"data":[{"subject":"LDICA","pendingUploads":["01","05"],"pendingSeminars":["01","05","12"]},{"subject":"ECA","pendingUploads":[],"pendingSeminars":["03"]}]}
```

Proposed rule: use active students expected to present. Pending upload means no committed file. Pending seminar means no completed seminar, including postponed and missing uploads. Exclude unallocated students. Sort by roster order, include empty subjects and generate copy text on the client.

## Implementation notes

Use the Phase 1 Supabase-backed management sessions and verify roles server-side. Keep storage private. Send file bytes directly to storage using resumable uploads and opaque keys. Validate file size, actual format and subject lock before publishing. Keep the previous file available on failed replacement. Make retries safe. Never cache signed URLs as offline files.

Use a consistent error body such as {"error":{"code":"STALE_VERSION","message":"Refresh and try again."}}. Use 400 for invalid input, 401 for missing management authentication, 403 for denied access, 404 for missing resources and 409 for state conflicts.

Model students, subjects, allocations, submissions, versions, upload sessions, seminar records, status changes and management roles. Keep one current submission per student and subject. Link seminar records to student and subject so postponement works before upload. Track cleanup failures for retry. Final schema depends on the audit.
