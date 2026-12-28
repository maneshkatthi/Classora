# A01 Admin Dashboard — API coverage and gaps

> **Retired dashboard proposal.** **Admin scope override** — [Four-card requirements](../docs/FEATURES.md#admin), [API restrictions](../docs/API_PLAN.md#admin-boundaries) and [implementation and acceptance plan](../docs/ROADMAP.md#admin-implementation-plan) supersede all conflicting Admin instructions below. Broader Admin features, APIs and release checks are historical only. No additional Admin feature is authorized.

A01 uses only the APIs currently mounted by `backend/src/app.js`. Where the
documented Admin contract is not mounted, the dashboard shows an explicit
unavailable state instead of inventing data or writing a local workaround.

## Data used by A01

| UI area | Endpoint | Role | Notes |
|---|---|---|---|
| Total Students | `GET /api/v1/management/students` | CR / Admin | Active count is shown; total roster and inactive count are included in the caption. |
| Total Subjects | `GET /api/v1/management/subjects` | CR / Admin | Counts configured subjects. |
| CR Accounts | `GET /api/v1/admin/users` | Admin | Filtered by `role === "CR"`. |
| Admin Accounts | `GET /api/v1/admin/users` | Admin | Filtered by `role === "ADMIN"`. |
| Platform status | `GET /api/v1/public/status` | Public | Supplies `global_pause`, `maintenance_enabled`, `maintenance_message`, and `system_reset_in_progress`. |
| Health probe | `GET /api/v1/health` | Public | Liveness only; used to distinguish operational from degraded/unknown. |
| Auth state | `GET /api/v1/auth/me` | Authenticated | Existing shell validates the Admin session before rendering. |

## Documented but not mounted in this build

These contracts appear in `docs/API_DOCUMENTATION.md`, but no route is mounted in
`backend/src/app.js`. A01 does not call them and does not simulate their data.

### 1. System-wide activity log

```
GET /api/v1/admin/activity-logs
```

Expected query parameters:

```
?cursor_seq=1000&limit=50&action=PRESENTATION_UPLOADED
&actor_type=PUBLIC_PORTAL&outcome=SUCCESS
&roll_number=23H91A04B2&subject_name=Digital%20Electronics
```

Expected response shape:

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "sequence_number": 42,
        "occurred_at_ist": "2026-12-03T11:10:00+05:30",
        "actor_type": "PUBLIC_PORTAL",
        "actor_display_snapshot": "via roll 23H91A04B2",
        "action": "PRESENTATION_UPLOADED",
        "outcome": "SUCCESS",
        "roll_number_snapshot": "23H91A04B2",
        "subject_name_snapshot": "Digital Electronics",
        "filename_snapshot": "slides.pdf"
      }
    ],
    "next_cursor_seq": 41
  }
}
```

A01 currently shows an “Audit log endpoint unavailable” state and links to
`/admin/activity`, which repeats the contract status.

### 2. System settings and global pause

```
GET   /api/v1/admin/settings
PATCH /api/v1/admin/settings
```

Expected PATCH body:

```json
{
  "global_pause": true,
  "maintenance_enabled": true,
  "maintenance_message": "Uploads paused until 2:00 PM."
}
```

Expected response fields:

```json
{
  "global_pause": true,
  "maintenance_enabled": true,
  "maintenance_message": "Uploads paused until 2:00 PM.",
  "gate_mode": "open"
}
```

A01 intentionally renders no pause switch. The dashboard reads the current pause
state from `/public/status` and explains that a future control must require
confirmation, describe the effect on student submissions, and refresh backend
state after saving.

### 3. Admin health and storage

```
GET /api/v1/admin/health
```

Expected response fields include `database`, `storage`, `gate_mode`,
`storage_by_purpose`, `open_upload_sessions`, and
`recent_upload_failures`. A01 shows “Not reported” for storage and upload health
because this route is not mounted.

### 4. Emergency wipe / reset

```
GET  /api/v1/admin/wipe/status
POST /api/v1/admin/wipe/preview
POST /api/v1/admin/wipe/start
POST /api/v1/admin/wipe/:wipeId/abort
POST /api/v1/admin/wipe/:wipeId/resume
```

A01 does not expose any reset action. `/admin/reset` is a non-destructive
placeholder that documents the missing contract.

## Authorization and session behavior

- Admin routes are registered only when `GET /auth/me` returns `role: "ADMIN"`.
- CR users do not see Admin navigation and cannot resolve `/admin/*`; the
  wildcard route redirects them to `/`.
- The existing API client clears the session token and returns the user to login
  on any `401` response, covering the 30-minute idle expiry.
- A01 never reads or stores backend secrets. It only uses the existing bearer
  token held in `sessionStorage` by `management-portal/src/lib/api.ts`.

## Expected follow-up when the backend contracts land

1. Add typed API methods for activity logs and settings.
2. Replace the activity unavailable state with a cursor-paginated audit table.
3. Add a confirmed global pause control that sends `PATCH /admin/settings` and
   re-reads `/admin/settings` or `/public/status` after success.
4. Add real storage/upload health rows from `/admin/health`.
5. Keep Emergency Reset isolated from A01 and behind its own dedicated workflow.
