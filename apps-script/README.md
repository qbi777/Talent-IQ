# Talent-IQ — Backend & Google Workspace Database README (`apps-script/`)

This directory (`/apps-script`) houses the unified **Google Apps Script Web App (`SCRIPT_VERSION = 'dynamic-19'`)** that serves as Talent-IQ's serverless backend, connecting institutional **Google Sheets** databases and **Google Drive** storage via a single `/exec` deployment.

> For platform & HTML rules (offline entry, crash recovery, live quiz 1s sync, paper vs. session deletion), see **[`../RULES.md`](../RULES.md)**. For the React SPA, see **[`../frontend/README.md`](../frontend/README.md)**.

## 📁 Project Files

The backend is split across five `.gs` files that share one Apps Script global namespace (no imports/exports). **All five files must be present in the same Apps Script project — do not paste `Code.gs` alone.**

| File | Contents |
| :--- | :--- |
| `Code.gs` | Banner comment plus the `doGet` / `doPost` entry points (kept intact as the deployment entry point). |
| `Config.gs` | Top-level configuration: spreadsheet/folder IDs, department defaults, `SCRIPT_VERSION`, and the `Exam_Logbook` (29) / `Deletion_Log` (16) header arrays. |
| `Model.gs` | Spreadsheet, Drive, and result-tab storage operations (logbook/deletion sheets, department resolution, canonical headers, tab provisioning, roster sync, ranks, stray-tab migration). |
| `Processor.gs` | Business processing: exam artifact creation, logbook metric recomputation, server grading, and result parsing. |
| `Utility.gs` | Small shared helpers (tab sanitizing, date/timestamp formatting, geo/hash helpers, student-ID normalization, JSON/JSONP responses). |

---

## 🗄️ Connected Google Workspace Stores

| Store | Purpose | Script Constant / Resource |
| :--- | :--- | :--- |
| **Faculty Directory Data Base** | Read-only CSV lookup validating `Faculty ID`, `Email ID`, `Passcode`, `Faculty Name`, and `Department` on login. | Institutional Sheet ID (`1sW69Yfi...`) fetched directly by frontend |
| **Master Logbook Spreadsheet** | Hosts `Exam_Logbook` (29 columns tracking every Paper, Session Slot, Live Quiz & security metadata) and `Deletion_Log` (16 columns auditing every deletion). | `EXAM_LOGBOOK_SPREADSHEET_ID` (`11myebPk...`) |
| **Department Result Spreadsheets** | Hosts one dedicated sub-sheet tab per Examination Session or Live Quiz (named `{Title/Slot}_YYYY-MM-DD_HHMM-HHMM_FacID`). | `DEFAULT_DEPARTMENT_SPREADSHEET_ID` (`1g3cCkhE...`) or department-configured sheet IDs |
| **Central Drive Folder (`MCQstore`)** | Creates `{TestCode} - {ExamName}` folders storing formatted **QuestionPaper** Google Docs (with inline diagrams) and **`ExamConfig_{TestCode}.json`**. | `MCQ_STORE_FOLDER_ID` (`1BRCYQYx...`) |

---

## 📊 Database Schemas

### 1. `Exam_Logbook` (29 Columns)
`Test Code` · `Exam Name` · `Faculty ID` · `Faculty Name` · `Created Date` · `Exam Date` · `Start Time / End Time` · `Total Marks` · `Eligible Students` · `Attended` · `Not Appeared` · `Average Mark` · `Highest Mark` · `Google Doc Name` · `Google Doc ID` · `Config File ID` · `Result Tab Name` · `Distribution Type` · `Time Lock` · `Location Lock` · `Latitude` · `Longitude` · `Radius (m)` · `Passcode Lock` · `Faculty Passcode` · `Paper Role` · `Parent Test Code` · `Slot Name` · `Session Mode`

### 2. `Deletion_Log` (16 Columns)
`Deleted At` · `Entity Type` (`Paper` / `Slot` / `Session` / `LiveQuiz`) · `Test Code` · `Title / Exam Name` · `Slot Name` · `Parent Test Code` · `Deleted By Name` · `Deleted By ID` · `Deleted By Email` · `Deleted By Role` · `Department` · `Result Tab Name` · `Eligible Students` · `Attended Submissions` · `Drive Cleaned` · `Details / Cascade Note`

