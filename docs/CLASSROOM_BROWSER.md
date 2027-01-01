# Browser and representative classroom files

## Shared hotspot simulation follow-up

**Local regression passed after queueing.** Both repeat runs published all ten student presentations and retained the board original. All 11 active files matched their owners and source bytes. Both runs used one loopback IP, peaked at two verification reads, returned zero busy responses and left zero upload grants. The board rendered slides 1, 24 and 48 in both runs.

| Added delay per read | Student UI successes | First slide after Present | From transfer release to test checks |
|---|---|---|---|
| 350 ms | 10/10 | 2.68 s | 10.78 s |
| 4 s | 10/10 | 3.11 s | 28.23 s |

Each backend process allows two active checks and ten FIFO waiters. A duplicate inspection shares the existing check for that authorized file ID. Waiting does not fetch bytes. A full queue or a wait exceeding 20 seconds returns VERIFICATION_BUSY. The student browser retries completion on the same session up to six times for busy responses, with exponential delays capped at eight seconds plus up to half a second of jitter. The retry budget for other transient failures remains four. There is no persistent worker or new service. Restarting the process loses waiting requests. Real deployment proxy timeouts, free-tier performance and Teachmint hotspot behavior remain unverified.

The separate classroom-browser.mjs test returned five consecutive synthetic busy responses. Chrome succeeded on the sixth completion request using one session and one stored file. The same run passed the interrupted transfer and offline PDF resume checks.

### Before the queue

The separate shared-ip.mjs test used all four migrations in disposable PGlite, local Express, simulated Storage and 11 isolated desktop Chrome pages on 127.0.0.1. Ten students submitted distinct copies of the synthetic 48-page signals.pdf (10,745,432 bytes plus 1–10 trailing newlines). The board opened an existing copy through Present. The test held the first TUS responses until all ten transfers had started and slide 1 had rendered, then released them together. It checked nonblank canvases on slides 1, 24 and 48 and compared active file bytes by roll number.

| Added delay per verification read | Student submissions active | VERIFICATION_BUSY responses | First slide after Present | Board slides rendered |
|---|---|---|---|---|
| 350 ms | 10/10 | 10 across 6 students | 1.07 s | 3/3 |
| 4 s | 6/10 | 34 across 8 students | 2.59 s | 3/3 |

Neither run hit the IP reservation limit. Two verifications ran at once. In the slower case four clients each received five busy responses, exhausting the initial attempt and retries after 1, 2, 4 and 8 seconds. All ten student objects reached the simulator but four rows remained started. Active files matched their owners and source bytes. Temporary state was discarded. One run per setting gives diagnostic evidence only. These timings exclude real hotspot contention, device behavior and hosted services.

To repeat from the repository root with the synthetic PDF below, build the student portal with `npm --prefix student-portal run build -- --outDir .release-test`. Run `node --test backend/tests/shared-ip.mjs` for 350 ms. Set LOCAL_VERIFY_MS to 4000 for the stress case. The test requires all ten submissions to succeed and exits nonzero on partial completion.

**Release remains on hold.** The [integration checklist](SUPABASE_CHECKLIST.md) now has 13 completed checks and 10 open or partial checks. The CSV and publication workflow is newly closed. This supplements the [isolated Supabase run](ISOLATED_SUPABASE.md).

## Scope

The project contained no classroom decks or rosters. The tests used synthetic electronics material and fictional students. No deployed services, live databases or real student data were used. Both production frontend builds ran on loopback in desktop Chrome against the Classora Express handlers and three migrations in disposable PGlite. Auth responses and Storage were simulated. The previous real Supabase run remains separate. No application logic, UI, schema, hosting configuration or dependency manifest changed.

## Results

Two new test results passed in 89 seconds, covering file checks and the combined browser workflow. The regression run passed 30 backend, management and release results and one existing Smart Board result. There were 33 passes and zero failures across these runs, including nested results. The student build emitted its existing warning for chunks over 500 kB.

