# Classora classroom acceptance plan · Teachmint Smart Board

**Status — planned, no physical tests executed.** This is a rehearsal with a dedicated local test environment. It does not authorize deployment, hosted database changes or disclosure of faculty files to third parties. [Results sheet](TEACHMINT_RESULTS.csv) · [Integration checklist](SUPABASE_CHECKLIST.md) · [Board instructions](PHASE_4.md) · [Previous browser evidence](CLASSROOM_BROWSER.md)

## 1. Decision and people

Decide whether faculty can teach one normal lesson on the actual board, including a network outage, without losing essential content or leaving files accessible to the next class. Record separate conclusions for offline PDF teaching, online Office viewing and management workflows. Classroom acceptance alone cannot approve production release.

| Owner | Responsibility |
|---|---|
| Faculty member | Select authorized copies, identify teaching-critical details, compare the display with the original and judge back-row readability. |
| CR | Prepare the isolated roster and files, lead the presentation, time operations and confirm the correct version. |
| Classroom IT or board custodian | Confirm model, Chrome profile, trusted test access and network policy. Supervise sleep, restart, power cycle, storage and cleanup. |
| Observer | Record results and timings, preserve sanitized evidence, log defects and verify the clean handoff. |

**Suggested booking** — Allow 30–45 minutes of preparation on the test computer, 90 minutes at the board and a short follow-up after the normal overnight device reset. If the regular lesson is longer, run the endurance segment for its full duration. These are scheduling estimates. Keep a faculty-approved offline backup and an ordinary presentation method available. Conduct disruption tests outside teaching time.

## 2. Prepare actual material before visiting the room

Obtain permission for each copy to be used on a shared board and stored temporarily in the isolated test system. Use the original format and layout. Exclude grades, personal information and restricted material. Use fictional rolls and a non-identifying filename. Make changes only to disposable copies. If an original is restricted, mark that case Blocked or ask the faculty member for an authorized alternative. Do not put decks, signed links, credentials or identifiable screenshots in Git.

| ID | Actual faculty material | Reference checks to mark in advance |
|---|---|---|
| F1 | A typical lecture PDF | First slide, a middle diagram and final slide. Note the exact page count. |
| F2 | A technical PDF | Find a page with equations, Greek symbols, super/subscripts, a circuit or detailed table and an uncommon or regional font where available. Record the expected symbols and labels. |
| F3 | A scanned handout or image-heavy PDF | Identify small writing, a rotated page if present, fine traces and a low-contrast image. |
| F4 | Longest normal PDF within the upload limit | Mark early, middle, penultimate and final pages. Choose a resume page beyond page one. Prefer a deck over 6 MiB to exercise chunking. |
| F5 / F6 | Actual PPTX and older PPT if used | Note slide counts, diagrams, animations, media and fonts essential to the lesson. Keep approved PDF exports separately for offline teaching. |
| F7 | A real, sanitized topic allocation document | Check a known row and the first and last entries against the original. |
| F8 | A distinct revised copy of F1 | Ask faculty to identify an obvious content change. Use a shorter revision where possible to reveal stale progress. |

A single deck may cover several characteristics. Record any gap. For each file enter its ID, permission scope, format, actual byte count, page count, reference pages and local SHA-256 digest in a private run log. Open it on the faculty computer first. Mark pre-existing defects. Classora accepts presentation files up to 25 MiB (26,214,400 bytes). Record oversize examples separately and use a faculty-supplied smaller copy for functional tests.

## 3. Isolated setup and stop conditions

1. Record the run ID, date, room, board model (confirm whether Teachmint X), firmware, OS, Chrome version, display resolution and scaling, input methods, available storage, idle timer, browser retention policy, class duration, test build revision and network type. Do not record passwords or network identifiers.
2. Use a fresh unlinked local Supabase stack, synthetic users, a private test bucket and a production build of both portals with the same-origin API. Verify the gateway, database and storage belong to the disposable environment before any write. Stop if a production URL, real account or unknown data appears.
3. Have IT provide a trusted HTTPS test origin reachable only on the isolated classroom network, or use localhost when the application actually runs on the board. A laptop's localhost is not the board's localhost. The board must also reach the test Storage origin for signed transfers. Verify origin, certificate trust, CORS and that the board receives no server secret. Do not bypass certificate warnings, expose database ports, publish a tunnel or use the Vite development server. If a secure path is unavailable, record Blocked.
4. Use a dedicated, persistent, unsynced test profile with no existing class data. Confirm clearing all Classora offline copies is safe. Use two retained subjects and a third disposable subject, two similar roll suffixes, a disposable CR and a separate Admin. Use a private operator device for credential entry where possible. Never project passwords or tokens. Do not make administrative changes to actual users.
5. Record the board's local clock and free space, serving computer request counts and original file sizes. Use a stopwatch. For transfer verification count only file-body requests and bytes. Exclude metadata refreshes. Do not export raw network traces containing signed URLs. Establish the normal Wi-Fi baseline. Test loss of access by disconnecting only the board with IT permission. Confirm it cannot reach the local test server or an alternate connection. Merely disconnecting the internet while the LAN still works is insufficient.
6. Stop immediately for unauthorized file visibility, wrong classroom data, unsafe device behavior or any live connection. Reconnect only to the isolated environment, preserve sanitized symptoms and inform the responsible operator. Do not reset the board, change school security policy, deliberately fill its disk or interrupt other classes.

