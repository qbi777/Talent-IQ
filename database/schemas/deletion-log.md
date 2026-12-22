# Deletion_Log schema

- **Spreadsheet:** Master Logbook (`EXAM_LOGBOOK_SPREADSHEET_ID` in `apps-script/Config.gs`)
- **Tab:** `Deletion_Log` (`DELETION_LOG_TAB_NAME` in `apps-script/Config.gs`)
- **Source of truth:** `DELETION_LOG_HEADERS` in `apps-script/Config.gs` (16 columns)

> ⚠️ **Positional compatibility:** columns are written positionally. Reordering breaks audit readability for existing rows and the `getDeletionLogs` response mapping.

## Columns (exact order)

| # | Column | Purpose |
| :--- | :--- | :--- |
| 1 | `Deleted At` | Deletion timestamp (cell-written by the backend) |
| 2 | `Entity Type` | `Paper` / `Slot` / `Session` / `LiveQuiz` |
| 3 | `Test Code` | Deleted exam/paper identifier |
| 4 | `Title / Exam Name` | Deleted title |
| 5 | `Slot Name` | Slot label, if a slot/session |
| 6 | `Parent Test Code` | Master paper test code for branches |
| 7 | `Deleted By Name` | Actor display name |
| 8 | `Deleted By ID` | Actor faculty ID |
| 9 | `Deleted By Email` | Actor email |
| 10 | `Deleted By Role` | Actor role |
| 11 | `Department` | Department spreadsheet name |
| 12 | `Result Tab Name` | Result sub-sheet tab that was (or would be) removed |
| 13 | `Eligible Students` | Roster size at deletion |
| 14 | `Attended Submissions` | Attended count at deletion |
| 15 | `Drive Cleaned` | Whether Drive artifacts were removed |
| 16 | `Details / Cascade Note` | Free-text cascade note |

## Writers

- POST `deleteExamRecord` (`apps-script/Code.gs`) — appends one audit row per deletion. Deleting a Session/Live Quiz (`deleteSubSheet: true`) also deletes the result tab; deleting a Master Paper (`deleteSubSheet: false`, the default) preserves child session tabs.

## Readers

- GET `getDeletionLogs` (`apps-script/Code.gs`) — returns rows newest-first to the frontend.
- `getDeletionLogSheet` (`apps-script/Model.gs`) — ensures the tab and 16 headers exist.
- Frontend: `fetchDeletionLogState` (`frontend/src/services/integrations/googleSheetsService.ts`).
