# Department result tab schema

- **Spreadsheet:** the department result spreadsheet (`DEFAULT_DEPARTMENT_SPREADSHEET_ID` in `apps-script/Config.gs`, or the department-configured spreadsheet)
- **Tab:** one sub-sheet per Examination Session / Live Quiz, named by `buildSubSheetName` in `frontend/src/services/integrations/googleSheetsService.ts` (for example `{Title}_YYYY-MM-DD_HHMM-HHMM_FacID`)
- **Source of truth:** `buildCanonicalHeaders` in `apps-script/Model.gs`

> ⚠️ **Compatibility:** `ensureExamTab` (`apps-script/Model.gs`) appends any missing canonical columns to existing tabs without deleting candidate data. Column *names* are the contract — writers and readers match by header text — but the initial order below is what new tabs are built with and what the O(1) marked-row fast path assumes.

## Columns (exact build order)

| Group | Columns |
| :--- | :--- |
| Identity (first) | `Student Name`, `Student Mail`, `Student ID`, `Clan Name` |
| Per question (sorted `Q01`, `Q02`, …) | `Qxx` (answer value), `Qxx_Type` (topic/type), `Qxx_Time` (seconds) — repeated per question |
| Metadata (last) | `Total Mark`, `Time Taken`, `Start Time`, `End Time`, `Device Name`, `Browser Name`, `Proctoring Status`, `Live Status`, `Sync Seq`, `Last Synced`, `Rank` |

## Live Status lifecycle

| Value | Meaning |
| :--- | :--- |
| `Not Appeared` | Roster row pre-populated by `createExamRecord` / `syncRoster`; excluded from Attended / Average / Highest / Rank until the student actually starts |
| `In Progress` | Student has started (live heartbeat rows included); counts as attended for eligibility-preserving metrics per `isRowAttendedValues` |
| `Submitted` | Final submission written; locks the row against duplicate final writes for standard exams |

Per-question values additionally include `Unanswered` (default), `Not Served` (question not served under a random limit), and the selected option letter(s) (`A`, `A;B`, …) mapped from option IDs at write time.

## Writers

- `ensureExamTab` + `syncStudentRosterRowsToSheet` + `consolidateStudentRowsToSingleRow` (`apps-script/Model.gs`) — tab provisioning, roster pre-population, duplicate-row consolidation.
- POST `liveQuizSync` / `saveResult` / `submitExam` generic writer (`apps-script/Code.gs`, lines from ~2127 in the Phase-5 layout) — in-place row upsert; monotonic `Sync Seq` rejects stale packets; `Rank` recomputed via `updateSheetRanks` (`apps-script/Model.gs`), throttled by `TIQ_RANK_<tab>` cache (3 s).

## Readers

- GET `getResults` + `parseSheetResults` (`apps-script/Processor.gs`) — full rows including `rowNumber`; refreshes ranks/metrics (throttled).
- GET `checkStudent` (`apps-script/Code.gs`) — canonical `(Student ID, Student Mail)` lookup returning `exists`, `isLiveInProgress`, `isNotAppeared`, `rowNumber`.
- Frontend: `fetchSheetSubmissionsForExam`, `isSheetRowAttended` (`frontend/src/services/integrations/googleSheetsService.ts`).
