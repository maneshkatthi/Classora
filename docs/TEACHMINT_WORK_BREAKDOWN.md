# Teachmint Acceptance Work Breakdown

This breaks classroom acceptance into small, reviewable work packages. No deployment or live database access is part of this plan.

## Part 1 — Collect and prepare test material

**Needs** faculty-provided, approved copies of presentations and topic documents.

**Output** a private inventory containing file aliases, formats, sizes, page or slide counts and reference pages.

**Checks**

- Typical lecture PDF
- PDF with equations, diagrams and uncommon fonts
- Scanned or image-heavy PDF
- Long PDF
- PPTX and, if used, legacy PPT
- Topic allocation document
- Revised copy of one PDF

## Part 2 — Board and browser setup

**Needs** the actual Teachmint Smart Board and classroom IT support.

**Output** a setup record with board model, Chrome version, display scaling, available storage, network type, browser profile and HTTPS status.

**Checks**

- Trusted HTTPS origin
- Dedicated test browser profile
- No production credentials or data
- Touch input and fullscreen permissions
- Browser storage policy
- Network baseline

## Part 3 — Online classroom workflows

**Can be rehearsed locally first. Final acceptance needs the board.**

**Output** completed results for student selection, presentation upload, download, CR upload, topic publication and role restrictions.

**Checks**

- Roll-number search and suffix collisions
- Student roll change
- PDF, PPT and PPTX upload
- Topic draft privacy and publication
- Original file downloads
- Admin and CR route restrictions

## Part 4 — Offline presentation workflow

**Needs** the actual board for acceptance.

**Output** results for preparation, offline reload, touch navigation, fullscreen and slide resume.

**Checks**

- Prepare selected PDFs
- Prepare the subject
- Search while offline
- Open prepared files in different orders
- Present from the first, middle and final pages
- Resume after browser restart
- Confirm PowerPoint remains online-only when no local PDF exists

## Part 5 — Reliability and failure recovery

**Needs** the board and classroom IT supervision.

**Output** recovery results with timings and defect references.

**Checks**

- Interrupted preparation
- Retry after reconnection
- Sleep and wake
- Browser close and reopen
- Normal device restart
- Full power cycle
- Changed presentation after reconnect
- Removed subject after reconnect

## Part 6 — Storage, privacy and handoff

**Needs** the shared classroom profile and IT approval.

**Output** cleanup sign-off before the next class.

**Checks**

- Clear offline files cancellation
- Clear offline files confirmation
- Shared-profile visibility
- Browser eviction behavior
- ZIP export and native save
- No remaining downloads or signed links
- No active management session
- Test profile or origin data removed

## Part 7 — Acceptance decision

The faculty member, CR and IT custodian review the results sheet together.

**Accept PDF classroom use only when** all required cases pass, no critical defect remains and the faculty member confirms that a normal lesson can continue offline.

**Record separately** the status of PowerPoint viewing, external Office Viewer behavior, ZIP export, storage pressure and network recovery. A blocked external viewer does not block a PDF-only decision when the approved lesson uses prepared PDFs.

## Current status

| Part | Status |
|---|---|
| 1. Test material | Waiting for faculty files |
| 2. Board setup | Waiting for Teachmint access |
| 3. Online workflows | Local browser coverage complete, board verification pending |
| 4. Offline workflow | Local coverage complete, board verification pending |
| 5. Reliability | Local simulation complete, board verification pending |
| 6. Cleanup and handoff | Local logic covered, board verification pending |
| 7. Decision | Pending Parts 1–6 |

## Working order

Complete Parts 1 and 2 first. Then run Parts 3 through 6 in one classroom session. Finish with Part 7 and update `docs/TEACHMINT_RESULTS.csv` and `docs/SUPABASE_CHECKLIST.md`.
