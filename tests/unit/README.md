# Unit Tests (`tests/unit/`)

Fast, isolated unit tests covering domain calculation and evaluation rules.

## Files

* **`core-grading.test.mjs`** — Tests `evaluateSubmissionAgainstExam`, `applyManualGradesToSubmission`, and `getEffectiveExamTotalMarks` across all 5 question types, `multiple_choice` set matching, `negativeMarks` (Exam vs. Live Quiz), pass boundaries, and `randomQuestionLimit`.