### 3. Department Result Tab (Canonical Columns)
```text
Student Name | Student Mail | Student ID | Clan Name | Live Status | Q01 | Q01_Type | Q01_Time | ... | Total Mark | Time Taken | Start Time | End Time | Device Name | Browser Name | Proctoring Status | Rank | Sync Seq | Last Synced
```

* **`Live Status` Lifecycle:**
  * `Not Appeared` — Pre-populated when a Session or Live Quiz roster is synced (`createExamRecord` / `syncRoster`); excluded from attended/avg/rank metrics.
  * `In Progress` — Live Quiz heartbeat active; marks/answers update in-place every 1 second.
  * `Submitted` — Completed final submission.
* **Random Question Limit (`Not Served`):** Unserved pool questions are written as `Not Served` so subset scoring and analytics remain exact.

---

## 🔌 API Endpoints (`doGet` & `doPost`)

### `doGet` (`?action=...`, supports JSON & JSONP `callback`)

| Action | Description |
| :--- | :--- |
| `getLogbook` | Ensures `Exam_Logbook` & `Deletion_Log` headers, reconciles any stray tabs created outside target department sheets, and returns all 29-column entries. |
| `getDeletionLogs` | Returns newest-first 16-column audit trail rows from `Deletion_Log`. |
| `verifyExamLocation` | Computes Haversine distance between student `(lat, lon, acc)` and `Exam_Logbook` / Drive Config coordinates. Returns `{ allowed, distanceMeters, maskedKey }` for Stage 2 AES-GCM unlock without ever exposing coordinates inside HTML files. |
| `getExamConfig` | Loads `ExamConfig_{TestCode}.json` + authoritative `[CORRECT]` markers and metadata from the `MCQstore` Drive Doc. |
| `getResults` | Reads all student rows (including `rowNumber`, `Clan Name`, `Live Status`, `Qxx`, `Qxx_Type`, `Qxx_Time`, `Proctoring Status`, `Rank`, `Sync Seq`, `Last Synced`), refreshes ranks/logbook metrics (throttled via `CacheService`), and supports `1s` Live Quiz Dashboard polling. |
| `checkStudent` | Looks up canonical `(Student ID, Student Mail)` in the target sub-sheet and returns `{ exists, isLiveInProgress, isNotAppeared, rowNumber, spreadsheetId, tabName, subSheetName }`. Allows pre-populated `Not Appeared` rows, `In Progress` resumes, and Live Quiz row-number resolution. |
| `createSheet` / `renameSheet` | Provisions or updates canonical headers on a Department Result sub-sheet tab. |
| `status` | Checks `PropertiesService` (`SUB_<submissionId>`) to confirm whether final POST submission committed (`SAVED`, `DUP`, or `PENDING`). |

### `doPost` (JSON body or URL-encoded form payload)

| Action | Description |
| :--- | :--- |
| `createExamRecord` | Upserts `Exam_Logbook`, creates/updates `MCQstore/{TestCode} - {ExamName}` Drive Doc (with embedded images) + `ExamConfig_{TestCode}.json`, and (when role is Session/Slot or `live_quiz`) creates the result tab and pre-populates `'Not Appeared'` rows for all `allowedStudents`. |
| `syncRoster` | Pre-populates or updates `Student Name`, `Student Mail`, `Student ID`, `Clan Name`, and `'Not Appeared'` status in the session tab without overwriting already-attended candidates. |
| `deleteExamRecord` | Deletes matching `Exam_Logbook` entry, logs a 16-column record in `Deletion_Log`, removes Drive subfolder/files (unless preserved), and **deletes the Google Sheet sub-sheet tab ONLY when `deleteSubSheet: true`** (Session/Live Quiz deletion vs. Master Paper retirement). |
| `liveQuizSync` | High-frequency (1s) in-place upsert for Live Quiz HTMLs (see Performance & Concurrency below). |
| `saveResult` / `submitExam` | Final submission writer. Updates pre-populated `'Not Appeared'` or live `'In Progress'` rows in-place, enforces duplicate blocking for completed Standard Exams (`!isLiveQuizPayload`), optionally grades against Drive Config (`needsServerGrading`), marks `SUB_<submissionId> = SAVED`, recalculates Ranks, and updates `Exam_Logbook`. |

