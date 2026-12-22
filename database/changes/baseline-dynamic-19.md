# Baseline change record — dynamic-19

This is a **documentation baseline**, not a migration. No database structure was changed,
created, or migrated when this record was written; it snapshots the architecture as audited
in Phase 7A so future schema changes can be diffed against it.

## Baseline state (SCRIPT_VERSION `dynamic-19`)

- **Backend:** five Apps Script files (`Code.gs` entry points, `Config.gs`, `Model.gs`,
  `Processor.gs`, `Utility.gs`) deployed as one Web App (`Execute as Me`, access `Anyone`).
  Entry points/actions, locks, `SUB_<id>` duplicate state, and `TIQ_LBM_`/`TIQ_RANK_` throttles
  are documented in `database/documentation/data-flow.md`.
- **Schemas:** `Exam_Logbook` 29 columns, `Deletion_Log` 16 columns (both positional,
  `apps-script/Config.gs`), canonical department result tabs built by
  `buildCanonicalHeaders` (`apps-script/Model.gs`), Faculty Directory CSV (frontend-read).
  See `database/schemas/`.
- **Drive:** `MCQstore` folder with per-exam `{TestCode} - {ExamName}` subfolders holding the
  QuestionPaper Doc and `ExamConfig_<TestCode>.json`.
- **Browser storage:** SPA `localStorage` keys and 30-minute multi-store auth session;
  student-runner IndexedDB/localStorage checkpoints in generated HTML. See
  `database/documentation/browser-storage.md`.
- **Generated exam files:** standard exams from `exam-runner/templates/offlineExamTemplate.ts`
  + security envelopes in `exam-runner/src/security/examPackageSecurity.ts`; live quizzes from
  `frontend/src/features/live-quizzes/services/liveQuizHtmlEngine.ts`. Encryption domains include
  `TIQ_DATA_V3|`, `TIQ-GEO-V1`/`TIQ-GEO-V2|`, `TIQ-GEO-KEY-V1|`, `TIQ-NONCE|`, `TIQ_PASS_V1|`, `TIQ-PASS-V1`.
- **Tests:** Node built-in test runner foundation under `tests/` (template integrity, crypto
  round-trips, core grading, schema guards, generation smoke test); no external test framework.

## How to record future changes

Append a dated entry per schema/storage/API change: what changed, source file(s), and whether
existing generated HTML files / sheet rows remain compatible. Never edit past entries.
