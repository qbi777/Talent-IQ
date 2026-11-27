# Talent-IQ — Static Examination & Assessment Platform

**Talent-IQ** is a **100% static**, serverless examination authoring, candidate delivery, and cross-test analytics web application built with React, TypeScript, Vite, and Tailwind CSS — running with **zero backend server**, **zero Firebase**, and **zero Google Cloud billing**.

Faculty authenticate directly against the live Faculty Directory Google DataBase, design Question-Type–tagged examinations with embedded Base64 figures, store formatted **Drive Docs** (`QuestionPaper`) and structured configs (`ExamConfig_{TestCode}.json`) inside the central **`MCQstore`** Google Drive folder via a single unified Google Apps Script Web App (`apps-script/Code.gs`), track every test in **`Exam_Logbook`**, record student responses and `Qxx_Type` / `Qxx_Time` / `Proctoring Status` / `Rank` inside department result tabs in **`DemoDepartmentName01`**, and distribute assessments as **encrypted single-file offline HTML (`index.html`)** bundles.

---

## 1. Google Workspace Resources & Unified Apps Script

One single Google Apps Script deployment (`apps-script/Code.gs`, version `dynamic-12`) bridges the web platform and offline student `.html` files to **both main Google Sheets** (`Exam_Logbook` and `DemoDepartmentName01` / department sheets) and the **`MCQstore`** Google Drive folder:

| Resource | ID / Endpoint | Role in the System |
|---|---|---|
| **Faculty Directory DataBase** | `1sW69YfiTmE1v8ow88XO-jkR2mps0Danz2TNtkGTq7XI` | Read-only via Google Sheets CSV (`gviz/tq?tqx=out:csv`). Validates `Faculty ID`, `Email ID`, `Passcode`, and resolves `Faculty Name` & `Department` on login. Feeds the Faculty Console directory. |
| **Master Examination Logbook (`Exam_Logbook`)** | `11myebPkSwxz-uYo-hRx60FcuhuhnVx1OVLGKIQkozGg` | Master 18-column index of all created examinations, schedules, roster counts, live `Attended` / `Not Appeared` / `Average Mark` / `Highest Mark`, `Drive Doc ID`, `Config File ID`, and `Result Tab Name`. Source of truth for Overview & Historical Papers. |
| **Department Result DataBase (`DemoDepartmentName01`)** | `1g3cCkhEKuBypVkAkKVTxVw6GqJ21VHQwq9uGUVVLMUg` | Department spreadsheet containing one dedicated sub-sheet tab per exam (`ExaminationName_YYYY-MM-DD_startHH-endHH_FacultyID`). Stores every candidate's answers (`Qxx`), `Qxx_Type`, `Qxx_Time`, `Total Mark`, `Device Name`, `Browser Name`, `Proctoring Status`, and `Rank`. |
| **Central Drive Folder (`MCQstore`)** | `1BRCYQYxs8sKu8SN0QbeiaYy6nGS4YlY_` | Holds `{TestCode} - {ExamName}` subfolders containing formatted **Drive Docs** (`{TestCode} - {ExamName} - QuestionPaper`, including embedded Base64 question diagrams) and `ExamConfig_{TestCode}.json`. |
| **Unified Apps Script Web App (`apps-script/Code.gs`)** | `https://script.google.com/macros/s/AKfycbydPwBzYFpcoayZ369hpjnl05-LwCoQQSSedrU5colQiUfx6pYTJIeffafhEED9zFbtKQ/exec` | Deployed once under the owner Google account (`Execute as: Me`, `Who has access: Anyone`). Routes metadata writes/reads to `Exam_Logbook`, student results/tab creation/deletion to `DemoDepartmentName01` (or matching Drive department sheet), and Drive Doc/config generation to `MCQstore`. |

---

## 2. How Every Component Connects End-to-End