## 4. Execution script

Use one results row per attempt. Duplicate rows for each file, failure and retest. P means required for the PDF classroom path. C means required for the named capability when used. Record unsupported or blocked cases explicitly. Never count them as passes.

### A. Setup and online use · approximately 20 minutes

| ID | Action | Pass criteria |
|---|---|---|
| A01 P | Confirm the test endpoints and profile. Open the production student portal on board Chrome. Check the worker controls the page after reload. Try Install or Add to Home screen if offered. | Trusted origin and cached shell work. Record shortcut or installation behavior separately. No requirement to change device policy. |
| A02 P | On the student portal search two and three trailing roll characters with two matching students. Open each in turn. Change one roll through the test CR, then refresh the old selection. | All matches appear, the right student opens, stale selection returns to the picker, and students require no password. |
| A03 P | Upload F1–F4 with separate test rolls. Also upload a permitted PDF copy to each of the other two subjects. Download originals. Compare names, lengths and local digests. Use the dashboard and Class Files. | Each file maps to the correct subject and roll. Every downloaded file matches the reference. No unrelated presentation is overwritten. |
| A04 C | As CR, upload F7 privately. Check student visibility before and after publication. Recheck CR and Admin direct links in separate profiles, then log out. | Draft remains private. Published download matches. Student and wrong-role access is denied. Admin has only Assign CR, Remove CR, Delete Subject and Delete Admin. Logout prevents access on reload. |
| A05 C | Upload F5 and F6, download and compare originals. Try the online viewer only under the external-access conditions below. | Original bytes match. PowerPoint remains online only. Record rendering separately from download. No false Ready status. |

**External viewer boundary** — Microsoft Office Viewer can receive a signed source URL and fetch the file. A private LAN URL is not reachable by that service. Do not forward a faculty file or make it publicly reachable for this rehearsal. Mark online rendering Blocked unless the owner and institution separately authorize the transfer and supply an approved reachable test source. If authorized later, compare the reference slides, media and animations, record fidelity and check the download fallback. A correct iframe URL alone is insufficient.

### B. Teaching and preparation · approximately 20 minutes

| ID | Action | Pass criteria |
|---|---|---|
| B01 P | In Class Files, open each PDF and compare all marked pages with the faculty reference. Ask a second observer at the back of the room to read the smallest essential labels. | Correct page count and order. No blank pages, missing glyphs, wrong symbols, cropped equations, unreadable essential labels or missing traces. Faculty initials required. |
| B02 P | Use touch from the normal standing position. Try previous, next, direct selection, search, close and switching between nonconsecutive presenters. Repeat fullscreen entry and exit three times. Try keyboard or remote keys if available. | Controls respond to a single intentional tap, remain reachable at the board edges and do not hide essential content. Correct deck and slide appear. No stuck fullscreen or accidental double advance. |
| B03 P | Prepare selected F1 and F2, then Prepare subject for the remaining PDFs. Record time per file, free space change, statuses and request counts. Prepare again. | Ready appears only for usable local copies. Office files remain online only. The second preparation transfers no unchanged PDF bodies. |
| B04 P | Interrupt a fresh preparation of F4 on the board. Open a previously prepared file, reconnect and retry the failed item. | No partial file is marked Ready. Existing files remain usable. Retry produces a complete readable F4 with a clear status. |
| B05 C | While presenting, leave the screen untouched through the normal idle interval. Test background/foreground, sleep and wake under IT supervision. Then exit the viewer. | Record wake-lock support and observed display behavior. Where supported the active viewer stays awake and reacquires after return. Exiting releases it. If unsupported, record the faculty-approved operating procedure and any interruption. |

### C. Genuine offline recovery · approximately 25 minutes

