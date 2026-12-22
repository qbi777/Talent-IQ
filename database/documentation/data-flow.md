# Data flow

Talent-IQ has no database server. Google Sheets + Drive are the system of record;
the browser is the working store; generated standalone HTML files are the student runtime.

```
Faculty Directory Sheet (CSV) ── login ──► Faculty SPA ── prep sync ──► Apps Script ──► Sheets/Drive
                                              │  generates *-exam.html / *-live-quiz.html (encrypted)
                                              ▼
                                    Student browser runner ── GET/POST actions ──► Apps Script
                                              ▲                                        │
                                              └───────── read-back: getResults / getLogbook / getDeletionLogs
```

## 1. Faculty preparation & synchronization (SPA → backend)

Service: `frontend/src/services/integrations/googleSheetsService.ts` (consumed by
`AdminDashboard`, `ExamEditor`, `ShareExamModal` via `adminApi` in `frontend/src/services/api.ts`).

| Frontend function | Lines | Backend action | Effect |
| :--- | :--- | :--- | :--- |
| `ensureDepartmentSubSheet` | 470–695 | GET `createSheet` / `renameSheet` | Provisions/renames the department result tab with canonical headers |
| `syncExamToDriveAndLogbook` | 696–974 | POST `createExamRecord` | Upserts `Exam_Logbook` (29 cols), creates/updates MCQstore Doc + `ExamConfig_<TestCode>.json`, pre-populates `Not Appeared` roster rows for sessions/live quizzes |
| `syncRosterToGoogleSheet` | 975–1064 | POST `syncRoster` | Pre-populates/updates roster rows without overwriting attended students |
| `fetchSheetSubmissionsForExam` | 1562–1819 | GET `getResults` | Reads result rows for dashboards/reconciliation |
| `fetchExamConfigFromDrive` | 1820–1880 | GET `getExamConfig` | Loads Drive config + Doc metadata (hydration) |
| `fetchDeletionLogState` | 1224–1361 | GET `getDeletionLogs` | Audit trail |
| `deleteExamFromLogbookAndSheet` | 1119–1223 | POST `deleteExamRecord` | Deletes logbook row, appends `Deletion_Log` row, trashes Drive artifacts unless preserved, deletes the result tab **only** when `deleteSubSheet: true` |

## 2. Apps Script backend

Five files sharing one global namespace in a single `/exec` Web App project
(`SCRIPT_VERSION = 'dynamic-19'`, `apps-script/Config.gs`):

| File | Role |
| :--- | :--- |
| `apps-script/Code.gs` | Entry points only: `doGet` (GET router) and `doPost` (POST router) |
| `apps-script/Config.gs` | IDs, defaults, 29/16 header arrays |
| `apps-script/Model.gs` | Spreadsheet/Drive storage, tab provisioning, roster sync, ranks, stray-tab migration |
| `apps-script/Processor.gs` | Drive artifact creation, logbook metric recomputation, server grading, result parsing |
| `apps-script/Utility.gs` | Pure helpers + JSON/JSONP response writer |

Key identifiers: `EXAM_LOGBOOK_SPREADSHEET_ID`, `DEFAULT_DEPARTMENT_SPREADSHEET_ID`,
`DEFAULT_DEPARTMENT_NAME`, `MCQ_STORE_FOLDER_ID` (all in `Config.gs`, duplicated verbatim in
`googleSheetsService.ts`). Runtime state: `PropertiesService` key `SUB_<submissionId>`
(`DUP`/`SAVED`), `CacheService` keys `TIQ_LBM_<tab>` / `TIQ_RANK_<tab>`,
`LockService` 25 s for POST and 15 s for `createSheet`/`renameSheet`.
Deploy/update instructions: `apps-script/README.md`.

### API actions

GET: `getLogbook`, `getDeletionLogs`, `verifyExamLocation`, `getExamConfig`, `getResults`,
`createSheet`, `renameSheet`, `checkStudent`, `status`, plus a default service-info response.
POST: `syncRoster`, `createExamRecord`, `deleteExamRecord`, and the shared generic writer used by
`liveQuizSync` (non-final upsert), `saveResult`, and `submitExam` (final write). POST bodies arrive as
`payload=<JSON>` (form-encoded) or raw JSON postData; GET supports JSONP via `callback`.

## 3. Google Workspace structures

- **Master Logbook spreadsheet** — `Exam_Logbook` (29) + `Deletion_Log` (16): see `database/schemas/`.
- **Department spreadsheets** — one canonical result tab per session/live quiz: see `database/schemas/department-result-tab.md`.
- **MCQstore Drive folder** (`MCQ_STORE_FOLDER_ID`) — child folder `{TestCode} - {ExamName}` containing the
  QuestionPaper Google Doc (with inline diagrams) and `ExamConfig_<TestCode>.json`.
- **Faculty Directory sheet** — read-only CSV for login: see `database/schemas/faculty-directory.md`.

## 4. Offline exam HTML generation & execution

Generation: `buildEncryptedOfflineExamHtml` in
`frontend/src/features/exam-builder/services/offlineExamBuilder.ts` builds the payload
(`buildOfflineExamBundlePayload`), encrypts it with the staged envelopes in
`exam-runner/src/security/examPackageSecurity.ts` (Stage 1 time-slot → optional Stage 2 logbook geo →
optional Stage 3 passcode; see also `RULES.md` §4), and assembles
`exam-runner/templates/offlineExamTemplate.ts` segments around the encrypted master string and the
scrubbed string pool. The result is a single self-contained `*-exam.html`.

Execution (student browser): decrypt Stage 1 → optional server-verified geo gate
(GET `verifyExamLocation`, nonce-masked key; fallback GET `getExamConfig`) → optional passcode →
roster entry (offline `(Student ID, Email)` check or GET `checkStudent` when online) → exam screens
with IndexedDB/localStorage checkpoints → final POST `submitExam` → GET `status` confirmation
(`SUB_<id> = SAVED` / `DUP`) with 2 s retry loop and `beforeunload` lock until confirmed.

## 5. Live quiz execution & synchronization

Generation delegates to `buildLiveQuizHtml` in
`frontend/src/features/live-quizzes/services/liveQuizHtmlEngine.ts` (own readable runner script).
Execution: same staged decryption, then a **1-second heartbeat** POSTs `liveQuizSync` to the student's
marked sheet row (`targetRowNumber`/`markedRowNumber`, `Sync Seq` monotonic dedupe, backend O(1)
fast path in `doPost`), resuming/upserting the same row on reopen (`allowUpsertOnResubmit`).
Final submit goes through the same generic writer with `isFinalSubmit`; confirmation via GET `status`.
Faculty dashboards poll GET `getResults` (1 s/2 s/5 s/paused).

## 6. Request/response responsibilities

- **Faculty preparation** calls are authoritative writes (logbook, Drive artifacts, roster tabs).
- **Runner calls** are student-scoped writes to one result-tab row; geo verification returns only a
  nonce-masked key, never coordinates.
- **Read-back calls** (`getLogbook`, `getResults`, `getDeletionLogs`) reconcile the SPA's local
  `localStorage` working copy (`staticStore`) with Sheet truth.
- Dormant path (preserved, no UI callers): SPA link-exam lifecycle in `staticStore`
  (`startStudentAttempt`/`autosaveSubmission`/`submitStudentAttempt`) and
  `submitLinkExamAttemptToSheet` (POST `saveResult`); `StudentPortal` currently shows a
  "links disabled" notice directing students to the offline HTML file.
