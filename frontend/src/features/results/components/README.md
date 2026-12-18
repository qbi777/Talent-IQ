# Results Components (`frontend/src/features/results/components/`)

Interactive candidate result review, subjective scoring, and export toolbar.

## Files

* **`ResultsDashboard.tsx`** — Reconciles `Exam_Logbook`, `MCQstore` Drive Config, and Google Sheet sub-tab results (while guarding unsynced local edits), provides **Session Dashboard** jump navigation, renders Question-Wise Correct/Wrong/Skipped student audits, scores `short_answer` & `descriptive` responses manually, imports candidate `.json` receipts, and exports CSV/XLSX reports.
