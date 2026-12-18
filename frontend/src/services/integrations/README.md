# External Workspace Integrations (`frontend/src/services/integrations/`)

Client bridge communicating with Talent-IQ's serverless Google Apps Script Web App, institutional Google Sheets, and Google Drive (`MCQstore`).

## Files

* **`googleSheetsService.ts`** — Handles Faculty Directory CSV auth lookup, `Exam_Logbook` / `Deletion_Log` polling, canonical sub-sheet tab naming, `saveExamPaperToDatabase` (`createExamRecord`), `syncRoster` (pre-populating `Not Appeared` rows & pruning removed students), `fetchExamConfigFromDrive`, `deleteExamRecord` (`deleteSubSheet` toggle), and result tab reconciliation.
