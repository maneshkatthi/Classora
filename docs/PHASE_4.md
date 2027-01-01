# Phase 4 — Smart board and offline support

[Teachmint classroom acceptance plan](TEACHMINT_ACCEPTANCE.md) and [results sheet](TEACHMINT_RESULTS.csv) are ready for the physical rehearsal. No classroom results recorded yet.

## Classroom use

1. In the student portal, open Class Presentations on the device that will present. Use a production build over HTTPS or localhost. A Vite development server supports online work only.
2. Choose a subject. Select individual PDFs and use **Prepare selected**, or leave the selection empty and use **Prepare subject**. The initial site cache must finish before preparation becomes available.
3. Keep the tab open until each required file shows **Ready**. Retry individual failures. Low storage can require clearing saved copies. PDFs and progress belong to this origin and browser profile and can be evicted. Anyone using the profile can open local copies. Clear them when the shared device should no longer retain class files.
4. Disconnect and reload Browse on this same device before class. Search by roll suffix, present in any order, switch files from the bottom bar or use the file picker. Select previous, next or a page number within a PDF. Arrow and Page Up/Down keys work for slides. A saved slide beyond page one offers Resume or Start over.
5. Reconnect and refresh the subject. A changed PDF is labelled Outdated until the new version is prepared. Unchanged, verified versions are skipped. An old version's slide position is not used for its replacement. Refresh each subject being used to pick up updates.
6. Clear offline files removes the device's saved PDFs and page progress across subjects after confirmation. The application shell remains installed. While online, the current subject list can be cached again. No server files are deleted.

## How it works

- The production Vite build emits sw.js with a versioned static allowlist. It precaches the shell, first-party assets, lazy PDF.js renderer, local worker, standard font resources and WebAssembly. Navigation falls back to the cached shell. Storage objects, signed links, API responses and third-party resources do not enter Cache Storage. Optional web fonts use browser fallbacks offline.
- The student portal stores unsigned subject and file metadata, actual PDF blobs and per-version positions in the classora-board IndexedDB database. Subject selection is remembered locally. An authoritative catalog update prunes deleted subjects. Refreshing a subject reconciles its file list. A failed request keeps the last locally available list. Offline access cannot learn about remote deletion or revocation until reconnecting.
- Downloads are sequential in batches of up to eight permissions. The backend validates the subject, current version, format and submission state. The same short-lived Storage signer used for online viewing issues scoped links. A failure on one link can be retried separately. Preparation checks estimated space, HTTP result, expected bytes, local first-page rendering and persisted blob size. Ready is evidence of first-page rendering, not a guarantee every page in a complex document renders correctly.
- Files are labelled Ready, Downloading, Outdated, Unavailable, Retry or Online only. PPT/PPTX retain online Office viewing and original download. Classora has no local PowerPoint conversion or access to an external viewer's slide position.
- The fullscreen viewer keeps its parent mounted across presentations. Wake lock is requested when supported, reacquired on visibility and released on exit. Native support, permissions and battery policy remain device dependent. The management portal cannot attest to another browser's offline state.
- PDF.js is the only new direct runtime dependency. Playwright Core uses an installed Chrome for testing. The tested student build was about 5.3 MB before compression including the worker and supporting files. Vite reports its 500 kB warning on the lazy PDF renderer. The shell download is separate from user-selected files.

## Scope of changes

- backend/src/routes.ts and backend/tests/classroom.ts add and test the two public read endpoints. No migration or database changes were necessary.
- student-portal/vite.config.ts and offline-worker.js package and cache the shell. package.json, the lockfile and the ignored .board-test build directory support repeatable tests.
- student-portal/src/lib contains the API additions, offline storage, useBoard state and PDF.js integration. The portal App, PresentationViewerPage, BrowseClassPage, BoardPdf component and viewer response type connect the existing UI.
- student-portal/tests/board.test.mjs runs a loopback fixture server against the production build. No credentials, hosted service or class files are used.

## Local verification

- In backend run npm run typecheck and npm test. The 22 backend tests include the parent suite and exercise the manifest, maximum batch size, duplicate rejection, old versions and per-file permission results with PGlite and simulated Storage.
- In management-portal run node --test tests/phase3.test.mjs. Three regression tests cover progress, pending lists and ZIP creation.
- In student-portal run npm run typecheck and npm run test:board with Chrome installed. The latter builds into .board-test and runs one integrated touch-enabled Chrome test. CLASSORA_BROWSER can specify another installed Playwright Chromium channel.
- Chrome verified the production cache allowlist, suffix search, selected and whole-subject preparation, a new tab without network access, direct viewer reload, pixel colour on a rendered page, fullscreen, file changes, page selection, resume, simulated wake-lock release, quota denial, invalid PDF retry, replacement-only transfer, clear, subject removal and online fallback without IndexedDB. Tests use generated two-page PDFs, simulated backend responses and a fresh browser profile. They do not certify the actual board, real Storage permissions, OS-level sleep policy or every PDF format.

## Outstanding checks

Use the [integration checklist](SUPABASE_CHECKLIST.md) on disposable infrastructure and the classroom device. No deployment or live database work was performed. Phase 5 has not started.
