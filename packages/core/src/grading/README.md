# Core Grading Engine (`packages/core/src/grading/`)

Authoritative client/shared grading, manual evaluation, statistics, and CSV generation logic.

## Files

* **`EvaluationEngine.ts`** — Exports `evaluateSubmissionAgainstExam`, `applyManualGradesToSubmission`, `computeExamStatistics`, `buildCsvContent`, `getSubmissionAnswerForQuestion`, and `isSubmissionCountedAsOfficial`. Enforces identical scoring across all 5 question formats (`single_choice`, `multiple_choice` set equality, `true_false`, `short_answer` exact match vs `pending_manual`, `descriptive`), exam-vs-live-quiz `negativeMarks` handling, and `randomQuestionLimit` `Not Served` semantics.
* **`MarkCalculation.ts`** — Exports `calculateExamTotalMarks` and `getEffectiveExamTotalMarks` (respecting `randomQuestionLimit` subset caps).
