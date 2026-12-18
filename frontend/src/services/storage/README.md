# Local Browser Storage & State (`frontend/src/services/storage/`)

Authoritative client working store managing Master Papers, Examination Sessions, Live Quizzes, rosters, submissions, and Drive config hydration.

## Files

* **`staticStore.ts`** — Manages `localStorage` collections (`exams`, `submissions`), roster sanitization (`sanitizeAllowedStudents`, optional `phoneNumber`), Master Paper vs. Session Slot branching (`createSlotFromPaper`, `createLiveQuizFromPaper`), `syncSlotFromMaster`, `hydrateExamFromDriveConfig` (protecting unsynced local changes when `forceRefreshQuestions: false` and isolating Master Papers with `subSheetName: undefined`), and deletion cleanup.
