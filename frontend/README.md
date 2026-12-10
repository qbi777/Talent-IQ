# Talent-IQ — Frontend Application README

This directory (`/frontend`) contains the complete **100% static client-side React + TypeScript + Vite SPA** powering Talent-IQ's examination studio, 3-level Academic Intelligence Dashboard, Student Profile Analysis Hub, Live Quiz command center, Talent IQ LENS 3D showcase, and both offline-resilient encrypted HTML generators.

> For platform-wide rules covering Examination HTML, Live Quiz HTML, offline continuation, and database behavior, see **[`../RULES.md`](../RULES.md)**. For the Google Apps Script database backend, see **[`../apps-script/README.md`](../apps-script/README.md)**.

---

## 📋 Frontend Architecture Overview

| Stack Layer | Package / Engine | Role |
| :--- | :--- | :--- |
| **Framework** | **React 19** (`^19.0.1`) + **TypeScript** | Strictly-typed SPA views, modals, and hooks |
| **Bundler** | **Vite 8** (`^8.3.0`) | Dev server (port `3000`) and static production build (`dist/`) |
| **Styling & Motion** | **Tailwind CSS v4** (`^4.3.3`) + **Motion** (`^12.23.24`) | Light/Dark theme, glass surfaces, ambient wave wallpapers |
| **3D Graphics** | **Three.js** (`^0.187.0`) | Procedural WebGL stage for **Talent IQ LENS** |
| **Documents & Exports** | **jsPDF**, **jspdf-autotable**, **pdfjs-dist**, **jszip**, **xlsx** | Client-side PDF/DOCX import, Excel `.xlsx` roster/result workbooks, and multi-page analytics PDFs |
| **Offline HTML Cryptography** | **Web Crypto API** (`AES-256-GCM`, `PBKDF2-SHA256`, `SHA-256 CTR + MAC`) | Compiles standalone zero-dependency `*-exam.html` and `*-live-quiz.html` bundles |

---

## 🧩 Components (`/frontend/src/features` + `/frontend/src/shared`)

### Public & Authentication Views
* **`HomePage.tsx`**: Institutional landing view presenting separate **Examination Papers**, **Examination Sessions**, and **Live Quiz Rooms**, 4-step workflow guide, **Talent IQ LENS** showcase trigger, and sign-in navigation.
* **`LensShowcaseSection.tsx`**: Interactive keynote showcase powered by procedural **Three.js** (`RoomEnvironment` IBL, binary matrix sphere, optical focusing chambers, animated `InstancedMesh` photon streams, and output telemetry sphere) with 4 camera presets and pipeline/technology breakdown.
* **`AdminLoginView.tsx`**: Faculty login validated live against the institutional Faculty Directory CSV (`Faculty ID`, `Email ID`, `Passcode`), plus salted `PBKDF2-SHA256` (`100,000` iterations) Super Admin sign-in.
* **`LoginParticleIntro.tsx`**: Animated particle crystallization intro transitioning from sign-in into the Faculty Console.

