# Exam Builder Services (`frontend/src/features/exam-builder/services/`)

Standalone encrypted HTML bundle compilation and printable paper / JSON backup exporters.

## Files

* **`offlineExamBuilder.ts`** — Normalizes question images, packages `OfflineExamBundlePayload` (preserving all 5 question formats, `negativeMarks`, `correctTextAnswer`, `gradingRubric`), applies Stage 1/2/3 encryption (`examPackageSecurity.ts`), and builds `*-exam.html` or delegates `live_quiz` sessions to `liveQuizHtmlEngine.ts`.
* **`exportBundle.ts`** — Exports printable Paper HTML, Exam JSON backups, and delegates receipt / Excel exports cleanly.
