# Exam_Logbook schema

- **Spreadsheet:** Master Logbook (`EXAM_LOGBOOK_SPREADSHEET_ID` in `apps-script/Config.gs`)
- **Tab:** `Exam_Logbook`
- **Source of truth:** `LOGBOOK_HEADERS` in `apps-script/Config.gs` (29 columns)
- **Script version:** `SCRIPT_VERSION = 'dynamic-19'`

> ⚠️ **Positional compatibility:** columns are read and written by fixed position (for example the `getLogbook` handler in `apps-script/Code.gs` maps indexes 0–28). Reordering, inserting, or removing a column breaks compatibility with every existing row. Headers are *repaired in place* when missing (see `getLogbookSheet` in `apps-script/Model.gs`); they are never reordered at runtime.

## Columns (exact order)

| # | Column | Purpose |
| :--- | :--- | :--- |
| 1 | `Test Code` | Unique exam/paper identifier (also the lookup key for logbook metadata) |
| 2 | `Exam Name` | Human-readable exam title |
| 3 | `Faculty ID` | Owning faculty identifier |
| 4 | `Faculty Name` | Owning faculty display name |
| 5 | `Created Date` | Record creation date (formatted `yyyy-MM-dd` on read) |
| 6 | `Exam Date` | Scheduled exam date |
| 7 | `Start Time / End Time` | Schedule window text as stored |
| 8 | `Total Marks` | Total marks for the exam/paper |
| 9 | `Eligible Students` | Roster size |
| 10 | `Attended` | Count of attended rows (recomputed from the result tab) |
| 11 | `Not Appeared` | Eligible minus attended (recomputed) |
| 12 | `Average Mark` | Mean mark over attended rows (recomputed) |
| 13 | `Highest Mark` | Maximum mark over attended rows (recomputed) |
| 14 | `Google Doc Name` | Display name of the MCQstore QuestionPaper Doc |
| 15 | `Google Doc ID` | Drive file ID of the QuestionPaper Doc |
| 16 | `Config File ID` | Drive file ID of `ExamConfig_<TestCode>.json` |
| 17 | `Result Tab Name` | Sub-sheet tab name in the department spreadsheet, if any |
| 18 | `Distribution Type` | Distribution mode (default `HTML`) |
| 19 | `Time Lock` | Time-lock setting (`disabled` disables; anything else enables) |
| 20 | `Location Lock` | Geo-lock setting (`enabled` enables) |
| 21 | `Latitude` | Exam location latitude (logbook is one of the two coordinate stores) |
| 22 | `Longitude` | Exam location longitude |
| 23 | `Radius (m)` | Geo-lock radius in metres (default 200 on read) |
| 24 | `Passcode Lock` | Passcode-lock setting (`enabled` enables) |
| 25 | `Faculty Passcode` | Faculty passcode for Stage-3 unlock (plaintext in the logbook by design; never placed in generated HTML) |
| 26 | `Paper Role` | `paper` (Master Paper) or `slot` (Session/Slot branch) |
| 27 | `Parent Test Code` | Master Paper test code for branched slots (empty for master papers) |
| 28 | `Slot Name` | Slot label for session branches |
| 29 | `Session Mode` | `exam` or `live_quiz` (read as `live_quiz` when the stored value contains `live`) |

## Writers

- `upsertLogbookRow` (`apps-script/Model.gs`) — insert/update by test code / result tab.
- `recomputeAndSyncLogbookMetrics` (`apps-script/Processor.gs`) — recomputes Attended / Not Appeared / Average / Highest from the result tab.
- POST `createExamRecord` and POST `deleteExamRecord` (`apps-script/Code.gs`) — create/update/remove rows.

## Readers

- GET `getLogbook` (`apps-script/Code.gs`) — returns all non-empty rows mapped by fixed index.
- `findLogbookMetaByTestOrTab` (`apps-script/Model.gs`) — metadata lookup used by department resolution, grading, and geo verification.
- Frontend: `fetchExamLogbookState` / `fetchExamLogbookEntries` (`frontend/src/services/integrations/googleSheetsService.ts`), reconciliation in `staticStore.reconcileExamsWithLogbook`.
