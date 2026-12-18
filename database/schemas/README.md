# Database Schemas (`database/schemas/`)

Per-table and per-sheet schema specifications for Talent-IQ's Google Sheets system of record.

## Files

* **`exam-logbook.md`** — Specification for the 29-column `Exam_Logbook` registry tracking Master Papers, Session Slots, Live Quizzes, schedule/security settings, and live metrics.
* **`deletion-log.md`** — Specification for the 16-column `Deletion_Log` audit trail recording Paper retirements and Session/Live Quiz deletions.
* **`department-result-tab.md`** — Canonical per-session result sheet columns (`Student Name`, `Student Mail`, `Student ID`, `Clan Name`, `Live Status`, `Q01..Qnn`, `Qxx_Type`, `Qxx_Time`, `Total Mark`, `Time Taken`, `Rank`, `Sync Seq`, `Last Synced`) and `Live Status` lifecycle.
* **`faculty-directory.md`** — Read-only institutional Faculty Directory CSV lookup fields (`Faculty ID`, `Email ID`, `Passcode`, `Faculty Name`, `Department`).
