# Browser and representative classroom files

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
