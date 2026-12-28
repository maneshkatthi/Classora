# Classora Student Portal — Teachmint X Field Validation Plan

## Unresolved Decisions & Status

| ID | Requirement | Current Status | Notes |
|---|---|---|---|
| **U7** | Inactivity-based roll-number auto-clear | **Unapproved (Omitted)** | Never auto-clears selected roll number. Students use the explicit **Switch Roll** control. |
| **U3** | Exact Teachmint X model & Chrome version | **Pending Field Test** | Must be recorded on the actual classroom Smart Board. |
| **U4** | Native PDF & PPT/PPTX viewer compatibility on Teachmint X | **Pending Field Test** | Native PDF (`NATIVE_PDF`) is tested first; server-side PPT/PPTX-to-PDF conversion (`PDF_PREVIEW`) remains a conditional enhancement; `DOWNLOAD_FALLBACK` is always available. |

---

## Teachmint X Test Checklist (To Complete on Actual Device)

- [ ] Record Teachmint X model, Android/OPS OS version, and Chrome version.
- [ ] Open Student Portal in Chrome on Teachmint X and select a roll number.
- [ ] Verify 2-tap target: from selected roll number, tap **Present** on a PDF subject.
- [ ] Verify **Native PDF** (`NATIVE_PDF`) renders inline inside the viewer iframe without blank screen.
- [ ] Verify **Fullscreen** toggle and touch-based slide scrolling/zooming.
- [ ] Verify **Always-visible Exit** control returns cleanly to the dashboard.
- [ ] Verify **PPT/PPTX** `DOWNLOAD_FALLBACK` message and original file download (`{ROLL_NUMBER} - {SUBJECT_NAME}.{ext}`).
- [ ] Record any font, touch-target, or network latency limitations observed on classroom Wi-Fi.

---

## Test Evidence & Final Recommendation

*(To be filled after completing the on-device Teachmint X test.)*

- **Device / Chrome Version:** `Pending`
- **Native PDF Result:** `Pending`
- **Limitations Observed:** `Pending`
- **Final Recommendation (PPT/PPTX Conversion):** `Pending`
