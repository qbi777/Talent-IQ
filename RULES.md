# Talent-IQ — Complete Platform & HTML Engine Rules

This document specifies every operational, security, offline resilience, synchronization, database, and candidate behavioral rule governing **Talent-IQ**, **Examination HTML (`*-exam.html`)**, and **Live Quiz HTML (`*-live-quiz.html`)**.

---

## 📚 Table of Contents

1. [Master Papers vs. Examination Sessions vs. Live Quizzes](#1-master-papers-vs-examination-sessions-vs-live-quizzes)
2. [Deletion & Audit Trail Rules (`Deletion_Log`)](#2-deletion--audit-trail-rules-deletion_log)
3. [Universal HTML Rules (Examination HTML & Live Quiz HTML)](#3-universal-html-rules-examination-html--live-quiz-html)
4. [3-Stage Encryption & Access Security Rules](#4-3-stage-encryption--access-security-rules)
5. [Examination HTML (`*-exam.html`) Specific Rules](#5-examination-html--examhtml-specific-rules)
6. [Live Quiz HTML (`*-live-quiz.html`) Specific Rules](#6-live-quiz-html--live-quizhtml-specific-rules)
7. [Proctoring & Malpractice Rules](#7-proctoring--malpractice-rules)
8. [Question Document Import, Locking, Randomization & Evaluation Rules](#8-question-document-import-locking-randomization--evaluation-rules)
9. [Dashboard, Attendance & Analytics Rules](#9-dashboard-attendance--analytics-rules)

---

## 1. Master Papers vs. Examination Sessions vs. Live Quizzes

Talent-IQ strictly separates **question authoring** from **live test execution**:

| Concept | `Paper Role` | What It Owns | Google Workspace Storage |
| :--- | :--- | :--- | :--- |
| **Master Question Paper** | `Paper` | Only questions, options, `[CORRECT]` answer keys, marks, negative marks, question topics (`typeOf`), explanations, grading rubrics, diagrams, per-question lock flags, and randomization settings (`shuffleQuestions`, `randomQuestionLimit`, `randomizeOptions`). | `MCQstore/{TestCode} - {ExamName}/QuestionPaper` (Drive Doc) + `ExamConfig_{TestCode}.json` + `Exam_Logbook` row. **Does not require a candidate result sub-sheet.** |
| **Examination Session (Slot)** | `Slot` / `Session` | Inherits questions from a Master Paper (`Parent Test Code`) and adds a dedicated **Exam Date**, **Time Window (`Start - End`)**, **Duration**, **Slot Name**, security locks, and an **Authorized Student Roster**. | Own `Exam_Logbook` row (`Parent Test Code` linked) + dedicated Google Sheet sub-sheet tab (`Result Tab Name`) pre-populated with all eligible student rows (`Live Status = Not Appeared`) + `ExamConfig`. |
| **Live Quiz Session** | `Slot` or `Paper` with `sessionMode = live_quiz` | Can be created directly or branched/converted from any Paper or Session Slot. Supports optional **Clan Name** teams, continuous **1-second Google Sheet live updates**, and live leaderboard polling. | Dedicated Google Sheet sub-sheet tab pre-populated with roster rows (`Live Status = Not Appeared`, including `Clan Name`) + `Exam_Logbook` row (`Session Mode = live_quiz`). |

### Branching & Sync Rules
* **Automatic Session Branching:** When taking an existing Master Paper and modifying its **Schedule (Date / Time Window / Slot Name)** or **Eligible Student Roster**, the platform branches that configuration as a **new Examination Session** so the parent Master Paper remains reusable across multiple cohorts or slots.
* **Save & Sync Data Base (`createExamRecord` + `syncRoster`):**
  * Saving or syncing a Session or Live Quiz writes/updates the `MCQstore` Drive folder, Drive Doc, `ExamConfig_{TestCode}.json`, `Exam_Logbook` row, and Department Google Sheet sub-sheet.
  * Every eligible student in `allowedStudents` is pre-populated in the session's Google Sheet sub-sheet with `Live Status = Not Appeared` (alongside `Student Name`, `Student Mail`, `Student ID`, and `Clan Name`).
  * **Zero Metric Distortion:** Pre-populated `Not Appeared` rows are excluded from `Attended`, `Average Mark`, `Highest Mark`, and `Rank` calculations until a student actually joins/submits.
  * When a student later joins or submits via Examination HTML or Live Quiz HTML, their answers and marks write **directly in-place** onto their existing Google Sheet row under their `Student Name` and `Student ID`.
* **Sync from Master:** Branched slots can pull updated question banks, answer keys, marks, or locked states from their parent Master Paper via **Sync Master** inside `ExamEditor` or **Papers (`PaperStoryDashboardSection`)**.

---

## 2. Deletion & Audit Trail Rules (`Deletion_Log`)

**Deleting a Paper** and **Deleting a Session / Live Quiz** are explicitly distinct actions handled by `deleteExamRecord`:

* **Deleting a Master Paper (`deleteSubSheet: false`):**
  * Retires the Master Paper from the usable paper pool (`Exam_Logbook` row & `MCQstore` Drive folder for that Master Test Code).
  * **Preserves** all conducted child Session / Live Quiz result sub-sheets in the Department Google Sheet unless a faculty member explicitly opts to cascade-delete specific child slots.
  * Requires typing the exact Paper Title inside `ConfirmModal` before executing.
* **Deleting an Examination Session or Live Quiz (`deleteSubSheet: true`):**
  * Deletes that session's database data completely: deletes the dedicated Google Sheet sub-sheet tab from the Department Spreadsheet, removes its `Exam_Logbook` row, and cleans up its session Drive artifacts while **leaving the parent Master Paper untouched**.
* **Mandatory Audit Log (`Deletion_Log`):**
  * Every Paper, Slot, Session, or Live Quiz deletion writes a timestamped 16-column record to the `Deletion_Log` tab in the Master Logbook spreadsheet capturing `Deleted At`, `Entity Type`, `Test Code`, `Title`, `Slot Name`, `Parent Test Code`, actor details (`Deleted By Name`, `ID`, `Email`, `Role`), `Department`, `Result Tab Name`, `Eligible Students`, `Attended Submissions`, `Drive Cleaned`, and cascade notes.

---

## 3. Universal HTML Rules (Examination HTML & Live Quiz HTML)

Both **Examination HTML** and **Live Quiz HTML** enforce these core rules:

### Rule 3.1 — Offline-First Operation & Entry Validation
* Both HTML engines operate **100% offline** after the HTML file is opened and unlocked.
* **When Internet Is Absent (or Unreachable) at Entry:**
  * The HTML validates the student **solely offline** against the embedded `allowedStudents` roster using **(Register Number / Student ID + Email ID)** (case-insensitive normalization; strips internal prefixes cleanly).
  * If `allowedStudents` is populated and `(Student ID, Email ID)` matches an entry, entry succeeds immediately without waiting for network connectivity.
  * If `allowedStudents` is populated and `(Student ID, Email ID)` does **not** match, entry is blocked immediately.
  * If `allowedStudents` is empty (**Open Registration**), any valid `(Name, Student ID, Email ID)` entry is permitted.

### Rule 3.2 — HTML Roster Student Name Precedence (Canonical Name Rule)
* Regardless of what Student Name a candidate types into the registration input box at test start, if `allowedStudents` contains a match for their `(Register Number / Student ID, Email ID)`:
  * The **Student Name embedded in the HTML roster (`rosterEntry.name`) ALWAYS overrides the typed name**.
  * That canonical HTML roster name (and canonical `studentId` / `email`) is stored in the active session, displayed in the workspace header, included in PDF/JSON receipts, and sent to the Google Sheet database (`Student Name` column).
  * Only when `allowedStudents` is empty (**Open Registration**) is the student's typed name used directly.

### Rule 3.3 — End-of-Session Internet Requirement & Page-Close Lock
* Internet is **not required during test-taking**; the **only mandatory time for internet connectivity is at final submission** to sync final marks and answers to the Google Sheet database.
* When the student submits (or timer expires / malpractice triggers) while offline or when the database cannot confirm receipt:
  * The submission enters an active **"Waiting for Internet & Database Sync"** state (`syncState !== "synced"` / `hasUnsyncedData() === true`).
  * **The HTML prevents closing or navigating away:**
    * Browser `beforeunload` interception warns/blocks closing while status is `in_progress` OR final submission `syncState !== "synced"`.
    * All exit / new-student / finish buttons remain **disabled and locked** until confirmed saved (`SUB_<submissionId> = SAVED`).
  * The page automatically probes connectivity and retries uploading **every 2 seconds** until internet returns and database persistence is confirmed, at which point `syncState` becomes `"synced"` and exit/continuation controls unlock.

### Rule 3.4 — Crash, Power-Loss & Browser Restart Continuation Within Valid Live Time Window
* Every student action (selecting/changing an answer, flagging a question, navigating Next/Previous, ticking 1 second on the countdown timer, or resolving a marked DB row) immediately updates progress:
  * **Synchronous `localStorage` backup every 1 second** (`lastUpdatedAt`, `currentIndex`, `remainingSeconds`, `selectedAnswers`, `flagged`, `questionOrder`, `optionOrders`, `questionTimes`, `dbLocation`, `student`).
  * **Asynchronous `IndexedDB` persistence** every 1–2 seconds and immediately on answer change, `pagehide`, `unload`, and `visibilitychange` (`document.hidden`).
* If the student's laptop, mobile phone, or desktop shuts down, loses battery, crashes, or closes mid-test and the student reopens the HTML:
  1. The engine compares `IndexedDB` and `localStorage` checkpoints and automatically selects the **fresher snapshot** (highest `lastUpdatedAt`, breaking ties by lowest `remainingSeconds`).
  2. **Mandatory Live Schedule Check:** Before resuming, the engine verifies that the current browser date & clock fall inside the live schedule window (`windowDate`, `windowStart`–`windowEnd`) whenever `timeLockEnabled` is active.
     * **If the schedule date and time window is valid:** The student resumes at the **exact question (`currentIndex`) and remaining timer (`remainingSeconds`)** where they left off, with all saved answers and question timings intact.
     * **If the schedule date or time window has expired / is outside the valid window:** The HTML shows the **Time-Locked Screen** and **refuses continuation**.

---

## 4. 3-Stage Encryption & Access Security Rules

Offline HTML files are encrypted by `frontend/src/features/exam-builder/services/offlineExamBuilder.ts` using the staged envelopes in `exam-runner/src/security/examPackageSecurity.ts` before download:

1. **Stage 1 — Schedule Window Cryptographic Lock (Optional):**
   * Authenticated **SHA-256 CTR + 16-byte MAC + XOR whitening** (`TIQ_DATA_V3|`).
   * Unlocks automatically only when the device's real-world date & time match `windowDate` + `windowStart`–`windowEnd` (can be disabled via **Open Anytime** / `timeLockEnabled = false`).
2. **Stage 2 — Server-Verified GPS Geofence (Optional):**
   * Inner **AES-256-GCM** envelope bound to campus GPS coordinates (`100m`, `200m`, or `300m` radius presets).
   * **Zero Coordinates in HTML:** Latitude, longitude, and radius are stored only in `Exam_Logbook` / Drive Config and are **never embedded inside the HTML file**.
   * Requires online call to `verifyExamLocation` at unlock, which checks Haversine distance + GPS accuracy padding server-side and returns a nonce-masked key (`maskedKey`). Once unlocked, the test proceeds offline as normal.
3. **Stage 3 — Faculty Passcode Lock (Optional):**
   * Inner **AES-256-GCM** envelope derived via **PBKDF2-SHA256 (`15,000` iterations)** from an in-person passcode (minimum 4 characters; never stored in plaintext in the HTML).

---

## 5. Examination HTML (`*-exam.html`) Specific Rules

Built by `frontend/src/features/exam-builder/services/offlineExamBuilder.ts` + `exam-runner/templates/offlineExamTemplate.ts` (encryption in `exam-runner/src/security/examPackageSecurity.ts`):

* **Strict One-Attempt Enforcement (Submitted Exams):**
  * When online, `checkStudent` verifies Google Sheet status before starting a fresh session:
    * `Not Appeared` pre-populated rows → **Allowed to start**.
    * Locally interrupted `in_progress` session on the device → **Resumes seamlessly** at the exact saved question (`currentIndex`) and `remainingSeconds` (and auto-submits immediately if `remainingSeconds <= 0` so offline restarts cannot grant extra time).
    * Already `Submitted` in Google Sheets → **Duplicate submission blocked** (both at pre-check and in `doPost` `saveResult` when `Live Status` is already attended/submitted).
* **Auto-Save + Submission Lock:**
  * Saves synchronously to `localStorage` every `1s` and to `IndexedDB` every `2s`.
  * On Submit, sends final answers (`saveResult` / `submitExam`) via `fetch` with hidden iframe form fallback and polls `?action=status` until `SUB_<submissionId> = SAVED`.
  * Until saved (`hasUnsyncedData()`), closing the page triggers `beforeunload` warning and retries every `2s`.
* **Post-Submission DOM Seal (Shared Lab Computer Safe):**
  * Once finalized and synced, `#EXAM_MASTER_STRING` is overwritten in the live DOM with `SEALED_CORRUPTED:...` and the current browser tab's `sessionStorage` is marked sealed so the same copy cannot be re-submitted in that browser tab. Opening a fresh `.html` file allows another eligible student on a shared lab PC to take the exam cleanly.
* **Offline Receipt Download:**
  * Candidates can download a timestamped `.json` submission receipt usable in **Results → Import Receipt JSON** for manual reconciliation if ever needed.

---

## 6. Live Quiz HTML (`*-live-quiz.html`) Specific Rules

Built by `frontend/src/features/exam-builder/services/offlineExamBuilder.ts` + `frontend/src/features/live-quizzes/services/liveQuizHtmlEngine.ts` (encryption in `exam-runner/src/security/examPackageSecurity.ts`):

* **Continuous Live Entry & Zero Duplicate Blocking:**
  * Entering and attempting questions writes each change locally and streams updates to Google Sheets.
  * **Reopen / Continue Rule:** After submission or interruption, if the student reopens the Live Quiz HTML while the schedule window is open, **no duplicate-student rejection is shown**—the student is treated as continuing/updating the same quiz session (`allowUpsertOnResubmit: true`, `upsertByStudent: true`), resuming prior answers (`selectedAnswers`) and question order (`servedIds`) seamlessly.
  * Server-side `consolidateStudentRowsToSingleRow` guarantees each `(Student ID, Student Mail)` occupies **exactly one row** in the Google Sheet tab.
* **Marked Database Row & 1-Second Live Sync (`liveQuizSync`):**
  * Upon joining or probing `checkStudent` / `getResults`, the HTML locks onto and persists `dbLocation = { spreadsheetId, tabName, rowNumber }`.
  * Every `liveQuizSync` POST includes `targetRowNumber` and `markedRowNumber`.
  * **1-Second Loop:** While online and `in_progress`, `startLiveQuizHeartbeatLoop()` dispatches a live update **every 1 second** (`>= 950ms` interval) plus immediate sync on every answer selection, question switch, flag, or timer update.
  * **Backend O(1) Fast Path:** `doPost` (`apps-script/Code.gs`) reads only the marked `targetRowNumber`, verifies `(Student ID, Student Mail)` and header alignment, skips full-sheet scans/migrations, writes answers/marks/times in-place, throttles rank recalculation (`CacheService`, max once every 3s during heartbeats, immediate on mark changes or final submit), and rejects out-of-order stale packets via monotonic `Sync Seq`.
* **Offline Resilience During Live Quiz:**
  * If internet drops mid-quiz, the student continues answering uninterrupted; every change updates `localStorage` (every 1s) and `IndexedDB` (every 2s), marks `liveDirty = true`, displays an offline status banner, and probes/reconnects **every 2 seconds**.
  * The instant internet returns, the queued state flushes automatically in-place to Google Sheets.
* **Mandatory End-of-Quiz Sync Lock:**
  * Submitting offline opens the Results summary paired with the **"Waiting for Internet & Database Connection — Do Not Close This Page"** banner.
  * `beforeunload` blocks closing and the **Continue / Re-enter Quiz** control stays disabled until `syncState === "synced"` is confirmed via `?action=status`.
* **Live Quiz Dashboard Real-Time Reflection:**
  * `LiveQuizDashboardSection.tsx` polls `getResults` from Google Sheets at configurable `1s / 2s / 5s / Paused` intervals, pulling exact per-question answers, `Total Mark`, `Time Taken`, `Rank`, `Clan Name`, and `Live Status` (`In Progress` / `Submitted` / `Not Appeared`).

---

## 7. Proctoring & Malpractice Rules

Enforced identically across both **Examination HTML** and **Live Quiz HTML**:

1. **Fullscreen Activation:** Submitting the student entry form arms proctoring and enters browser fullscreen.
2. **Monitored Violations:**
   * Exiting fullscreen (`fullscreenchange` / `webkitfullscreenchange`).
   * Minimizing browser or switching tabs (`visibilitychange` when `document.hidden`).
   * Switching applications or losing window focus (`blur` sustained for > 300ms when `!document.hasFocus()`).
3. **2-Warning + 8-Second Grace Window Policy:**
   * Violation #1 & #2 open a modal showing **`Chance X of 2`** and an **`8s` live countdown** (`Return to Fullscreen Now`).
   * Returning to fullscreen with active window focus within 8 seconds clears the grace modal cleanly.
   * **Auto-Submit as Malpractice:** Exceeding **2 warnings** (`violationCount > 2`) OR letting the **8-second grace countdown expire** triggers immediate automatic submission with **`Proctoring Status = Malpractice (<reason>)`**.
4. **Live Quiz Proctoring Note:** Even if triggered, Live Quiz sync flags `malpractice: true` and `proctoringStatus` immediately into the student's Google Sheet row and leaderboard badge.

---

## 8. Question Document Import, Locking, Randomization & Evaluation Rules

### Question Types Supported
1. `single_choice` — One `[CORRECT]` option; auto-graded with optional `negativeMarks`.
2. `multiple_choice` — Multiple `[CORRECT]` options; exact set match auto-graded.
3. `true_false` — Two options (`True` / `False`); auto-graded.
4. `short_answer` — Concise text answer; queued/reviewable via `gradingRubric` / manual grading.
5. `descriptive` — Long-form response; manual faculty scoring in **Results → Review & Grade**.

### Document Import Format Rules (`.pdf` / `.docx` / `.doc` / `.txt`)
* Question headers: `Q01 [Topic · type] (N marks): Prompt...` (with optional `(-M negative)`).
* Options: `A. ...`, `B. ...` with **`[CORRECT]`** appended to correct answer line(s).
* Optional lines: `Explanation: ...`, `Rubric: ...`, and embedded diagrams (`documentQuestionParser.ts` extracts inline images).
* A downloadable **Rules + Sample Format PDF** is built directly into `ExamDocumentImportPanel.tsx`.

### Locking & Randomization Rules
* **Lock Question (`locked: true`):** Prevents accidental edits to prompt, options, correct answers, marks, and order in the Studio and persists to Drive Config / Google Doc.
* **Random Question Limit (`randomQuestionLimit`):** When set below bank size (e.g., `10` out of `20` questions), each student receives a shuffled subset of `N` questions; effective `maxMarks` scales to served questions, and unserved bank questions are recorded in Google Sheets as **`Not Served`** (never penalized as Wrong or Unanswered).

---

## 9. Dashboard, Attendance & Analytics Rules

* **Attended vs. Not Appeared Separation:** Only candidates whose row has left `Not Appeared` (`In Progress` with activity or `Submitted`) count toward `Attended`, `Average Mark`, `Highest Mark`, pass rate, and leaderboard `Rank`.
* **Live Rank Tie-Breaking:** Candidates are ranked by **Highest `Total Mark` first**, then **Lowest `Time Taken` (faster completion wins ties)**.
* **Behavioral Stress Analytics:** Analyzes inter-question time variance (`Δt`), panic rushes (very fast wrong answers), overtime stalls, and post-error recovery rate to classify Stress Level & Stress Management tiers without mocking any metrics.
* **Authenticated 30-Minute Session Persistence:** Faculty/Admin sessions persist across reloads and **New Tab** student profile jumps for 30 minutes via `localStorage`, `Cache Storage`, `BroadcastChannel`, and `#tiq_auth=` URL state.
