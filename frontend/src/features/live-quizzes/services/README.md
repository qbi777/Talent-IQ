# Live Quiz HTML Engine (`frontend/src/features/live-quizzes/services/`)

Dedicated generator emitting standalone, offline-resilient `*-live-quiz.html` assessments with 1-second marked-row synchronization.

## Files

* **`liveQuizHtmlEngine.ts`** — Generates the complete Live Quiz HTML/CSS/JS application supporting all 5 question types (`350ms` text debounce + immediate flush), zero negative-mark penalties in Live Quiz mode, `(Student ID, Email)` offline roster entry with HTML roster name precedence, `1s` `localStorage` + `2s` `IndexedDB` crash recovery within valid schedule windows, `isSessionLockedOut` malpractice/timer-expiry enforcement, `dbLocation.rowNumber` O(1) live sync every `1s`, and mandatory end-of-quiz wait-for-internet sync lock.