```text
┌──────────────────────────────┐       CSV (gviz/tq)       ┌────────────────────────────────────┐
│  Faculty Directory Sheet     │ ────────────────────────▶ │  Talent-IQ Web App (React / Vite)  │
│  (1sW69Yfi...GTq7XI)         │                           │  - Faculty Login & Super Admin     │
└──────────────────────────────┘                           │  - Create Exam & Question Designer │
                                                           │  - Download Encrypted Offline HTML │
┌──────────────────────────────┐                           │  - Gmail Compose Roster Share      │
│  MCQstore Drive Folder       │ ◀──── DriveApp / Doc ──── │  - 7-Tab Faculty & Analytics Suite │
│  (1BRCYQYx...YlY_)           │                           └───────────┬────────────┬───────────┘
│  ├─ {TestCode} - {ExamName}/ │                                       │            │
│  │  ├─ QuestionPaper (Doc)   │                                    doGet /      Downloads
│  │  └─ ExamConfig.json       │                                    doPost      -index.html
└──────────────────────────────┘                                       │            │
               ▲                                                       ▼            ▼
               │                                           ┌────────────────────────────────────┐
               └────────────────────────────────────────── │  Unified Apps Script (Code.gs)     │
                                                           │  Single /exec Web App Deployment   │
┌──────────────────────────────┐                           └───────────┬────────────┬───────────┘
│  Master Logbook Sheet        │                                       │            │
│  Exam_Logbook                │ ◀─── upserts / metrics / getLogbook ──┘            │
│  (11myebPk...zGg)            │                                                    │
└──────────────────────────────┘                                                    ▼
                                                           ┌────────────────────────────────────┐
┌──────────────────────────────┐                           │  Department Result Sheet           │
│  Student Offline HTML        │ ─── checkStudent / ──────▶│  DemoDepartmentName01              │
│  ({SubSheet}-index.html)     │     saveResult (POST)     │  (1g3cCkhE...LMUg)                 │
│  - Schedule & Window Lock    │                           │  └─ Sub-sheet per exam:            │
│  - Base64 Images & Questions │                           │     Exam_Date_Slot_FacultyID       │
│  - Fullscreen Proctoring     │                           └────────────────────────────────────┘
│  - Post-Submit Tab Seal      │
└──────────────────────────────┘
```

### Connected Lifecycle Step-by-Step

1. **Faculty Authentication (`authSession.ts` + `AdminLoginView.tsx`)**:
   - Faculty enters `Email ID`, `Passcode`, and `Faculty ID`.
   - The app fetches the Faculty Directory Sheet CSV (`1sW69YfiTmE1v8ow88XO-jkR2mps0Danz2TNtkGTq7XI`) and verifies an exact match across `Faculty ID`, `Email ID`, and `Passcode`, automatically loading `Faculty Name` and `Department` (e.g., `DemoDepartmentName01`) into an in-memory session (`memoryUser`).
   - Super Admin (`ID: 777`) verifies locally via salted **PBKDF2-SHA256** (`100,000` iterations) with zero plaintext credentials stored in code.

2. **Exam Creation & Drive/Sheet Provisioning (`AdminDashboard.tsx`, `ExamEditor.tsx`, `googleSheetsService.ts`)**:
   - Creating or saving an examination automatically computes:
     - Unique **Test Code** (`TIQ-YYYY-NNNXX`)
     - Scheduled **Exam Date** (`YYYY-MM-DD`) and **Window** (`HH:MM`–`HH:MM`)
     - Department Sub-Sheet name: `{ExamName}_{YYYY-MM-DD}_{startHHMM-endHHMM}_{FacultyID}` (e.g., `OperatingSystem_2026-11-26_1600-1800_D00`).
   - Calling `syncExamToDriveAndLogbook` sends a `POST { action: "createExamRecord" }` request to `Code.gs`, which atomically:
     1. Resolves the department Google DataBase (`DemoDepartmentName01` or Drive spreadsheet matching `department` — never `Exam_Logbook`).
     2. Creates/updates the sub-sheet tab with canonical headers including `Qxx`, `Qxx_Type`, `Qxx_Time`, `Proctoring Status`, and `Rank`.
     3. Creates `{TestCode} - {ExamName}` inside `MCQstore`, builds/updates `{TestCode} - {ExamName} - QuestionPaper` (**Drive Doc**) including **Base64 Data URI question diagrams** decoded as inline images (`PNG`/`JPEG`/`GIF`), and writes `ExamConfig_{TestCode}.json`.
     4. Upserts the summary row into `Exam_Logbook` and recomputes attendance/score metrics.

3. **Encrypted Offline Exam Generation (`offlineExamBuilder.ts`, `offlineExamTemplate.ts`)**:
   - Generates a zero-dependency single-file **`{SubSheet}-index.html`** executable via `file://` or web hosting.
   - Embeds top-of-file configuration (`a` = start time, `b` = end time, `c` = exam date, `d` = department, `e` = sub-sheet tab) plus XOR-encoded runtime string pool (`_0xP`).
   - Normalizes and embeds all question images as **Base64 Data URIs** (`data:image/jpeg;base64,...` / `png` / `gif`) inside `#EXAM_MASTER_STRING`, protected by authenticated SHA-256 CTR encryption (`TIQ_VAULT_2026_KEY_V2|`) + 16-byte MAC + XOR whitening.
   - *(Note: Portable shared student web links are currently restricted in `ShareExamModal` and `ExamEditor`; encrypted offline `.html` + Gmail Compose invitation is the active distribution workflow.)*

