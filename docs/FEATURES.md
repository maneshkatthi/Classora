# Feature decisions

## Students and smart board

- Keep roll selection, uploads and class-wide viewing open. Search by the last two or three characters and show all matches.
- Large touch controls, fullscreen, next/previous and direct selection. Allow any presentation order. Use wake lock where supported.
- Remember subject, file version and slide locally when the viewer exposes slide position. Offer resume after reopening. Ignore stale progress after replacement.
- Prepare selected files while online. Cache the app shell and local PDF viewer. Store PDFs in IndexedDB. Show ready, downloading, outdated or unavailable per file. Support retry and clear offline files. Test a cold reload without internet. Treat browser storage as temporary.
- PPT/PPTX may need an online viewer. Only mark a presentation offline-ready when a usable local copy opens. Preserve originals.

## Class representative

Maintain subject creation, editing and locking, roster/CSV, topic drafts and publishing, upload assistance, completion tracking and subject ZIP export where supported by the frontend. Flag missing screens.

- Show a grid with both colour and text. Green means completed, orange postponed, blue uploaded, red missing upload, grey no topic assigned. Keep seminar, topic and file facts separate.
- Copy one combined list across all subjects. Provide separate pending upload and pending seminar views. Example output follows.

```
LDICA Pending List: 01, 05, 12
DLD Pending List: 03, 07
ECA Pending List: All submitted
```

- Show readiness separately for upload, preview and local availability. Local availability belongs to the current device.
- Allow undo of the latest seminar status change if still current. Show a conflict if another CR has changed it.
- Track storage by subject, including old versions and remaining allowance. Proposed retention is three versions including the current file. Let CRs restore a version.

## Admin

After login, show one Admin page with exactly four operation cards in the existing Classora design. Use the existing typography, colours, spacing, buttons and dialog styles. Keep logout available outside the cards. No sidebar, navigation menus, statistics or analytics.

| Card | Allowed interaction |
|---|---|
| Assign CR | Select an eligible account and grant CR access. |
| Remove CR | Confirm the target and revoke CR access. |
| Delete Subject | Confirm the subject and impact, including all associated presentations and versions. |
| Delete Admin | Confirm the target and delete the account only if another active Admin remains. |

Keep selectors and feedback within the page or its dialogs. Use one simple confirmation showing target and impact for each destructive action. Cancel must leave data unchanged.

Exclude system management, global pause, activity logs, system reset, storage management, general user creation or editing, student management, topic allocation, seminar management and every CR-specific page. Keep necessary logs and storage cleanup internal to the backend. Enforce the same boundaries on direct routes and API requests. Login, logout and essential session safeguards remain. Any additional Admin feature requires explicit owner approval.

## Deferred or excluded

Automatic PDF conversion and phone remote are optional, subject to free-tier testing. Exclude timers, scheduled queues, student PINs, WhatsApp integration, semester archives, faculty grading, commercial features and multi-section support.