### Faculty Console & Authoring Studio
* **`AdminDashboard.tsx`**: 10-tab management console (`Overview`, `Dashboard`, `Papers`, `Examinations`, `Live Quiz`, `Students`, `Faculty`, `Question Analytics`, `Attendance`, `Archives` + `Deletion_Log`) with URL filter synchronization, 15s auto-refresh, Department DataBase settings, and New-Tab deep linking.
* **`PaperStoryDashboardSection.tsx`**: **Paper Story — Branch & Timeline Lineage** workspace featuring `Story & Topology`, `Topology Matrix`, and `Timeline Feed` modes; full-width Master Paper header strip; separated **Examination Sessions** & **Live Quiz Branches** lanes; Master-vs-Slot diffs with one-click **Sync Master**; and branch actions.
* **`StudentProfileDirectorySection.tsx`**: Executive **Student Profile Analysis Hub** with directory standing filters (`All`, `Active`, `Top`, `Risk`) and sorting (`Tests Attended`, `Highest Average`, `Name A–Z`), hero identity + 5-card KPI strip (**Performance Index**, **Overall Avg & Grade**, **Attendance & Streak**, **Accuracy & Pacing**, **Composure Tier**), Score Trajectory vs. Class Average, 6-axis Performance DNA Radar, ranked Topic Mastery bars, stacked Response Behaviour & Stress Resilience telemetry, Strengths & Action Plan, and Test Attendance & Rank breakdown.
* **`LiveQuizDashboardSection.tsx`**: Real-time Live Quiz monitor polling Google Sheets at `1s / 2s / 5s / Paused`, rendering KPI summaries (`Active / Roster`, `Live Avg Score`, `Top Clan`, `Top Individual`), expandable **Clan Leaderboard**, and live-ranked **Individual Leaderboard** (`In Progress` / `Submitted` / `Malpractice`).
* **`ExamEditor.tsx`**: Question authoring & session branching studio (`Master Paper` vs `Examination Session` vs `Live Quiz`), **Convert to Live Quiz**, **Add Slot**, **Sync from Master**, collapsible `Questions (N)` container, per-question **Lock Question**, 5 question formats with inline diagram upload, `Save & Sync Data Base`, and separated paper/session deletion.
* **`ExamDocumentImportPanel.tsx`**: Drag-and-drop parser for `.pdf`, `.docx`, `.doc`, and `.txt` exam files plus built-in **Rules + Sample Format PDF** download.
* **`GeoSecurityCard.tsx` & `PasscodeSecurityCard.tsx`**: Configurators for optional Stage 2 GPS Geofencing (`100m–300m`) and Stage 3 Faculty Passcode encryption.
* **`StudentRosterManager.tsx`**: Manual candidate editor and `.xlsx` / `.xls` / `.csv` drag-and-drop importer supporting `Student Name`, `Register Number`, `Email`, `Phone`, and **`Clan Name`** (`Clan` / `Team` / `Squad`).
* **`ShareExamModal.tsx`**: Compiles encrypted `*-exam.html` or `*-live-quiz.html`, downloads bundles, and opens Gmail Compose with eligible candidate emails prefilled in `BCC`.
* **`ResultsDashboard.tsx`**: Authoritative 3-source results inspector (`Exam_Logbook` + Drive Config + Result Tab), **Session Dashboard** jump button, Question-Wise Correct/Wrong/Skipped student audits, manual grading for Short Answer & Descriptive responses, Receipt JSON import, CSV export, and 2-tab `.xlsx` workbook export.
* **`ConfirmModal.tsx`**: Accessible confirmation modal enforcing typed paper-name verification for Master Paper deletion and optional slot cascade selection.

### Analytics & Visual Submodules (`features/analytics` & UI Helpers)
* **`AnalyticsDashboardSection.tsx`**: 3-level Academic Intelligence Dashboard (`Overall Analytics`, `Student Wise`, `Session / Particular Test`) with Switch / Open-in-New-Tab student navigation.
* **`FuturisticCharts.tsx`**: Isometric 3D bar histograms, 3D pass/fail donuts, Serpentine snake charts, Radar charts, and Speed-vs-Accuracy scatter plots.
* **`dashboard/studentIntelligenceEngine.ts`**: Cohort movement analysis, Pearson correlation, IQR diagnostics, and quantitative Stress Level & Stress Management calculation.
* **`dashboard/StudentIntelVisuals.tsx`**: Hero radial gauges, Student Skill DNA radar, Achievement Universe constellations, Sankey answer-flow diagrams, Bubble maps, and Question Stress Transition Waveforms.
* **`dashboard/SessionQuestionBreakdownPanel.tsx`**: Interactive per-question `Avg Time`, `Avg Marks`, `Accuracy %`, and expandable `Correct / Wrong / Skipped` student response tables.
* **`dashboard/dashboardPdfExporter.ts`**: Client-side multi-page PDF exporter tailored separately for Overall, Student Wise, and Session views.
* **`HeaderSettingsControl.tsx` & `AppleAmbientBackdrop.tsx`**: Header appearance configurator and animated Light Horizon / Cobalt Silk wave backdrop engine.

---

## ⚙️ Services (`/frontend/src/services` + feature services)