4. **Candidate Execution, Proctoring & Shared-Computer Sealing (`offlineExamTemplate.ts`)**:
   - **Pre-Exam Roster & Duplicate Check**: Before unlocking the paper, `checkStudent` (`doGet`) checks `DemoDepartmentName01` -> `{SubSheet}` to verify whether the entered `(Student ID, Student Email)` already exists in the result DataBase.
   - **Fullscreen Proctoring & Malpractice Auto-Submit**: Entering the exam switches into browser fullscreen. If a candidate exits fullscreen or switches/minimizes the window (`fullscreenchange`, `visibilitychange`, `blur`), the runner auto-submits immediately and tags the submission as **`Malpractice`** in `Proctoring Status`. On normal or malpractice submission, the runner automatically exits fullscreen so the student can view the sync screen or use other apps cleanly.
   - **Shared-Computer Safe Per-Tab/DOM File Sealing**: After submission uploads to `Code.gs`, the runner writes `SEALED_CORRUPTED:<hex>:<btoa>` into `#EXAM_MASTER_STRING`, clears `#screenExam`, wipes decrypted payload variables in memory, and sets an in-tab `sessionStorage` lock (`_tiqTabSealKey`). It does **not** lock the browser's `localStorage` permanently for other users — so another student using a freshly downloaded copy of the `.html` file on the same computer can attend normally using their own Student ID & Email, while the already-submitted `.html` tab cannot be reused.
   - **Result Write-Back & Logbook Aggregation (`doPost`)**: `Code.gs` validates uniqueness `(Student ID, Student Mail)` in `DemoDepartmentName01` -> `{SubSheet}`, appends `Qxx`, `Qxx_Type`, `Qxx_Time`, `Total Mark`, `Time Taken`, `Start Time`, `End Time`, `Device Name`, `Browser Name`, and `Proctoring Status`, recalculates `Rank` across all rows, and automatically triggers `recomputeAndSyncLogbookMetrics` to update `Attended`, `Not Appeared`, `Average Mark`, and `Highest Mark` in `Exam_Logbook`.

5. **Authoritative Live Sheet Reconciliation (`AdminDashboard.tsx`, `ResultsDashboard.tsx`, `HomePage.tsx`, `staticStore.ts`)**:
   - Both the Public Overview (`HomePage`) and Faculty Console (`AdminDashboard`) read directly from `Exam_Logbook` (`action=getLogbook`) and each sub-sheet (`action=getResults`).
   - If an examination row is removed from `Exam_Logbook` or student rows/sub-sheets are removed from `DemoDepartmentName01`, `reconcileExamsWithLogbook` and `mergeRemoteSheetSubmissions` automatically prune stale local cache entries so the dashboard accurately reflects the live Google DataBases.
   - Deleting an exam from the Faculty Console invokes `deleteExamRecord` to remove both its `Exam_Logbook` row and its `DemoDepartmentName01` sub-sheet tab.

---

## 3. Feature Summary

- **Faculty & Super Admin Access**: Live verification against Faculty Directory Sheet CSV + salted PBKDF2-SHA256 Super Admin (`ID: 777`).
- **Question Designer (`ExamEditor.tsx`)**:
  - Supports **Single Choice**, **Multiple Choice**, **True / False**, **Short Answer**, and **Descriptive** questions with marks, negative marking, explanations, evaluation rubrics, and **Question Type / Topic** tagging (`Qxx_Type`).
  - Automatic client-side diagram compression to Base64 Data URI embedded in both the **Drive Doc** and **Offline HTML**.
  - **Printable Question Paper HTML** (`downloadExamPaperHtml`) and **JSON Exam Backup** (`downloadExamJson`) *(Note: "Import JSON" has been removed)*.
