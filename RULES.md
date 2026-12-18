# Talent-IQ — Exam Creation, Process & Platform Rules

This document is the authoritative specification for **exam creation, operational workflow, security, offline resilience, synchronization, evaluation, database behavior, and candidate rules** across **Talent-IQ**, **Examination HTML (`*-exam.html`)**, and **Live Quiz HTML (`*-live-quiz.html`)**.

---

## 📚 Table of Contents

1. [End-to-End Exam Creation & Operational Process](#1-end-to-end-exam-creation--operational-process)
2. [Master Papers vs. Examination Sessions vs. Live Quizzes](#2-master-papers-vs-examination-sessions--live-quizzes)
3. [Deletion & Audit Trail Rules (`Deletion_Log`)](#3-deletion--audit-trail-rules-deletion_log)
4. [Universal HTML Rules (Examination HTML & Live Quiz HTML)](#4-universal-html-rules-examination-html--live-quiz-html)
5. [3-Stage Encryption & Access Security Rules](#5-3-stage-encryption--access-security-rules)
6. [Examination HTML (`*-exam.html`) Specific Rules](#6-examination-html--examhtml-specific-rules)
7. [Live Quiz HTML (`*-live-quiz.html`) Specific Rules](#7-live-quiz-html--live-quizhtml-specific-rules)
8. [Proctoring & Malpractice Rules](#8-proctoring--malpractice-rules)
9. [Question Import, Locking, Randomization & 5-Type Evaluation Rules](#9-question-import-locking-randomization--5-type-evaluation-rules)
10. [Dashboard, Attendance, Export & Analytics Rules](#10-dashboard-attendance-export--analytics-rules)

---

## 1. End-to-End Exam Creation & Operational Process

Every assessment in Talent-IQ follows a strict **9-stage lifecycle** from authoring to archived analytics:

### Stage 1 — Faculty Sign-In & Context Binding
* Faculty sign in via `AdminLoginView` against the live institutional **Faculty Directory CSV** (`Faculty ID`, `Email ID`, `Passcode`), or Super Admin PBKDF2-SHA256 credentials.
* Authenticated context (`Faculty ID`, `Faculty Name`, `Department`, target Spreadsheet & Script URL) persists for **30 minutes** across reloads and **New Tab** profile launches (`localStorage`, `Cache Storage`, `BroadcastChannel`, `#tiq_auth=`).

### Stage 2 — Authoring the Master Question Paper (`paperRole: 'paper'`)
* Create a new paper from **Examinations / Overview → Create Paper** (never pre-attaches a candidate result tab).
* Enter core metadata: **Paper Title**, **Subject**, **Test Code** (e.g., `TIQ-2026-01436`), **Duration (min)**, **Passing Percentage (%)**, and candidate **Instructions**.
* Author questions manually or import directly from **`.pdf`, `.docx`, `.doc`, `.txt`, `.csv`, or `.xlsx`** via `ExamDocumentImportPanel`:
  * Supports all **5 formats**: `single_choice`, `multiple_choice`, `true_false`, `short_answer`, `descriptive`.
  * Supports positive `marks`, wrong-answer `negativeMarks`, `topic` tag, `explanation`, `correctTextAnswer` / `gradingRubric`, and inline diagram attachments (compressed Base64 Data URIs).
* Lock finalized items using **Lock Question** (`locked: true`) to protect prompts, options, `[CORRECT]` keys, marks, and order against accidental overwrites during subsequent Drive hydration.
* Optionally enable **Shuffle Questions**, **Randomize Options**, and **Random Question Limit** (`N` random questions served per student out of the total bank).

### Stage 3 — Branching into an Examination Session or Live Quiz (`paperRole: 'slot'`)
* Master Papers **only own questions, options, `[CORRECT]` keys, and bank rules**. To conduct a test with students:
  1. Click **Add Slot** to branch a **Standard Examination Session (`sessionMode: 'exam'`)**, OR
  2. Click **Convert to Live Quiz** to branch a **Live Quiz Session (`sessionMode: 'live_quiz'`)**.
* Editing a schedule (`Exam Date`, `Window Start`, `Window End`, `Slot Name`) or student roster on a paper branches it into a dedicated session so the Master Paper remains clean and reusable across multiple batches/cohorts.
* Each branched session independently configures:
  * **Slot Name**, **Session Test Code** (e.g., `TIQ-S1` or `TIQ-LQ1`), optional custom **Data Base Tab Name** override.
  * **Date**, **Start Time**, **End Time**, **Duration (min)**, **Passing Percentage (%)**, **Random Question Limit**.
  * **Security Locks**: Stage 1 **Time Lock**, Stage 2 **Geographical Location Lock** (`100m–300m`), Stage 3 **Faculty Passcode Lock**.

### Stage 4 — Student Roster Assignment (`StudentRosterManager`)
* Add authorized candidates manually or drag-and-drop **`.xlsx` / `.xls` / `.csv`** files.
* **Required identity fields:** `Name`, `Register Number`, `Email` (valid email format).
* **Optional fields:** `Phone Number` (optional across manual entry, CSV/Excel import, and offline verification), `Clan Name` (`Clan` / `Team` / `Squad` — used for Live Quiz team leaderboards and exports).
* Duplicate Register Numbers are automatically deduplicated and surfaced in a duplicate audit log.
* Leaving the roster empty allows **Open Registration** when the HTML is distributed.

### Stage 5 — Save & Sync Data Base (`createExamRecord` + `syncRoster`)
* Clicking **Save & Sync Data Base** (or **Create Slot / Live Quiz & Sync Data Base**):
  1. Upserts the session/paper row in the 29-column **`Exam_Logbook`**.
  2. Creates or updates `MCQstore/{TestCode} - {ExamName}/` in Google Drive containing the formatted **`QuestionPaper`** Google Doc (with embedded diagrams) and **`ExamConfig_{TestCode}.json`**.
  3. For Sessions (`slot`) and Live Quizzes (`live_quiz`), provisions the dedicated Department Google Sheet sub-sheet (`{Title/Slot}_YYYY-MM-DD_HHMM-HHMM_FacID`), removes stale unattempted (`Not Appeared`) rows when a roster shrinks (`pruneRemoved: true`), pre-populates current eligible students as `Live Status = Not Appeared`, and recomputes accurate `Eligible Students` / `Not Appeared` metrics.
* Master edits later made on a parent Paper can be pushed selectively into child sessions via **Sync Master** inside `ExamEditor` or **Papers (`PaperStoryDashboardSection`)**.

### Stage 6 — Encrypted Offline HTML Export & Distribution (`ShareExamModal` / `ExamEditor`)
* Export standalone zero-dependency **`*-exam.html`** (Standard Exam) or **`*-live-quiz.html`** (Live Quiz) bundles via Web Crypto encryption.
* Distribute directly over LMS, local file share, USB, or Gmail Compose with eligible candidate emails prefilled in **BCC**.

### Stage 7 — Candidate Execution (Offline-First + Proctoring)
* Candidates open the HTML file locally (`file://` or web URL), pass active Security Locks (Time / GPS / Passcode), verify `(Register Number, Email ID)` against the embedded roster, and automatically enter **Fullscreen Proctoring**.
* Continuous `1s` `localStorage` + `2s` `IndexedDB` checkpoints ensure exact crash/power-loss recovery within the valid schedule window.
* Live Quizzes additionally stream marks/answers/timings every **1 second** when online (and queue/retry seamlessly when offline).
* Final submission locks page closing until database receipt is confirmed (`SUB_<submissionId> = SAVED`).

### Stage 8 — Evaluation, Manual Review & Reconciliation (`ResultsDashboard`)
* Objective items (`single_choice`, `multiple_choice`, `true_false`) and exact-match `short_answer` responses auto-grade identically across the HTML runner, `EvaluationEngine`, and Apps Script `Processor.gs`.
* `descriptive` answers and non-exact `short_answer` answers remain `Pending` until faculty grade them in **Results → Review & Grade**.
* Missing syncs can also be reconciled anytime via **Import Receipt JSON** (`.json` receipt downloaded by the candidate).

### Stage 9 — Reporting, Deletion & Archival
* Export 2-tab Clan-enabled `.xlsx` workbooks, `.csv` sheets, and 3-level PDF reports (`Overall`, `Student Wise`, `Session`).
* Retire unused Master Papers (`deleteSubSheet: false`) without harming conducted session tables, or permanently delete a Session/Live Quiz tab (`deleteSubSheet: true`) — every deletion is audited in **`Deletion_Log`**.

---

## 2. Master Papers vs. Examination Sessions vs. Live Quizzes

Talent-IQ strictly separates **question authoring** from **live test execution**:

| Concept | `Paper Role` | What It Owns | Google Workspace Storage |
| :--- | :--- | :--- | :--- |
| **Master Question Paper** | `paper` | Only questions, options, `[CORRECT]` answer keys, marks, negative marks, question topics (`typeOf`), explanations, grading rubrics, diagrams, per-question lock flags, and randomization settings (`shuffleQuestions`, `randomQuestionLimit`, `randomizeOptions`). | `MCQstore/{TestCode} - {ExamName}/QuestionPaper` (Drive Doc) + `ExamConfig_{TestCode}.json` + `Exam_Logbook` row. **`subSheetName` remains `undefined` (no result sub-sheet).** |
| **Examination Session (Slot)** | `slot` | Inherits questions from a Master Paper (`Parent Test Code`) and adds a dedicated **Exam Date**, **Time Window (`Start - End`)**, **Duration**, **Passing %**, **Slot Name**, Stage 1/2/3 security locks, and an **Authorized Student Roster**. | Own `Exam_Logbook` row (`Parent Test Code` linked) + dedicated Google Sheet sub-sheet tab (`Result Tab Name`) pre-populated with all eligible student rows (`Live Status = Not Appeared`) + `ExamConfig`. |
| **Live Quiz Session** | `slot` or `paper` with `sessionMode = live_quiz` | Can be created directly or branched/converted from any Paper or Session Slot. Supports optional **Clan Name** teams, continuous **1-second Google Sheet live updates**, Stage 1/2/3 locks, `0` negative-mark penalty, and live leaderboard polling. | Dedicated Google Sheet sub-sheet tab pre-populated with roster rows (`Live Status = Not Appeared`, including `Clan Name`) + `Exam_Logbook` row (`Session Mode = live_quiz`). |

### Branching, Hydration & Sync Rules
* **Automatic Session Branching:** When taking an existing Master Paper and modifying its **Schedule (Date / Time Window / Slot Name)** or **Eligible Student Roster**, the platform branches that configuration as a **new Examination Session** so the parent Master Paper remains reusable across multiple cohorts or slots.
* **Unsynced Local Edit Protection (`hydrateExamFromDriveConfig`):** When local edits are pending (`subSheetSyncStatus === 'pending'`, no prior `logbookSyncedAt`, or `updatedAt > logbookSyncedAt + 5s`), remote Drive configs (`forceRefreshQuestions: false`) never overwrite local questions or `[CORRECT]` overrides unless local answers are broken.
* **Zero Metric Distortion:** Pre-populated `Not Appeared` rows are excluded from `Attended`, `Average Mark`, `Highest Mark`, and `Rank` calculations until a student actually joins or submits.
* **Roster Shrinkage Pruning (`pruneRemoved: true`):** Removing students from a session roster deletes only unattempted (`Not Appeared`) rows for those removed students while always preserving attended/submitted candidate rows and updating `Eligible Students` / `Not Appeared` counts accurately.

---

## 3. Deletion & Audit Trail Rules (`Deletion_Log`)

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

## 4. Universal HTML Rules (Examination HTML & Live Quiz HTML)

Both **Examination HTML** and **Live Quiz HTML** enforce these core rules:

### Rule 4.1 — Offline-First Operation & Entry Validation
* Both HTML engines operate **100% offline** after the HTML file is opened and unlocked.
* **When Internet Is Absent (or Unreachable) at Entry:**
  * The HTML validates the student **solely offline** against the embedded `allowedStudents` roster using **(Register Number / Student ID + Email ID)** (case-insensitive normalization; strips internal prefixes cleanly). `Phone Number` is optional.
  * If `allowedStudents` is populated and `(Student ID, Email ID)` matches an entry, entry succeeds immediately without waiting for network connectivity.
  * If `allowedStudents` is populated and `(Student ID, Email ID)` does **not** match, entry is blocked immediately.
  * If `allowedStudents` is empty (**Open Registration**), any valid `(Name, Student ID, Email ID)` entry is permitted.

### Rule 4.2 — HTML Roster Student Name Precedence (Canonical Name Rule)
* Regardless of what Student Name a candidate types into the registration input box at test start, if `allowedStudents` contains a match for their `(Register Number / Student ID, Email ID)`:
  * The **Student Name embedded in the HTML roster (`rosterEntry.name`) ALWAYS overrides the typed name**.
  * That canonical HTML roster name (and canonical `studentId` / `email`) is stored in the active session, displayed in the workspace header, included in PDF/JSON receipts, and sent to the Google Sheet database (`Student Name` column).
  * Only when `allowedStudents` is empty (**Open Registration**) is the student's typed name used directly.

### Rule 4.3 — End-of-Session Internet Requirement & Page-Close Lock
* Internet is **not required during test-taking**; the **only mandatory time for internet connectivity is at final submission** to sync final marks and answers to the Google Sheet database.
* When the student submits (or timer expires / malpractice triggers) while offline or when the database cannot confirm receipt:
  * The submission enters an active **"Waiting for Internet & Database Sync"** state (`syncState !== "synced"` / `hasUnsyncedData() === true`).
  * **The HTML prevents closing or navigating away:**
    * Browser `beforeunload` interception warns/blocks closing while status is `in_progress` OR final submission `syncState !== "synced"`.
    * All exit / new-student / finish buttons remain **disabled and locked** until confirmed saved (`SUB_<submissionId> = SAVED`).
  * The page automatically probes connectivity and retries uploading **every 2 seconds** until internet returns and database persistence is confirmed, at which point `syncState` becomes `"synced"` and exit/continuation controls unlock.

### Rule 4.4 — Crash, Power-Loss & Browser Restart Continuation Within Valid Live Time Window
* Every student action (selecting/changing an answer, typing text with `350ms` debounce + immediate flush on blur/navigation/clear/submit, flagging a question, navigating Next/Previous, ticking 1 second on the countdown timer, or resolving a marked DB row) immediately updates progress:
  * **Synchronous `localStorage` backup every 1 second** (`lastUpdatedAt`, `currentIndex`, `remainingSeconds`, `selectedAnswers`, `flagged`, `questionOrder`, `optionOrders`, `questionTimes`, `dbLocation`, `student`).
  * **Asynchronous `IndexedDB` persistence** every 1–2 seconds and immediately on answer change, `pagehide`, `unload`, and `visibilitychange` (`document.hidden`).
* If the student's laptop, mobile phone, or desktop shuts down, loses battery, crashes, or closes mid-test and the student reopens the HTML:
  1. The engine compares `IndexedDB` and `localStorage` checkpoints and automatically selects the **fresher snapshot** (highest `lastUpdatedAt`, breaking ties by lowest `remainingSeconds`).
  2. **Mandatory Live Schedule Check:** Before resuming, the engine verifies that the current browser date & clock fall inside the live schedule window (`windowDate`, `windowStart`–`windowEnd`) whenever `timeLockEnabled` is active.
     * **If the schedule date and time window is valid:** The student resumes at the **exact question (`currentIndex`) and remaining timer (`remainingSeconds`)** where they left off, with all saved answers and question timings intact.
     * **If the schedule date or time window has expired / is outside the valid window:** The HTML shows the **Time-Locked Screen** and **refuses continuation**.

---

## 5. 3-Stage Encryption & Access Security Rules

Offline HTML files are encrypted by `frontend/src/features/exam-builder/services/offlineExamBuilder.ts` using the staged envelopes in `exam-runner/src/security/examPackageSecurity.ts` before download:

1. **Stage 1 — Schedule Window Cryptographic Lock (Optional):**
   * Authenticated **SHA-256 CTR + 16-byte MAC + XOR whitening** (`TIQ_DATA_V3|`).
   * Unlocks automatically only when the device's real-world date & time match `windowDate` + `windowStart`–`windowEnd` (can be disabled via **Open Anytime** / `timeLockEnabled = false`).
2. **Stage 2 — Server-Verified GPS Geofence (Optional):**
   * Inner **AES-256-GCM** envelope bound to campus GPS coordinates (`100m`, `200m`, or `300m` radius presets).
   * **Zero Coordinates in HTML:** Latitude, longitude, and radius are stored only in `Exam_Logbook` / Drive Config and are **never embedded inside the HTML file**.
   * Configurable independently on Master Papers, Add Slot sessions, and Convert to Live Quiz sessions via `GeoSecurityCard`.
   * Requires online call to `verifyExamLocation` at unlock, which checks Haversine distance + GPS accuracy padding server-side and returns a nonce-masked key (`maskedKey`). Once unlocked, the test proceeds offline as normal.
3. **Stage 3 — Faculty Passcode Lock (Optional):**
   * Inner **AES-256-GCM** envelope derived via **PBKDF2-SHA256 (`15,000` iterations)** from an in-person passcode (minimum 4 characters; never stored in plaintext in the HTML).
   * Configurable independently on Master Papers, Add Slot sessions, and Convert to Live Quiz sessions via `PasscodeSecurityCard`.

---

## 6. Examination HTML (`*-exam.html`) Specific Rules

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

## 7. Live Quiz HTML (`*-live-quiz.html`) Specific Rules

Built by `frontend/src/features/exam-builder/services/liveQuizHtmlEngine.ts` (routed and encrypted by `offlineExamBuilder.ts` + `examPackageSecurity.ts`):

* **Continuous Live Entry & Zero Duplicate Blocking (While Not Locked Out):**
  * Entering and attempting questions writes each change locally and streams updates to Google Sheets.
  * **Reopen / Continue Rule:** After clean submission or interruption (without malpractice or timer expiration), if the student reopens the Live Quiz HTML while the schedule window is open, **no duplicate-student rejection is shown**—the student continues/updates the same quiz session (`allowUpsertOnResubmit: true`, `upsertByStudent: true`), resuming prior answers (`selectedAnswers`) and question order (`servedIds`).
  * **Malpractice & Timer-Expiry Lockout (`isSessionLockedOut`):** If a session terminated due to **malpractice (`malpractice === true`)** or **timer expiration (`remainingSeconds <= 0`)**, re-entry and restart are **strictly blocked** (timer is never reset back to full duration, and **Continue / New Student** controls lock appropriately).
  * Server-side `consolidateStudentRowsToSingleRow` guarantees each `(Student ID, Student Mail)` occupies **exactly one row** in the Google Sheet tab.
* **Marked Database Row & 1-Second Live Sync (`liveQuizSync`):**
  * Upon joining or probing `checkStudent` / `getResults`, the HTML locks onto and persists `dbLocation = { spreadsheetId, tabName, rowNumber }`.
  * Every `liveQuizSync` POST includes `targetRowNumber` and `markedRowNumber`.
  * **1-Second Loop:** While online and `in_progress`, `startLiveQuizHeartbeatLoop()` dispatches a live update **every 1 second** (`>= 950ms` interval) plus immediate sync on every answer selection, text flush, question switch, flag, or timer update.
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

## 8. Proctoring & Malpractice Rules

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
4. **Live Quiz Proctoring Note:** Triggering malpractice locks the local session (`malpractice: true` via `isSessionLockedOut`) and immediately writes `malpractice: true` + `proctoringStatus` into the student's Google Sheet row and leaderboard badge.

---

## 9. Question Import, Locking, Randomization & 5-Type Evaluation Rules

### Question Types & Grading Parity (Exam HTML, Live Quiz HTML, `EvaluationEngine`, Apps Script)
1. **`single_choice`** — One `[CORRECT]` option; earns `+marks` when exact, `-negativeMarks` in Exam mode when wrong (`0` penalty in Live Quiz mode), `0` if unanswered.
2. **`multiple_choice`** — Multiple `[CORRECT]` options; auto-graded via **sorted unique `;`-delimited exact set equality** (`chosen.join(';') === expected.join(';')`). Partial/wrong sets incur `-negativeMarks` in Exam mode (`0` in Live Quiz mode).
3. **`true_false`** — Two options (`True` / `False`); same objective grading and negative-mark rules as `single_choice`.
4. **`short_answer`** — Free-text input (never fabricated into True/False options). Raw student text is stored in Google Sheets `Qxx` cells. Auto-grades `+marks` if case-insensitive trimmed text matches `correctTextAnswer`; otherwise stays **`Pending`** for manual review with **zero negative penalty**.
5. **`descriptive`** — Multi-line textarea (never fabricated into True/False options). Raw student text is stored in Google Sheets `Qxx` cells and always stays **`Pending`** for manual faculty scoring against `gradingRubric` in **Results → Review & Grade**.
* **Total Score Floor:** Final session total marks clamp to `>= 0` (`Math.max(0, Number(total.toFixed(2)))`).

### Document Import Format Rules (`.pdf` / `.docx` / `.doc` / `.txt`)
* Question headers: `Q01 [Topic · type] (N marks): Prompt...` (with optional `(-M negative)`).
* Options: `A. ...`, `B. ...` with **`[CORRECT]`** appended to correct answer line(s).
* Optional lines: `Explanation: ...`, `Rubric: ...`, `Answer: ...` (for `short_answer`), and embedded diagrams (`documentQuestionParser.ts` extracts inline images).
* A downloadable **Rules + Sample Format PDF** is built directly into `ExamDocumentImportPanel.tsx`.

### Locking & Randomization Rules
* **Lock Question (`locked: true`):** Prevents accidental edits to prompt, options, correct answers, marks, and order in the Studio and persists to Drive Config / Google Doc.
* **Random Question Limit (`randomQuestionLimit`):** When set below bank size (e.g., `10` out of `20` questions), each student receives a shuffled subset of `N` questions; effective `maxMarks` scales to served questions, and unserved bank questions are recorded in Google Sheets, CSV, and Excel exports as **`Not Served`** (with `N/A` marks; never penalized as Wrong or Unanswered).

---

## 10. Dashboard, Attendance, Export & Analytics Rules

* **Attended vs. Not Appeared Separation:** Only candidates whose row has left `Not Appeared` (`In Progress` with activity or `Submitted`) count toward `Attended`, `Average Mark`, `Highest Mark`, pass rate, and leaderboard `Rank`.
* **Live Rank Tie-Breaking:** Candidates are ranked by **Highest `Total Mark` first**, then **Lowest `Time Taken` (faster completion wins ties)**.
* **CSV & Excel Workbook Parity:** Both `EvaluationEngine.buildCsvContent` and `resultsWorkbookExporter.ts` resolve positional (`Q01`–`Qnn`) and ID-keyed responses identically via `getSubmissionAnswerForQuestion` and mark unserved subset rows as `Not Served` / `N/A`.
* **Behavioral Stress Analytics:** Analyzes inter-question time variance (`Δt`), panic rushes (very fast wrong answers), overtime stalls, and post-error recovery rate to classify Stress Level & Stress Management tiers without mocking any metrics.
* **Authenticated 30-Minute Session Persistence:** Faculty/Admin sessions persist across reloads and **New Tab** student profile jumps for 30 minutes via `localStorage`, `Cache Storage`, `BroadcastChannel`, and `#tiq_auth=` URL state.
