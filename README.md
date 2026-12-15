<div align="center">

  <img src="public/icon.svg" alt="Talent-IQ Logo" width="76" height="76" />

  <h1>Talent-IQ — Academic Intelligence &amp; Examination Platform</h1>

  <p align="center">
    A 100% static, serverless examination authoring, 3-stage encrypted offline delivery, offline-resilient Live Quiz (1s exact-row sync), live proctoring, 3-level Academic Intelligence Dashboard, and <strong>Talent IQ LENS</strong> (<em>Learning Evaluation &amp; Neural Skill Prediction</em>) platform powered by Google Sheets, Docs, and Drive.
  </p>

  <p align="center">
    <a href="RULES.md"><strong>Platform &amp; HTML Rules</strong></a>
    ·
    <a href="frontend/README.md"><strong>Frontend README</strong></a>
    ·
    <a href="apps-script/README.md"><strong>Backend &amp; DB README</strong></a>
    ·
    <a href="#-key-features"><strong>Explore Features</strong></a>
    ·
    <a href="#-talent-iq-lens--neural-skill-prediction"><strong>Talent IQ LENS</strong></a>
    ·
    <a href="#-getting-started"><strong>Getting Started</strong></a>
  </p>

</div>

<div align="center">

![React](https://img.shields.io/badge/React-19.0-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.187-000000?style=flat-square&logo=threedotjs&logoColor=white)
![jsPDF](https://img.shields.io/badge/jsPDF-4.2-EA4335?style=flat-square&logo=adobeacrobatreader&logoColor=white)
![Data Base Script](https://img.shields.io/badge/Data_Base_Script-dynamic--19-34A853?style=flat-square&logo=databricks&logoColor=white)
![Architecture](https://img.shields.io/badge/Architecture-100%25_Static_Client-4285F4?style=flat-square)

</div>

---

## 📚 Documentation Suite

| Document | Audience & Scope |
| :--- | :--- |
| **[`README.md`](README.md)** *(this file)* | Complete platform overview, architecture, LENS roadmap, tech stack, and setup guide |
| **[`RULES.md`](RULES.md)** | **Exam Creation, End-to-End Process & HTML Rules:** 9-stage exam lifecycle, Master Papers vs. Sessions, Paper vs. Session Deletion, Offline/Online Entry, HTML Roster Name Precedence, Crash/Power-Loss Recovery, End-of-Session Internet Lock, Examination HTML vs. Live Quiz HTML, 5-type Evaluation, Proctoring, and Security |
| **[`frontend/README.md`](frontend/README.md)** | Deep dive into React components, 3-level Analytics & PDF suite, Three.js LENS stage, and client HTML builder/parser services |
| **[`apps-script/README.md`](apps-script/README.md)** | Serverless Google Apps Script backend (five `.gs` files, `dynamic-19`), database schemas, `doGet` / `doPost` endpoints, O(1) marked-row fast path, `Deletion_Log`, and deployment guide |

---

## 📋 Table of Contents

- [About The Project](#-about-the-project)
- [Key Features](#-key-features)
- [Talent IQ LENS — Neural Skill Prediction](#-talent-iq-lens--neural-skill-prediction)
- [Built With](#️-built-with)
- [Architecture & End-to-End Flow](#️-architecture--end-to-end-flow)
- [Data Base Schema & Data Base Script (`dynamic-19`)](#️-data-base-schema--data-base-script-dynamic-19)
- [Getting Started](#-getting-started)
- [Project Structure](#-project-structure)
- [Roadmap](#️-roadmap)
- [Contributing](#-contributing)
- [License & Contact](#️-license--contact)

---

## 📖 About The Project

**Talent-IQ** eliminates the cost, server maintenance, and single-point-of-failure risks of traditional examination portals. Built as a **100% static client-side React SPA** paired with a single unified **Data Base script (`apps-script/`, five files with `Code.gs` as the entry point)** bridge, it turns institutional **Google Sheets**, **Google Docs (`QuestionPaper`)**, and **Google Drive (`MCQstore`)** folders into an end-to-end assessment, live quiz, behavioral intelligence, and career prediction engine with zero cloud server costs.

### Core Pain Points Solved

* **Offline-First Testing & Mandatory End-of-Session Sync Lock:** Both **Examination HTML (`*-exam.html`)** and **Live Quiz HTML (`*-live-quiz.html`)** run completely offline during the test—checking `(Register Number, Email ID)` against the embedded HTML roster when offline, blocking tab/window close (`beforeunload`) until final database confirmation arrives, and retrying automatically every `2s` upon reconnect.
* **Exact Crash / Shutdown Recovery & Canonical Roster Names:** Continuous `1s` synchronous `localStorage` + `IndexedDB` checkpoints restore interrupted candidates right back to their exact saved question and remaining timer—**strictly gated by live schedule date/time validity**—and always carry the **HTML roster's official Student Name** (overriding typed input) into Google Sheets.
* **Master Papers vs. Branched Examination Sessions & Safe Deletions:** Master Papers store only questions, options, and `[CORRECT]` keys; scheduling or adding students branches a Session with pre-populated `'Not Appeared'` rows. Deleting a **Paper** retires it from usable inventory while preserving conducted session data; deleting a **Session** removes its Google Sheet sub-sheet and logs an entry in `Deletion_Log`.
* **1-Second Marked-Row Live Quiz Sync:** Dedicated `liveQuizHtmlEngine.ts` locks onto each student's exact Google Sheet row (`targetRowNumber`) and streams marks, answers, clan totals, and question timings every **1 second** via an O(1) Apps Script fast path.
* **30-Minute Persistent Auth & Seamless Tab Handoffs:** Caches authenticated faculty sessions for **30 minutes** across `localStorage`, `Cache Storage`, `BroadcastChannel`, and `#tiq_auth=` fragment handoffs across page refreshes and **New Tab** profile launches.
* **Deep Academic, Stress & Career Intelligence:** Combines a **3-Level Academic Intelligence Dashboard**, **Student Profile Hub**, **Paper Story Lineage**, **Stress Level & Stress Management Ability** telemetry, multi-page **PDF exports**, and **Talent IQ LENS**.

---

## ✨ Key Features

### 1. 3-Level Academic Intelligence Dashboard (`AnalyticsDashboardSection.tsx`, `StudentIntelVisuals.tsx`, `FuturisticCharts.tsx`)

Powered 100% by live synced records in **Google Brand Colors** (`#4285F4`, `#EA4335`, `#FBBC05`, `#34A853`):

| Level | Focus | Visualizations & Analytical Insights |
| :--- | :--- | :--- |
| **Overall Analytics** | Institution / Cohort | **Hero Performance Intelligence Radial Gauge**, Cohort Insights, **3D Pass/Fail Donut**, **3D Grade Distribution** (`A+`–`F`), **3D Marks Histogram**, **Cohort Trajectory & Confidence Forecast**, **Serpentine Snake Chart**, **Subject Mastery 3D Comparison**, **Cohort Question Bubble Map**, **Answer Behaviour Sankey Flow**, **Speed vs. Accuracy Quadrant**, **Performance Heatmap Matrix**, **Activity Calendar**, **Cohort Stress Level Analysis** (with **Switch** / **New Tab** student jump), and clickable **Top Performers** / **Needs Support** tables. |
| **Student Wise** | Individual Cognitive Profile | Searchable student selector, deep-linked **Student Profiles** across tabs (`findStudentByJumpTarget`), **Hero Performance Score**, **Student Skill DNA Radar**, **Academic Journey Timeline**, **Achievement Universe** constellation badges, **Serpentine Snake Trajectory**, **3D Student vs. Class Average**, **Stress Level & Stress Management Card** with **Stress Transition Waveform**, **Question Intelligence Map**, **Answer Sankey**, **Topic Waterfall**, **Speed vs. Accuracy**, **Improvement Gaps & Action Plan**, and transcript. |
| **Session / Particular Test** | Full Test & Question Audit | **Test Score Intelligence Hero**, research-driven **Session Movement Narrative** (IQR, skew, prior-test shift, `Q1→Qn` pacing, Pearson `r`), **Class Marks vs. Pass Benchmark Gauge**, **3D Pass/Fail Donut**, **3D Grade Columns**, **Serpentine Difficulty Flow**, **Topic Skill Radar**, **Question Bubble Map**, **Answer Sankey**, **Topic Waterfall**, **Speed vs. Accuracy Matrix**, **Session Stress Analysis**, searchable **Session Leaderboard**, split **Passed / Failed** rosters, and **Question-Wise Performance, Timing & Correct / Wrong / Skipped Student Audits**. |

* **Dedicated Multi-Level PDF Report Exporter (`dashboardPdfExporter.ts`):** Generates clean light-contrast PDF reports separately for **Overall**, **Student Wise**, and **Session** analytics with active SVG/3D chart captures and tables via `jsPDF` + `jspdf-autotable`.

---

### 2. Two Dedicated Offline-Resilient HTML Engines (`frontend/src/features/exam-builder/services/offlineExamBuilder.ts`, `exam-runner/templates/offlineExamTemplate.ts`, `frontend/src/features/live-quizzes/services/liveQuizHtmlEngine.ts`; encryption in `exam-runner/src/security/examPackageSecurity.ts`)

Generate zero-dependency, encrypted standalone bundles runnable via `file://` or web URLs:

* **3-Stage Encryption Security:**
  * **Stage 1 — Optional Time Lock:** Authenticated SHA-256 CTR + 16-byte MAC + XOR whitening (`Open Anytime` toggle supported).
  * **Stage 2 — Optional GPS Geofencing (`GeoSecurityCard.tsx`):** Server-verified AES-256-GCM envelope (`100m–300m`) with **zero coordinates embedded inside the HTML**.
  * **Stage 3 — Optional Faculty Passcode (`PasscodeSecurityCard.tsx`):** PBKDF2-SHA256 (`15,000` iterations) inner AES-256-GCM envelope.
* **Unified Offline Entry, Roster Name Precedence & Recovery:**
  * Offline entry verifies `(Register Number, Email ID)` directly against the embedded HTML roster.
  * Matched candidates always carry the **HTML roster's official Student Name** (regardless of typed input) into Google Sheets.
  * Continuous `1s` `localStorage` + `2s` `IndexedDB` checkpoints recover from shutdowns right at the exact question & remaining time—**only while the live schedule window remains valid**.
  * Closing the page is blocked (`beforeunload`) until final database confirmation completes (`2s` auto-retry).
* **Standard Examination HTML (`*-exam.html`):** Strict one-attempt enforcement for submitted exams, fullscreen proctoring (2 warnings / 8s grace countdown -> auto-submit as **`Malpractice`**), downloadable JSON receipts, and shared-PC post-submit DOM sealing (`SEALED_CORRUPTED:`).
* **Live Quiz HTML (`*-live-quiz.html`):** Zero duplicate blocking on reopen (seamless continuation/updates), **`dbLocation.rowNumber` marking**, **1-second live sync** (`liveQuizSync`) to the exact row via Apps Script O(1) fast path, offline queueing with 2s reconnect flush, Clan Name team tracking, and live proctoring.

> 📖 Read **[`RULES.md`](RULES.md)** for the complete rule-by-rule specification of both HTML engines.

---

### 3. Question Paper Studio, Document Import & Session Slots (`ExamEditor.tsx`, `ExamDocumentImportPanel.tsx`)

* **PDF / DOCX / DOC / TXT Question Importer (`features/question-bank/parsers/documentQuestionParser.ts`):** Extracts all 5 question formats (`Single Choice`, `Multiple Choice`, `True/False`, `Short Answer`, `Descriptive`), `[CORRECT]` markers, marks, negative marks, topic tags, explanations, rubrics, and embedded diagram images (+ **Rules + Sample Format PDF**).
* **Random Question Limit Per Student:** Serves randomized question subsets per candidate while logging unserved pool items cleanly as **`Not Served`**.
* **Papers vs. Sessions + Sync from Master:** Editing schedule or student rosters on a Master Paper branches a new Examination Session with pre-populated `'Not Appeared'` rows; **Sync Master** keeps branched slots updated on demand.
* **Lock / Unlock Question Protection & Drive Hydration:** Locks individual questions against accidental changes and hydrates authoritative `[CORRECT]` keys directly from Drive (`fetchExamConfigFromDrive`).
* **Separate Paper Retirement vs. Session Data Deletion:** Retiring a Master Paper (`deleteSubSheet: false`) protects historical session tables; deleting a Session or Live Quiz (`deleteSubSheet: true`) removes its Google Sheet tab and rows cleanly, logging every action to **`Deletion_Log`**.

---

### 4. 10-Tab Faculty Console (`AdminDashboard.tsx`, `PaperStoryDashboardSection.tsx`, `StudentProfileDirectorySection.tsx`, `LiveQuizDashboardSection.tsx`)

1. **Overview:** Live institutional KPIs (`Papers / Sessions` + Live Quizzes), attendance progress bars, `All / Slots / Papers / Live Quiz` table, and 15s auto-refresh.
2. **Dashboard:** 3-level Academic Intelligence Dashboard (`Overall`, `Student Wise`, `Session`) with PDF exports & deep linking.
3. **Papers:** **Paper Story — Branch & Timeline Lineage** (`Story & Topology`, `Topology Matrix`, `Timeline Feed`) tracing Master Papers to branched Sessions & Live Quizzes with Sync Master diffs.
4. **Examinations:** Search/filter by role or status, export HTMLs, Gmail BCC share, **Convert to Live Quiz**, **Add Slot**, edit, results, JSON backup, and audited delete.
5. **Live Quiz:** Real-time `1s / 2s / 5s / Paused` leaderboard monitor fetching scores, ranks, answers, timings, and **Clan Name** teams live from Google Sheets.
6. **Students:** Executive **Student Profile & Performance Analysis Hub** with standing filters (`All`, `Active`, `Top`, `Risk`), 5-metric KPI strip, Trajectory vs. Class Average, 6-axis DNA Radar, Topic Mastery, Response & Stress Resilience bars, Strengths, Action Plan, and Test Rank breakdown.
7. **Faculty:** Merged directory from live Faculty CSV showing tests created, rosters, and attempts.
8. **Question Analytics:** Cross-test Topic / Question Type metrics (`Questions`, `Attempts`, `Accuracy %`, `Avg Score %`, `Avg Time`).
9. **Attendance:** Per-session breakdown (`Eligible`, `Confirmed`, `Pending Sync`, `In Progress`, `Not Appeared`, `Avg Score`).
10. **Archives:** Newest-first `Exam_Logbook` registry with Drive Doc text previews, `Config File ID`, `Result Tab Name`, **Load Paper**, **Delete**, and live **`Deletion_Log`** audit table.

---

### 5. Auth, Appearance, Results, Roster & PWA Infrastructure

* **Light / Dark Animated Wave UI (`HeaderSettingsControl.tsx`, `AppleAmbientBackdrop.tsx`):** Tunable Light Horizon / Cobalt Silk wave presets, animation speeds, wallpaper intensity, and glass blur.
* **Login & Particle Intro (`AdminLoginView.tsx`, `LoginParticleIntro.tsx`, `authSession.ts`):** Live Faculty Directory CSV verification, salted PBKDF2-SHA256 (`100,000` rounds) Super Admin login, converging particle crystallization animation, and 30-minute rolling multi-storage auth persistence.
* **Results & Exports (`ResultsDashboard.tsx`, `features/exam-builder/services/exportBundle.ts`):** Live 3-source reconciliation, **Session Dashboard** jump, clickable Question Student Audits, manual grading for subjective questions, Receipt JSON import, CSV, and 2-tab Clan-enabled `.xlsx` workbooks.
* **Clan-Enabled Roster Importer (`StudentRosterManager.tsx`, `ShareExamModal.tsx`):** Manual + `.xlsx`/`.xls`/`.csv` import with Clan Name aliases and Gmail BCC composer.
* **PWA (`public/sw.js`, `public/manifest.json`):** Network-first caching (`talent-iq-static-v2`).

---

## 🧠 Talent IQ LENS — Neural Skill Prediction

Featured as an interactive keynote showcase (`LensShowcaseSection.tsx`) on the landing page with a procedural **Three.js** (`RoomEnvironment` IBL) 3D optical neural pipeline:

1. **Historical Performance Analysis** — Consolidates scores, attendance, topic mastery, and progression patterns.
2. **LSTM Future Performance Prediction** — Learns sequential exam trajectories to forecast future readiness.
3. **K-Means Capability Profiling** — Clusters student strengths, consistency, and conceptual gaps.
4. **Career & Company Matching (NLP / Sentence Transformers)** — Maps verified competencies against target job skill requirements.
5. **Personalized Improvement Engine (FastAPI)** — Delivers study plans, aptitude drills, coding practice, and interview roadmaps.

```text
Talent IQ Data Base ──▶ Apps Script ETL ──▶ Pandas / NumPy Consolidation ──▶ Feature Engineering
    ├──▶ LSTM (Trajectory Forecast) ─────┐
    └──▶ XGBoost / LightGBM (Readiness) ─┼──▶ Skill Gap Matrix ◀── Company Hiring Requirements
                                                  ├──▶ Career Matching Engine ──▶ Talent IQ LENS UI
                                                  └──▶ Recommendation Engine  ──▶ Study & Interview Plan
```

---

## 🛠️ Built With

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **UI & State** | **React 19** (`^19.0.1`) & **TypeScript** (`^7.0.2`) | Modular strictly-typed SPA |
| **Build Tooling** | **Vite 8** (`^8.3.0`) & **`@vitejs/plugin-react`** | Development server & static production bundle (`dist/`) |
| **Styling & Motion** | **Tailwind CSS v4** (`^4.3.3`) & **Motion** (`^12.23.24`) | Light/Dark glass UI & flowing wave backdrops |
| **3D Engine** | **Three.js** (`^0.187.0`) | Interactive LENS 3D optical conduit |
| **PDF & Docs** | **jsPDF** (`^4.2.1`), **jspdf-autotable**, **pdfjs-dist**, **jszip** | Analytics PDF export & PDF/DOCX question parsing |
| **Spreadsheets** | **SheetJS (`xlsx` `^0.18.5`)** | Clan/Student `.xlsx`/`.csv` import & 2-tab Excel result export |
| **Backend Bridge** | **Google Apps Script (`apps-script/` five files, `dynamic-19`)** | Unified serverless API to Google Sheets (`Exam_Logbook`, `Deletion_Log`, Department tabs) & Drive (`MCQstore`) |

---

## 🏗️ Architecture & End-to-End Flow

```text
┌──────────────────────────────┐       CSV (gviz/tq)       ┌────────────────────────────────────┐
│  Faculty Directory Sheet     │ ────────────────────────▶ │  Talent-IQ Static SPA (frontend/)  │
│  (1sW69Yfi...GTq7XI)         │                           │  - 30m Auth Cache + #tiq_auth Tab  │
└──────────────────────────────┘                           │  - Paper Story & Student Profiles  │
                                                           │  - PDF/DOCX Import & Random Limits │
┌──────────────────────────────┐                           │  - Exam HTML & Live Quiz Engines   │
│  MCQstore Drive Folder       │ ◀──── DriveApp / Doc ──── │  - 10-Tab Console + LENS 3D Stage  │
│  (1BRCYQYx...YlY_)           │                           └───────────┬────────────┬───────────┘
│  ├─ {TestCode} - {ExamName}/ │                                       │            │
│  │  ├─ QuestionPaper (Doc)   │                                    doGet /      Downloads
│  │  └─ ExamConfig.json       │                                    doPost      *.html
└──────────────────────────────┘                                       │            │
               ▲                                                       ▼            ▼
               │                                           ┌────────────────────────────────────┐
               └────────────────────────────────────────── │  Unified Apps Script Web App       │
                                                           │  apps-script/ (dynamic-19)  │
┌──────────────────────────────┐                           └───────────┬────────────┬───────────┘
│  Master Logbook Sheet        │                                       │            │
│  (11myebPk...zGg)            │ ◀─── upserts / metrics / audit ───────┘            │
│  ├─ Exam_Logbook (29 cols)   │                                                    │
│  └─ Deletion_Log (16 cols)   │                                                    │
└──────────────────────────────┘                                                    ▼
                                                           ┌────────────────────────────────────┐
┌──────────────────────────────┐                           │  Department Result Sheet           │
│  Student Offline HTML        │ ─── checkStudent / ──────▶│  DemoDepartmentName01              │
│  (*-exam / *-live-quiz.html) │     liveQuizSync (1s) /   │  (1g3cCkhE...LMUg)                 │
│  - Roster Name Precedence    │     saveResult (POST)     │  └─ Sub-sheet per Session / Quiz   │
│  - Crash Recovery (Live Win) │                           │     O(1) targetRowNumber fast path │
│  - Sync-Locked Final Submit  │                           │     Clan Name, Live Status, Rank   │
└──────────────────────────────┘                           └────────────────────────────────────┘
```

---

## 🗄️ Data Base Schema & Data Base Script (`dynamic-19`)

Full endpoint specifications, column definitions, concurrency locks, O(1) marked-row fast-path logic, and deployment steps live in **[`apps-script/README.md`](apps-script/README.md)**.

* **Master Logbook:** `Exam_Logbook` (29 columns) + `Deletion_Log` (16 columns)
* **Department Result Tabs:** `Student Name | Student Mail | Student ID | Clan Name | Live Status | Q01..Qnn | Qxx_Type | Qxx_Time | Total Mark | Time Taken | Start Time | End Time | Device Name | Browser Name | Proctoring Status | Rank | Sync Seq | Last Synced`
* **Key Endpoints:**
  * `doGet`: `getLogbook`, `getDeletionLogs`, `verifyExamLocation`, `getExamConfig`, `getResults`, `checkStudent`, `createSheet`, `renameSheet`, `status`
  * `doPost`: `createExamRecord`, `syncRoster`, `deleteExamRecord`, `liveQuizSync`, `saveResult`, `submitExam`

---

## 🚀 Getting Started

### Prerequisites
* **Node.js** `v18+` (or `v20+` LTS) and `npm`
* Institutional access to Google Sheets (`Exam_Logbook`, Department Result Sheets) & `MCQstore` Drive folder for deploying the five `apps-script` files

### Local Setup

```bash
# 1. Clone the repository
git clone <your-repository-url>
cd <repository-folder>

# 2. Install dependencies
npm install

# 3. Start development server on port 3000
npm run dev
```

| Command | Script | Description |
| :--- | :--- | :--- |
| `npm run dev` | `vite --port 3000 --host 0.0.0.0` | Starts Vite development server on port `3000` |
| `npm run lint` | `tsc --noEmit` | Runs strict TypeScript verification |
| `npm run build` | `vite build` | Builds static production bundle into `dist/` |
| `npm run start` / `preview` | `vite preview --port 3000 --host 0.0.0.0` | Serves compiled static bundle on port `3000` |
| `npm run clean` | `rm -rf dist` | Removes build output |

> For the backend deployment steps, follow **[`apps-script/README.md`](apps-script/README.md#deployment-steps)**.

### Production Hosting

`npm run build` emits the static site to `dist/`. Serve that directory with any static host:

- The host must serve the built `index.html` at `/`.
- The host must rewrite SPA deep links — including `/admin` and `/exam/:slug` — to `index.html`, so direct navigation and page refresh on those routes work. (The Vite dev and preview servers already provide this fallback automatically; plain static hosts do not.)
- No provider-specific configuration is included in this repository; apply the equivalent fallback rule for your host.

---

## 📁 Project Structure

```text
.
├── apps-script/                     # Google Apps Script backend (dynamic-19, five files)
│   ├── Code.gs                      # doGet / doPost entry points only
│   ├── Config.gs                    # IDs, defaults, 29/16 header arrays
│   ├── Model.gs                     # Sheets/Drive storage, tabs, roster, ranks, migration
│   ├── Processor.gs                 # Artifacts, metrics, grading, result parsing
│   ├── Utility.gs                   # Shared helpers + JSON/JSONP responses
│   └── README.md                    # Backend & Google Sheets / Drive Database documentation
├── database/                        # Schema & storage documentation (no database server)
│   ├── schemas/                     # Exam_Logbook, Deletion_Log, result tab, Faculty Directory
│   ├── documentation/               # Data flow & browser-storage map
│   └── changes/                     # Baseline change record (dynamic-19)
├── exam-runner/                     # Offline exam package pieces
│   ├── templates/offlineExamTemplate.ts   # Serialized standard-exam HTML template
│   └── src/security/examPackageSecurity.ts # Stage 1/2/3 encryption envelopes
├── packages/core/                   # Shared types + grading engine (frontend shims re-export)
├── tests/                           # Node built-in tests (template, crypto, grading, schemas, generation)
├── frontend/
│   ├── README.md                    # Frontend architecture, components & services guide
│   ├── index.html                   # HTML entry, Google Fonts & OpenGraph metadata
│   └── src/
│       ├── app/                     # App shell, providers (appearance), routes, main.tsx entry
│       ├── features/                # Feature-first modules (exam-builder, live-quizzes, analytics, ...)
│       ├── shared/                  # Reusable components (common/layout/modals/charts) + utils
│       ├── services/                # api.ts facade, integrations/ (Google Sheets), storage/ (staticStore)
│       ├── types.ts                 # Core TypeScript domain types (shim to packages/core)
│       ├── index.css                # Tailwind CSS v4 tokens, dark overrides & wave animations
│       └── assets/images/           # Animated wave wallpapers & visual assets
├── public/
│   ├── icon.svg                     # Application SVG icon
│   ├── manifest.json                # PWA Web App Manifest
│   └── sw.js                        # Network-first static service worker (talent-iq-static-v2)
├── RULES.md                         # Complete specification of Examination HTML, Live Quiz HTML & DB rules
├── README.md                        # Overall Talent-IQ Platform README
├── .env.example                     # Static client configuration notice (no secrets)
├── metadata.json                    # Application manifest metadata
├── package.json                     # Workspace scripts & dependencies
├── tsconfig.json                    # TypeScript compiler config
└── vite.config.ts                   # Vite static bundle config
```

---

## 🔧 Audit & Reliability Fixes

The following bugs, parity gaps, and edge cases identified during end-to-end simulation and codebase verification have been resolved and verified:

* **5-Question-Type & Negative-Marking Parity (`offlineExamBuilder.ts`, `offlineExamTemplate.ts`, `liveQuizHtmlEngine.ts`, `Processor.gs`):**
  * Removed fabricated `A: True / B: False` placeholder options for `short_answer` and `descriptive` questions in offline bundles and rendered proper text-input / textarea editors with `350ms` debounced auto-save plus immediate flush on blur, navigation, clear, and submit.
  * Preserved raw written responses in Google Sheets `Qxx` columns, auto-graded exact case-insensitive `short_answer` keys (`Pending` otherwise with zero penalty), kept `descriptive` questions as `Pending` for manual grading, and enforced exact `;`-delimited sorted unique set equality for `multiple_choice`.
  * Aligned `negativeMarks` across Standard Exam HTML, `EvaluationEngine.ts`, and Apps Script `Processor.gs` (deducting `-negativeMarks` on wrong/partial objective answers in Exam mode while enforcing `0` negative penalty in Live Quiz mode).
  * Updated `tests/integration/template-integrity.test.mjs` SHA-256 baseline hashes to match the hardened template.
* **Live Quiz Malpractice & Timer-Expiry Lockout (`liveQuizHtmlEngine.ts`):**
  * Added `isSessionLockedOut` enforcement across `checkStartupState`, `elRegForm`, `updateExitControls`, and `elNewStudentBtn`, preventing candidates flagged for malpractice or with `remainingSeconds <= 0` from resuming or resetting their quiz timer back to full duration.
* **Optional Student Phone, Roster Shrinkage Pruning & Metrics (`StudentRosterManager.tsx`, `staticStore.ts`, `Model.gs`, `Processor.gs`, `Code.gs`):**
  * Made `Phone Number` optional in both manual entry and `.xlsx`/`.csv` roster import/verification so rosters align with offline `(Register Number, Email)` identity matching.
  * Added `{ pruneRemoved: true }` in Apps Script `syncStudentRosterRowsToSheet` and explicit roster sizing in `recomputeAndSyncLogbookMetrics` so shrinking or clearing a roster deletes unattempted (`Not Appeared`) rows cleanly while preserving attended/confirmed student records.
* **Drive Hydration Guards & Master Paper Isolation (`staticStore.ts`, `ResultsDashboard.tsx`, `AdminDashboard.tsx`):**
  * Prevented stale Drive configs from overwriting local unsaved/un-synced question edits when `forceRefreshQuestions` is `false`, and kept Master Papers (`paperRole: 'paper'`) isolated with `subSheetName: undefined`.
* **Session Security Controls & Safe Slot Export (`ExamEditor.tsx`):**
  * Added Passing Percentage, Stage 2 Geographical Location Lock (`GeoSecurityCard`), and Stage 3 Faculty Passcode Lock (`PasscodeSecurityCard`) directly into both **Add Slot** and **Convert to Live Quiz** creation flows, and wrapped slot HTML export triggers in `try/catch` error feedback.
* **Service Worker Fallback, Excel Parity, Parser Guard & Metadata Hygiene (`public/sw.js`, `resultsWorkbookExporter.ts`, `documentQuestionParser.ts`, `metadata.json`, `frontend/index.html`):**
  * Fixed the offline navigation cache fallback in `public/sw.js` (`caches.match('/').then(...)`) instead of evaluating a truthy `Promise` before falling back to `/index.html`.
  * Updated `resultsWorkbookExporter.ts` to use `getSubmissionAnswerForQuestion` and export `Not Served` / `N/A` cells consistently with CSV export under `randomQuestionLimit`.
  * Guarded `pdfjsLib.GlobalWorkerOptions.workerSrc` initialization in `documentQuestionParser.ts`, normalized `Talent-IQ` metadata in `metadata.json` and `frontend/index.html`, and removed the stray `Attempted` file.

---

## 🗺️ Roadmap

- [x] Faculty Directory CSV login & salted PBKDF2-SHA256 Super Admin auth + 30-minute persistent multi-tab session cache
- [x] Unified **Apps Script (`apps-script/` five files, `dynamic-19`)** bridging `Exam_Logbook`, `Deletion_Log`, pre-populated `syncRoster`, O(1) marked-row `liveQuizSync` & `MCQstore` Drive Docs
- [x] **Offline-First Examination HTML & Live Quiz HTML Engines** with offline `(Student ID, Email ID)` roster checks, **HTML roster student name precedence**, `1s` crash recovery gated by valid live schedule window, and end-of-session close/sync lock
- [x] **PDF / DOCX / DOC / TXT Question Importer** with diagram extraction & Rules + Sample Format PDF
- [x] **Master Papers vs. Branched Examination Sessions & Live Quizzes** + **Sync from Master** + separated Paper Retirement vs. Session Data Deletion (`Deletion_Log`)
- [x] **3-Stage Encrypted Offline HTML Delivery** (Time Window, Server-Verified GPS Geofence, PBKDF2 Passcode) + 2-warning / 8s fullscreen proctoring
- [x] **3-Level Academic Intelligence Dashboard** + **Student Profile Hub** + **Paper Story Lineage** + **Live Quiz Clan & Individual Leaderboards** + Multi-level **PDF Exports**
- [x] **Talent IQ LENS** 3D optical conduit showcase (`Three.js`)
- [ ] Direct live Web-Link restricted candidate delivery mode
- [ ] Live FastAPI inference integration for **Talent IQ LENS** LSTM & XGBoost model endpoints

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/your-enhancement`)
3. Commit your changes (`git commit -m "Add your enhancement"`)
4. Push to your branch (`git push origin feature/your-enhancement`)
5. Open a Pull Request describing the motivation and verification performed

---

## 🛡️ License & Contact

This project is maintained as a private institutional/academic codebase (`"private": true` in `package.json`).

**Maintainer:** DayZeroToOne (`dayzer0to1.official@gmail.com`)