| ID | Action | Pass criteria |
|---|---|---|
| C01 P | Leave one test PDF in the second subject unprepared. Record version and page on F4. Disconnect all board networking. Reload Class Files, search, open F1, F2 and F4 in a different order. Try an unprepared file and PowerPoint. | Prepared PDFs open and navigate without the server. Unavailable files cannot masquerade as prepared. Offline state and limitations are clear. |
| C02 P | Move F4 beyond page one. Fully close Chrome and reopen the same profile and origin offline. Use Resume, then reopen the deck again and select Start over. | Correct deck and exact recorded page resume. Start over reaches page one. No other deck inherits that page. |
| C03 P | With IT supervision use normal OS restart and, where permitted, a complete shutdown and power-on. Keep the board disconnected. Reopen Class Files and check F2 and F4. Repeat after an overnight reset if policy applies. | Actual copies and correct progress survive each required restart. Record auto-reconnect or profile wipe. If policy clears data, offline cold-start acceptance fails for that configuration. |
| C04 P | Conduct a realistic lesson with faculty switching between short and long decks. Include a connectivity loss, ten consecutive page changes, direct last-page selection and return to an earlier presenter. | No crash, frozen controls, network dependency for prepared PDFs or incorrect presenter. Faculty confirms that the normal lesson can continue. |

### D. Recovery, limits and handoff · approximately 25 minutes

| ID | Action | Pass criteria |
|---|---|---|
| D01 P | Reconnect. Replace only F1 with F8 in the isolated system. Refresh the subject on the board and prepare again. | Changed version shows Outdated before preparation. Only the changed PDF body downloads. The revised page is correct, old position is absent and F4 progress remains. |
| D02 P | Prepare a disposable PDF in a third, disposable subject. Disconnect the board. On the operator device use the test Admin to delete only that disposable subject after confirming its impact. Reconnect the board and refresh the relevant list. | Record that disconnected copies may still open before refresh. After authoritative refresh the removed material is unavailable and unrelated files still open. |
| D03 C | If IT has a safe disposable low-quota profile, test preparation near its limit. Separately simulate eviction by removing only this test origin's data in a spare profile. | No false Ready state. Clear error or recovery path, then successful re-preparation online. Record manual eviction simulation separately from real OS pressure. Block real pressure testing if unsafe. |
| D04 C | As the test CR, copy readiness lists, export the subject ZIP using the native picker if offered and try a browser without picker support where available. Extract locally and compare each entry to the reference. | Correct rolls, one current version per presentation, no unrelated entries, matching bytes and no freeze. Record clipboard denial, memory fallback and native save separately. Do not count local bytes as billed egress. |
| D05 P | Prepare a PDF in the second subject as well. In the same test profile verify the shared-device exposure with an authorized observer. Choose Clear offline files, cancel once, then confirm. Disconnect, reopen and check every remaining subject. Reconnect, verify the server originals, then sign out of management. | Cancel retains copies. Confirm clears local PDFs and progress across subjects. The shell can remain. No file opens offline afterward. Server originals remain intact. Logout alone is insufficient to clear PDFs. |
| D06 P | Remove test downloads, ZIP extracts, clipboard contents and test shortcuts. With IT approval remove only the dedicated profile or origin data and discard the isolated test stack. Restore network settings. | No faculty copy, active management session or identifying information remains available to the next user. Custodian and observer sign off. |

## 5. Evidence, timing and decision

Use [the results sheet](TEACHMINT_RESULTS.csv) without overwriting earlier attempts. Keep completed sheets outside the repository if they contain personal or classroom information. Record timings for first online open, preparation, cold offline start, slide navigation, reconnect and ZIP export. Measure from tap to readable content. For ten page changes record median and worst time. Repeat an anomaly before classifying it, except for privacy incidents. Agree on acceptable delays with faculty before testing. The plan proposes no new product timing requirements.

Record each incident with run and case IDs, file alias and version, page, network state, expected and observed behavior, reproducible steps, severity, owner and retest result. Use cropped and redacted evidence only. Distinguish actual board observations from simulations and unsupported features.

- **Pass** requires every required step and its evidence. **Fail** means observed behavior missed a criterion. **Blocked** means a dependency prevented observation. **Not applicable** requires a written reason and faculty agreement. Leave unattempted rows as **Not run**.
- **Stop** for privacy exposure, data loss, wrong material, corrupted originals, unreadable critical content or failure of the offline teaching path. Resolve and rerun the affected case plus the adjacent recovery and cleanup checks.
- **Accept PDF classroom use** only after all P cases pass, essential C cases pass for the chosen lesson, no unresolved critical defects remain and faculty and IT sign the record. A blocked Office viewer cannot be reported as accepted. An approved PDF alternative can support a PDF-only decision. Record any limitation in writing.
- **Keep production release on hold.** Update the [integration checklist](SUPABASE_CHECKLIST.md) only when all parts of a row have evidence. Extended upload grant timing, hosted cold starts, provider metering and actual external viewer behavior remain independent gates.

### Run sign-off

| Field | Record |
|---|---|
| Run ID, board, build and date | |
| Cases passed, failed, blocked, not applicable and not run | |
| Critical defects and retest references | |
| PDF teaching decision and limitations | |
| Office viewing decision and limitations | |
| CR and classroom network decision | |
| Faculty, CR and IT initials | |
| Cleanup verified by and time | |
| Next action, owner and due date | |
