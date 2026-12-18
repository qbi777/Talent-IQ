# Core Domain Types (`packages/core/src/types/`)

Canonical TypeScript interfaces shared across the frontend, HTML generators, and storage layers.

## Files

* **`index.ts`** — Re-exports all domain type modules.
* **`exam.ts`** — `Exam`, `PaperRole`, `SessionMode`, `ExamStatus`, `DistributionType`, `MasterDiffSummary`, `PublicExamView`.
* **`question.ts`** — `Question`, `QuestionOption`, `QuestionType`, `ParsedDocumentResult`.
* **`student.ts`** — `AllowedStudent`, `AdminSession`, `DirectoryFacultyMember`.
* **`submission.ts`** — `Submission`, `QuestionResponseRecord`, `ExamStatistics`.
* **`logbook.ts`** — `LogbookEntry`, `DeletionLogEntry`, `SubSheetSyncPayload`, `DepartmentSheetConfig`.