---

## ⚡ Performance, Concurrency & Marked-Row Internals

1. **Script Lock (`LockService.getScriptLock()`):** Serializes concurrent sheet writes (`waitLock(25000)`) so simultaneous Live Quiz heartbeats never race or insert duplicate student rows.
2. **O(1) Marked-Row Direct Fast Path (`liveQuizSync`):**
   * When `liveQuizSync` receives `targetRowNumber` / `markedRowNumber >= 2` for a known tab, `doPost` reads **only the header row and that single target row** instead of scanning or migrating the sheet.
   * Verifies that `(Student ID, Student Mail)`, `Qxx` columns, `Sync Seq`, and `Last Synced` headers match before writing in-place. Falls back automatically to `ensureExamTab` + `consolidateStudentRowsToSingleRow` if a row shifted.
3. **Monotonic Sequence Deduplication (`Sync Seq`):** Out-of-order delayed network packets with `incomingSeq < existingSeq` return `{ synced: false, skippedStale: true }` without overwriting newer answers or marks.
4. **Rank & Logbook Throttling (`CacheService`):**
   * `updateSheetRanks(sheet)` executes immediately on `isFinalSubmit`, brand-new rows, or whenever a student's `Total Mark` changes (`prevMarkVal !== computedTotalMark`), and is otherwise throttled to once every **3 seconds** (`TIQ_RANK_<tab>`) during steady 1s ticks.
   * `recomputeLogbookMetricsThrottled` likewise caches aggregate `Exam_Logbook` recalculation during rapid live polling.
5. **Single-Row Consolidation (`consolidateStudentRowsToSingleRow`):** Scans by canonical `(Student ID, Student Mail)` and merges any legacy duplicate rows into one canonical row while stripping live-step suffixes (`__S123`).

---

## 🚀 Deployment Steps

1. Open [Google Apps Script](https://script.google.com/) using the Google account that owns **Exam_Logbook**, **DemoDepartmentName01**, and **MCQstore**.
2. Create or open the project and add all five project files — `Code.gs`, `Config.gs`, `Model.gs`, `Processor.gs`, and `Utility.gs` — pasting each file's full contents into the correspondingly named script file. Do not paste `Code.gs` alone: the entry points in `Code.gs` depend on the declarations in the other four files.
3. Update `EXAM_LOGBOOK_SPREADSHEET_ID`, `DEFAULT_DEPARTMENT_SPREADSHEET_ID`, and `MCQ_STORE_FOLDER_ID` in `Config.gs` if deploying to a new institutional Google Workspace.
4. In the Apps Script editor, run `getLogbookSheet` once manually to grant **Google Sheets**, **Google Docs**, and **Google Drive** authorization scopes.
5. Deploy via **Deploy → Manage deployments → New deployment** (or update existing version):
   * **Type:** Web app
   * **Execute as:** Me
   * **Who has access:** Anyone
6. Copy the `/exec` Web App URL into `frontend/src/services/integrations/googleSheetsService.ts` (`DEFAULT_DEPARTMENT_SHEET.scriptUrl`) or configure it inside **Faculty Console → Settings**.

---

## 🔍 Troubleshooting

* **Changes Not Taking Effect:** Apps Script Web App deployments are versioned—remember to choose **Deploy → Manage deployments → Edit → Version: New version → Deploy** after updating any of the five `.gs` files (`Code.gs`, `Config.gs`, `Model.gs`, `Processor.gs`, `Utility.gs`) in the project.
* **CORS / Opaque `no-cors` Responses:** Browser `POST` requests to Google Apps Script `/exec` redirect cleanly when sent as `text/plain` JSON (`no-cors`); status confirmation is always verified reliably via `GET ?action=status&submissionId=...`.
* **Clock Drift / Missing Headers:** `ensureExamTab` automatically appends missing `Clan Name`, `Live Status`, `Qxx`, `Qxx_Type`, `Qxx_Time`, `Sync Seq`, and `Last Synced` columns without deleting existing candidate data.
