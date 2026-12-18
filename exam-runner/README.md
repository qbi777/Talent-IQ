# Exam Runner

Standalone student examination application, separate from the faculty frontend.

Per the approved target architecture the application is organised as:

- `src/runner/` — exam runner, question rendering, navigation
- `src/storage/` — answer storage and the offline (IndexedDB) adapter
- `src/security/` — encryption service and answer-key handling
- `src/synchronization/` — sync service, submission queue, sync acknowledgement
- `src/utils/`
- `templates/` — offline exam HTML template

## Current layout (Phase 6B)

- `templates/offlineExamTemplate.ts` holds the serialized offline exam template (moved byte-identically from `frontend/src/services/offlineExamTemplate.ts`). It is kept as a TypeScript module exporting the same four template segments rather than a single `.html` file, because the exam generator interleaves runtime values (file token, encrypted master string, scrubbed string pool) between those segments at generation time.
- `src/security/examPackageSecurity.ts` holds the faculty-side exam-package encryption logic (Stage 1 time-slot, Stage 2 location, and Stage 3 passcode envelopes), moved verbatim from `offlineExamBuilder.ts`. The generator in `frontend/src/features/exam-builder/services/offlineExamBuilder.ts` imports it from here; the unused `encryptStage2LocationEnvelope` export is retained.
- The live quiz HTML generator remains in `frontend/src/features/live-quizzes/services/liveQuizHtmlEngine.ts` and is intentionally not part of this package.
- Exam payload construction and HTML assembly/download remain faculty-side in `frontend/src/features/exam-builder/services/offlineExamBuilder.ts`.

## The student runner is embedded in generated HTML

The actual student-facing exam runner (question rendering, navigation, timers, answer persistence, geo/passcode screens, submission and sync retry) does not exist as separable TypeScript modules. It is embedded inside the generated standalone HTML file: for standard exams it is the obfuscated script carried by the offline template segments, and for live quizzes it is the script built by `liveQuizHtmlEngine.ts`. Generated files are distributed to students and must keep working against the existing Apps Script backend, so the embedded runner code is retained intact inside the template/engine strings.

## Intentionally empty folders

`src/runner/`, `src/storage/`, `src/synchronization/`, and `src/utils/` are intentionally empty. Browser storage (IndexedDB/localStorage), synchronization/retry logic, and runner utilities currently exist only inside the generated HTML, and faculty-side storage/sync already live in `frontend/src/services/storage/` and `frontend/src/services/integrations/`. No placeholder modules have been created; these folders should only be populated if genuinely extractable modules exist in a future phase.