- **Roster Management (`StudentRosterManager.tsx`)**: Manual student entry plus drag-and-drop `.xlsx` / `.xls` / `.csv` import (`Name`, `Register Number`, `Email`, `Phone Number`).
- **Gmail Compose Sharing (`ShareExamModal.tsx`)**: Filter eligible roster students and launch a prefilled Gmail Compose window with recipients in `BCC`, exam date/time/Test Code details, and instructions to attach the downloaded encrypted `.html` file.
- **7-Tab Faculty Console (`AdminDashboard.tsx`)**:
  1. **Overview**: Live KPIs, Exam Activity chart, Recent Examinations table synced from `Exam_Logbook`, and 15-second auto-refresh toggle.
  2. **Examinations**: Search/filter exams, Open/Close/Draft status toggle, Download Encrypted Offline HTML, Share/Email modal, Edit Paper, Results, JSON Backup, and synchronized deletion.
  3. **Students**: Aggregated student directory across all exams with click-through **Student Profiles** (attempted vs. not appeared, ranks, percentages, and Question Type accuracy).
  4. **Faculty**: Faculty roster merged from the live Faculty Directory Sheet showing exams created, eligible roster count, and completed submissions.
  5. **Question Analytics**: Cross-examination breakdown by Question Type (`Attempts`, `Accuracy %`, `Avg Score %`, `Avg Time`).
  6. **Attendance**: Per-exam candidate tracking (`Attended`, `In Progress`, `Not Appeared`).
  7. **Historical Papers**: Live `Exam_Logbook` registry displaying **Drive Doc** preview/links, **Config File ID**, **Result Tab Name**, and live metrics.
- **Individual Results Evaluator (`ResultsDashboard.tsx`)**:
  - Fetches live rows from `DemoDepartmentName01` (`Qxx`, `Qxx_Type`, `Qxx_Time`, `Proctoring Status`, `Rank`).
  - Supports **Normal** / **Malpractice** badges, manual grading for Short Answer & Descriptive questions, **Import Receipt JSON**, **Export CSV**, and **2-Tab Excel Workbook Export (`Summary Results` + `Question Analytics`)**.

---

## 4. Google Sheets & Apps Script Schema Reference

### A. `Exam_Logbook` Columns (`11myebPkSwxz-uYo-hRx60FcuhuhnVx1OVLGKIQkozGg`)

1. `Test Code`
2. `Exam Name`
3. `Faculty ID`
4. `Faculty Name`
5. `Created Date`
6. `Exam Date`
7. `Start Time / End Time`
8. `Total Marks`
9. `Eligible Students`
10. `Attended`
11. `Not Appeared`
12. `Average Mark`
13. `Highest Mark`
14. `Google Doc Name`
15. `Google Doc ID`
16. `Config File ID`
17. `Result Tab Name`
18. `Distribution Type`

### B. `DemoDepartmentName01` Sub-Sheet Columns (`1g3cCkhEKuBypVkAkKVTxVw6GqJ21VHQwq9uGUVVLMUg`)

Sub-sheet tab format: `ExaminationName_YYYY-MM-DD_startHH-endHH_FacultyID`

Columns:
`Student Name` | `Student Mail` | `Student ID` | `Q01` | `Q01_Type` | `Q01_Time` | ... | `Total Mark` | `Time Taken` | `Start Time` | `End Time` | `Device Name` | `Browser Name` | `Proctoring Status` | `Rank`

### C. `apps-script/Code.gs` Endpoints

- **`doGet` (`?action=...`)**:
  - `getLogbook` — Migrates any stray exam tabs out of `Exam_Logbook` and returns all `Exam_Logbook` rows.
  - `getResults` — Reads parsed student rows (`Qxx`, `Qxx_Type`, `Qxx_Time`, `Proctoring Status`, `Rank`) from the target sub-sheet in `DemoDepartmentName01` and syncs `Exam_Logbook` metrics.
  - `getExamConfig` — Fetches `ExamConfig_{TestCode}.json` and readable text from the `MCQstore` Drive Doc.
  - `createSheet` — Creates or ensures the exam sub-sheet tab in the department spreadsheet with canonical headers.
  - `checkStudent` — Checks if `(Student ID, Student Mail)` already exists in the exam's result sub-sheet to block duplicate attempts across devices/reloads.
  - `status` — Polls submission confirmation state (`SUB_<submissionId>`).
- **`doPost` (`payload` JSON)**:
  - `action: "createExamRecord"` — Creates/updates department sub-sheet, creates `MCQstore` subfolder + Drive Doc (with Base64 images) + `ExamConfig_{TestCode}.json`, and upserts `Exam_Logbook`.
  - `action: "deleteExamRecord"` — Deletes matching exam row(s) from `Exam_Logbook` and deletes the corresponding sub-sheet tab from `DemoDepartmentName01`.
  - `action: "saveResult"` *(or default POST)* — Enforces duplicate prevention by `(Student ID, Student Mail)`, writes student response columns (`Qxx`, `Qxx_Type`, `Qxx_Time`, `Proctoring Status`, etc.), recomputes `Rank`, and updates `Exam_Logbook` aggregate metrics.

---

## 5. Deploying `apps-script/Code.gs` (Covers Both `Exam_Logbook` & `DemoDepartmentName01`)