| Synthetic fixture | Bytes | Evidence |
|---|---:|---|
| signals.pdf | 10,745,432 | 48 pages, embedded Vera font, formula text, vector timing diagrams and two raster waveform pages |
| logic.pptx | 4,811,584 | 12 slides with waveform images |
| logic.ppt | 5,476,352 | Legacy PowerPoint conversion |
| topics.docx | 36,622 | Word topic list |
| topics.doc | 18,432 | Legacy Word conversion |
| topics.xlsx | 4,889 | Two student assignments with headers |
| topics.xls | 5,632 | Legacy spreadsheet conversion |

All seven passed the backend format verifier and failed a deliberately wrong format check. LibreOffice 24.2.7.2 reopened each of the six Office files and generated separate PDF outputs. This verifies local readability. It does not establish exact visual fidelity, Microsoft viewer availability or production upload compatibility. The synthetic files are deliberately image-heavy and do not estimate average classroom usage.

## Browser evidence

1. The CR imported a CSV with one existing roll, two new rolls, a repeated roll and a malformed line. The confirmation offered two additions. Students selected rolls sharing a suffix. Editing EC405 to EC505 forced a stale selection back to the roll picker. The corrected roll opened successfully.
2. A private individual topic stayed hidden until publication. The CR uploaded and published DOCX, XLSX, XLS, DOC and PDF allocation files in sequence. The first draft had no student download. Each later draft preserved the prior published download. Each published file matched its original bytes.
3. Three students uploaded and downloaded PDF, PPTX and PPT without passwords. Each original download matched its source. Chrome requested the Office iframe with the expected local source. The test blocked external Office navigation before transmission. External rendering is pending.
4. The transfer simulator dropped the PDF PATCH connection after 6,291,456 bytes and returned a deliberate HTTP 503 on retry. The client queried the offset using HEAD, then transferred the remaining 4,453,976 bytes. The completed file matched the source. This demonstrates browser retry behavior on a simulated transport. Actual grant expiry and a long interrupted transfer against Supabase remain open.
5. The ZIP Blob fallback produced 21,033,674 bytes. The three entries EC105.pdf, EC205.pptx and EC305.ppt matched their source bytes. A simulated writable file handle produced identical archive bytes. The native operating-system picker and physical device memory pressure remain unverified.
6. The app rendered nonblank PDF canvases on pages 1, 24 and 48. A separate touch-enabled context prepared the PDF while reporting two PowerPoint files as online only. With network access disabled, Chrome reloaded, presented the PDF, navigated to slide 24 and resumed there after another reload. These checks cannot establish exact glyph layout, true scanned-deck performance or persistence across hardware power loss.

## Reproduction

Use the ignored backend/.release-test/files directory on this workstation. Its synthetic outputs are intentionally excluded from Git. To regenerate elsewhere use Python 3.12 in a temporary environment with Pillow, reportlab, python-pptx, python-docx and openpyxl. Run the generator from the repository root. With LibreOffice available on PATH, convert in the fixture directory using the commands below. The temporary conversion tools used for this run were removed. Generated file sizes may vary by tool version.

~~~text
python backend/tests/classroom-fixtures.py
cd backend/.release-test/files
soffice --headless --convert-to ppt logic.pptx
soffice --headless --convert-to doc topics.docx
soffice --headless --convert-to xls topics.xlsx
~~~

Build both portals with npm run build -- --outDir .release-test from each portal directory, using same-origin API defaults and the project's locked dependencies. From the repository root with Node 24 and local Chrome run the following.

~~~text
node --test backend/tests/classroom-browser.mjs
node --test backend/tests/*.test.ts backend/tests/release.mjs management-portal/tests/*.test.mjs
npm --prefix student-portal run test:board
~~~

## Outstanding evidence

The ten open checklist rows span extended credential expiry and real network failures, faculty files and external Office rendering, actual storage and bandwidth, classroom routes and Chrome, provider cold starts and routing, ZIP and memory on the board, Teachmint installation and device controls, physical power cycling with real decks, eviction and shared profile behavior, and classroom networking. Hosted testing and deployment require separate approval.