| Service Module | Responsibility |
| :--- | :--- |
| **`api.ts`** (`services/api.ts`) | Unified async service facade delegating to `staticStore` (`services/storage/staticStore.ts`) and `googleSheetsService` (`services/integrations/googleSheetsService.ts`). |
| **`staticStore.ts`** (`services/storage/staticStore.ts`) | Manages local exam/session/paper state in `localStorage`, creates branched Examination Sessions (`Slot`), handles **Convert to Live Quiz**, **Sync from Master**, and coordinates deletion cascades. |
| **`googleSheetsService.ts`** (`services/integrations/googleSheetsService.ts`) | Resolves Department Result Spreadsheet configs, builds canonical sub-sheet tab names (`Title/Slot_YYYY-MM-DD_HHMM-HHMM_FacID`), parses CSV/Logbook/`Deletion_Log`, runs `saveExamPaperToDatabase` / `syncRoster`, parses `MCQstore` Drive Docs (`fetchExamConfigFromDrive`), and manages `deleteExamRecord`. |
| **`offlineExamBuilder.ts`** (`features/exam-builder/services/offlineExamBuilder.ts`, encryption in `exam-runner/src/security/examPackageSecurity.ts`) | Normalizes question diagrams to compressed Base64 Data URIs, builds `OfflineExamBundlePayload`, encrypts payloads across up to 3 cryptographic layers (Stage 1 Time Lock -> Stage 2 Server GPS Envelope -> Stage 3 PBKDF2 Passcode Envelope), and routes output to either Standard Exam or Live Quiz HTML generation. |
| **`offlineExamTemplate.ts`** (`exam-runner/templates/offlineExamTemplate.ts`) | Standalone **Standard Examination HTML** runtime (`*-exam.html`): offline roster validation with canonical HTML roster name precedence, 1s `localStorage` + 2s `IndexedDB` crash recovery gated by valid live schedule window, 2-warning / 8s fullscreen proctoring, end-of-session `beforeunload` + `2s` wait-for-internet sync lock, JSON receipt export, and post-submit shared-PC DOM sealing. |
| **`liveQuizHtmlEngine.ts`** (`features/live-quizzes/services/liveQuizHtmlEngine.ts`) | Standalone **Live Quiz HTML** runtime (`*-live-quiz.html`): offline-safe roster entry with HTML roster name precedence, zero duplicate rejection on reopen/continue, `resolveMarkedDbRow` (`dbLocation.rowNumber`) + `targetRowNumber` payload tagging, **1-second live Google Sheet updates** while online + 2s offline reconnect/flush loop, 1s `localStorage` + 2s `IndexedDB` crash recovery within valid schedule window, 2-warning / 8s fullscreen proctoring, and mandatory end-of-quiz wait-for-internet sync lock. |
| **`documentQuestionParser.ts`** (`features/question-bank/parsers/documentQuestionParser.ts`) | Extracts questions, all 5 question types, `[CORRECT]` flags, marks, negative marks, explanations, rubrics, and embedded diagram images from `.pdf` (`pdfjs-dist`), `.docx` (`jszip`), `.doc`, and text files. |
| **`evaluationEngine.ts`** | Client-side subset-aware auto-grader, manual evaluation reconciler, question analytics aggregator, and CSV builder. |
| **`exportBundle.ts`** (`features/exam-builder/services/exportBundle.ts`) | Exports printable Paper HTML, Exam JSON backups, Student Receipt JSON, and 2-tab Clan-enabled `.xlsx` workbooks (`Summary Results` + `Question Analytics`). |
| **`authSession.ts`** (`features/authentication/services/authSession.ts`) | Manages Faculty CSV & Super Admin PBKDF2 login and 30-minute rolling session persistence across `localStorage`, `Cache Storage`, `BroadcastChannel`, and `#tiq_auth=` new-tab handoffs. |
| **`appearanceSettings.tsx`** | React context persisting Light/Dark mode, wave preset, animation speed, wallpaper intensity, and glass blur. |

---

## 🛠️ Local Development & Verification

All commands run from the repository root (`/package.json` targets `vite.config.ts` with `root: "frontend"`):

```bash
# Install dependencies
npm install

# Start frontend dev server on port 3000
npm run dev

# Strict TypeScript check
npm run lint

# Build production static bundle into dist/
npm run build

# Preview compiled production bundle
npm run preview
```

### Important Development Notes
* **Template Escaping:** `offlineExamTemplate.ts` contains a serialized JavaScript bundle string; after any edit to `offlineExamTemplate.ts` or `liveQuizHtmlEngine.ts`, verify generated HTML `<script>` blocks parse cleanly using Node's `vm.Script`.
* **Zero API Secrets:** No private API keys or server secrets belong in frontend code. Any institutional script endpoints live in `googleSheetsService.ts` / Console settings.