> **Important:** You only need **one** Apps Script deployment — it opens `Exam_Logbook`, `DemoDepartmentName01`, and `MCQstore` automatically by their IDs.

1. Sign into [script.google.com](https://script.google.com) using the Google account that owns **Exam_Logbook**, **DemoDepartmentName01**, and the **MCQstore** Drive folder.
2. Create or open the Apps Script project (you can attach it to `DemoDepartmentName01` or `Exam_Logbook`, or keep it as a standalone Apps Script).
3. Replace the contents of `Code.gs` with `/apps-script/Code.gs` from this repository and save.
4. Run a quick test authorization (e.g., run `getLogbookSheet` once in the editor) and approve permissions for **Google Sheets**, **Google Docs**, and **Google Drive**.
5. Click **Deploy → Manage deployments → Edit (or New deployment)**:
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
6. Copy the `/exec` URL and ensure `DEFAULT_DEPARTMENT_SHEET.scriptUrl` in `frontend/src/services/googleSheetsService.ts` matches it (or update it inside **Faculty Console → Sheet Settings**).

---

## 6. Project Structure

```text
.
├── apps-script/
│   └── Code.gs                            # Unified Apps Script bridge (Exam_Logbook, DemoDepartmentName01 & MCQstore)
├── public/
│   ├── icon.svg                           # Static app icon
│   ├── manifest.json                      # Web App Manifest
│   └── sw.js                              # Network-first static service worker
├── frontend/
│   ├── index.html                         # HTML shell & meta tags
│   └── src/
│       ├── main.tsx                       # React mount & service worker registration
│       ├── App.tsx                        # Client router & in-memory auth session state
│       ├── index.css                      # Tailwind CSS v4 & Apple glass design tokens
│       ├── types.ts                       # Shared domain models (Exam, LogbookEntry, Submission, Stats)
│       ├── assets/images/                 # Bundled visual assets & backdrop texture
│       ├── components/
│       │   ├── HomePage.tsx               # Public overview synced live from Exam_Logbook
│       │   ├── AdminLoginView.tsx         # Faculty Directory Sheet verifier & Super Admin sign-in
│       │   ├── AdminDashboard.tsx         # 7-tab Faculty Console & Create Examination workflow
│       │   ├── ExamEditor.tsx             # Metadata, Drive Doc sync, Question Type designer & Base64 images
│       │   ├── ShareExamModal.tsx         # Offline HTML exporter & prefilled Gmail Compose sharing
│       │   ├── ResultsDashboard.tsx       # Candidate results, Malpractice badges, manual grading & XLSX/CSV export
│       │   ├── StudentPortal.tsx          # Legacy route shell
│       │   ├── StudentRosterManager.tsx   # Manual entry & Excel/CSV drag-and-drop roster importer
│       │   ├── AppleAmbientBackdrop.tsx   # Ambient blurred WebP backdrop
│       │   └── ConfirmModal.tsx           # Accessible confirmation dialog
│       └── services/
│           ├── authSession.ts             # Faculty Sheet CSV verifier + PBKDF2 Super Admin session
│           ├── googleSheetsService.ts     # Sub-sheet naming, Logbook sync, MCQstore Drive sync & Apps Script transport
│           ├── offlineExamBuilder.ts      # Stream-cipher packer, Base64 image normalizer & XOR scrambler
│           ├── offlineExamTemplate.ts     # Standalone offline HTML template (fullscreen proctoring & per-tab seal)
│           ├── staticStore.ts             # localStorage store, authoritative sheet reconciliation & image encoder
│           ├── evaluationEngine.ts        # Objective auto-grader, manual grading, stats & CSV builder
│           ├── exportBundle.ts            # Printable HTML paper, JSON backup, receipt & 2-tab XLSX exporter
│           └── api.ts                     # Async facade over staticStore & live Google DataBases
├── dist/                                  # Static build output (`npm run build`)
├── package.json                           # Frontend scripts (`dev`, `build`, `preview`, `lint`)
├── vite.config.ts                         # Vite static build config
└── README.md                              # Project documentation
```

---

## 7. Development & Static Build Commands

| Command | Script | Description |
|---|---|---|
| `npm install` | Install dependencies | Installs frontend packages |
| `npm run dev` | `vite --port 3000 --host 0.0.0.0` | Starts Vite development server on port **3000** |
| `npm run lint` | `tsc --noEmit` | Runs TypeScript strict type-checking |
| `npm run build` | `vite build` | Builds static bundle into `dist/` |
| `npm run preview` | `vite preview --port 3000 --host 0.0.0.0` | Previews compiled static bundle on port **3000** |
