# Talent-IQ — Full-Stack Examination & Assessment Platform

**Talent-IQ** is an end-to-end online examination, AI question authoring, automated/manual evaluation, and **Google Workspace (Drive, Docs & Sheets)** assessment platform.

A **Super Admin** signs in with Google to create multi-format and AI-generated question papers, archive every exam bundle directly into their own Google Drive, publish zero-login student links, collect timed candidate responses with auto-save and per-question time tracking, evaluate descriptive answers, export CSV reports, and synchronize complete results and analytics into per-exam Google Spreadsheets.

---

## Table of Contents

1. [High-Level Workflow](#high-level-workflow)
2. [Tech Stack & Installed Packages](#tech-stack--installed-packages)
3. [Project Structure (`frontend/` & `backend/`)](#project-structure-frontend--backend)
4. [Complete Feature Guide & How Everything Works](#complete-feature-guide--how-everything-works)
   - [1. Public Home Page & Open Exam Launcher](#1-public-home-page--open-exam-launcher-)
   - [2. Super Admin Authentication & Security Model](#2-super-admin-authentication--security-model-admin)
   - [3. Super Admin Dashboard](#3-super-admin-dashboard)
   - [4. Multi-Format Question Editor & Image Uploads](#4-multi-format-question-editor--image-uploads)
   - [5. Server-Side Gemini AI Question Generator](#5-server-side-gemini-ai-question-generator)
   - [6. Google Drive, Docs & Sheets Ownership Engine](#6-google-drive-docs--sheets-ownership-engine)
   - [7. Publishing & Zero-Login Student Examination Portal](#7-publishing--zero-login-student-examination-portal-examslug)
   - [8. Automated & Manual Evaluation Engine](#8-automated--manual-evaluation-engine)
   - [9. Results & Analytics Dashboard + CSV Export](#9-results--analytics-dashboard--csv-export)
   - [10. Apple-Inspired UI & Moving Ambient Backdrop](#10-apple-inspired-ui--moving-ambient-backdrop)
5. [Data Persistence & Storage Layout (`data/`)](#data-persistence--storage-layout-data)
6. [Prerequisites & Setup Instructions](#prerequisites--setup-instructions)
7. [Running, Linting, Building & Production Deployment](#running-linting-building--production-deployment)
8. [Complete Backend REST API Reference](#complete-backend-rest-api-reference)
9. [Troubleshooting & Operational Notes](#troubleshooting--operational-notes)

---

## High-Level Workflow

```text
Super Admin Signs In (Google Auth + Drive/Sheets OAuth)
   │
   ▼
Create Exam & Questions (Manual Multi-Format + Image Upload + Gemini AI Generator)
   │
   ▼
Save Bundle to Google Drive
   ├── Creates /Talent-IQ Examinations/<Exam Title> (<slug>)/
   ├── Uploads Question Images to /Question Images/
   ├── Saves JSON Question Paper + Formatted Google Doc (with Answer Key)
   └── Creates Per-Exam Google Spreadsheet ("Results - <Exam Title>")
   │
   ▼
Publish Exam ("Open") ──► Generates Unique Share Link (/exam/<slug>)
   │
   ▼
Student Opens Link (No Login Required)
   ├── Enters Full Name + Register Number
   ├── Takes Timed Test (Palette, Flags, Image Zoom, Auto-Save, Per-Question Timing)
   └── Submits (Manual or Automatic on Timer Expiry)
   │
   ▼
Automated Objective Evaluation + Manual Descriptive Grading
   │
   ▼
Results Dashboard · CSV Download · One-Click Google Sheets Sync
   ├── "Summary Results" tab (all student attempts + question-by-question columns)
   └── "Question Analytics" tab (average marks, accuracy %, avg time spent)
```

---

## Tech Stack & Installed Packages

### Frontend
| Technology | Version | Role |
|---|---|---|
| **React** & **React DOM** | `19.0.1` | Component UI rendering & state management |
| **TypeScript** | `7.0.2` | Strict static typing across frontend and backend |
| **Vite** | `8.3.0` | Dev middleware bundler & production asset compiler (`vite.config.ts`) |
| **@vitejs/plugin-react** | `6.1.1` | React JSX transform & Vite integration |
| **Tailwind CSS** & **@tailwindcss/vite** | `4.3.3` | Utility styling (`@import "tailwindcss";`) & responsive layout |
| **Lucide React** | `0.546.0` | Crisp UI vector icons |
| **Motion** | `12.23.24` | Animation library installed alongside custom CSS transitions |
| **Firebase Web SDK (`firebase`)** | `13.4.0` | Google Sign-In popup auth & Drive/Sheets OAuth access token acquisition |
| **Google Fonts** | Webfonts | `Plus Jakarta Sans` (display), `DM Sans` (body), `JetBrains Mono` (code/timers/stats) |

### Backend & Tooling
| Technology | Version | Role |
|---|---|---|
| **Node.js** | `>= 20` | JavaScript/TypeScript server runtime |
| **Express** | `4.21.2` | REST API server, static upload serving & production SPA fallback (`backend/server.ts`) |
| **tsx** | `4.21.0` | Direct TypeScript execution for `backend/server.ts` in development |
| **@google/genai** | `3.4.0` | Server-side Gemini AI SDK (`gemini-4-hydrogen`) for structured question generation |
| **dotenv** | `17.2.3` | Environment variable loading (`GEMINI_API_KEY`, `APP_URL`) |
| **Google Identity Toolkit REST API** | v1 | Server-side verification of Firebase `X-Admin-Id-Token` headers |
| **Google Drive API v3 & Sheets API v4** | v3 / v4 | Direct browser-to-Google Workspace REST calls using the Super Admin's OAuth token |
| **esbuild / autoprefixer** | `0.25.0` / `10.4.21` | Build tooling & CSS vendor prefixing |

---

## Project Structure (`frontend/` & `backend/`)

```text
.
├── backend/
│   ├── server.ts                          # Express server (port 3000), Auth middleware, Gemini AI,
│   │                                      # Evaluation engine, CSV export, Vite dev middleware & prod static host
│   └── types.ts                           # Backend TypeScript domain models (Exam, Question, Submission, Stats)
│
├── frontend/
│   ├── index.html                         # HTML shell & Google Fonts links
│   └── src/
│       ├── main.tsx                       # React root mount
│       ├── App.tsx                        # Client router (/, /admin, /exam/:slug, ?exam=:slug) & auth state
│       ├── index.css                      # Tailwind CSS v4, Apple glass/card/segmented classes & drift keyframes
│       ├── types.ts                       # Frontend TypeScript interfaces (Exam, PublicExam, Submission, etc.)
│       ├── assets/
│       │   └── images/                    # Bundled studio & student portal photography assets
│       ├── components/
│       │   ├── HomePage.tsx               # Public landing page, live metrics, format explorer & exam launcher
│       │   ├── AdminLoginView.tsx         # Super Admin Google Sign-In landing experience
│       │   ├── AdminDashboard.tsx         # Exam list, status filters, search, quick Drive sync & delete controls
│       │   ├── ExamEditor.tsx             # Full exam settings, multi-format question builder & publishing
│       │   ├── AIQuestionModal.tsx        # Gemini AI question generation & selective preview modal
│       │   ├── ResultsDashboard.tsx       # KPIs, score distribution, question analytics, manual grading & Sheets sync
│       │   ├── StudentPortal.tsx          # Zero-login registration, timed test runner, palette & confirmation receipt
│       │   ├── AppleAmbientBackdrop.tsx   # Global fixed z-0 moving liquid-glass background layer
│       │   ├── ConfirmModal.tsx           # Accessible custom confirmation modal (replaces native browser alerts)
│       │   └── GoogleSignInButton.tsx     # Apple-proportioned official Google Sign-In button
│       └── services/
│           ├── api.ts                     # Typed fetch wrapper for public & authenticated admin /api/* endpoints
│           ├── firebaseAuth.ts            # Firebase Auth popup flow + in-memory OAuth token store
│           └── googleWorkspace.ts         # Google Drive folders/docs/images & Google Sheets v4 sync engine
│
├── public/
│   └── assets/aistudio/                   # Static files served directly at /assets/aistudio/...
│       └── image_c13a2283.png             # Uploaded 3D liquid-glass curve used in AppleAmbientBackdrop
│
├── data/                                  # Auto-created runtime persistence folder
│   ├── store.json                         # Atomic JSON store containing exams[] and submissions[]
│   └── uploads/                           # Uploaded question diagram files served at /api/uploads/<uuid>.<ext>
│
├── dist/                                  # Production client build output (generated by `npm run build`)
├── firebase-applet-config.json            # Firebase Web SDK configuration
├── metadata.json                          # AI Studio app metadata & server-side Gemini capability flag
├── package.json                           # Project scripts (`dev`, `build`, `start`, `lint`) & dependencies
├── tsconfig.json                          # TypeScript config (`@/*` mapped to `./frontend/*`)
├── vite.config.ts                         # Vite config (`root: frontend/`, `publicDir: public/`, `outDir: dist/`)
├── .env.example                           # Environment variable template (`GEMINI_API_KEY`, `APP_URL`)
└── README.md                              # Complete application documentation
```

---

## Complete Feature Guide & How Everything Works

### 1. Public Home Page & Open Exam Launcher (`/`)
Handled by `HomePage.tsx` and backed by `GET /api/public/overview`:
- **Live Quantitative Overview**: Displays live platform counts (`Open Exams`, `Total Papers`, and `Submitted Attempts`) fetched directly from `data/store.json`.
- **Interactive Question Format Explorer**: Lets instructors and students inspect examples of all 6 supported authoring modes (`Single Choice`, `Multiple Choice`, `True / False`, `Short Answer`, `Descriptive`, and `Image-Based`) along with scoring and rubric rules.
- **Direct Student Exam Launcher**: Accepts either a raw exam slug (`os-f0e24f`), relative path (`/exam/os-f0e24f`), query param (`?exam=os-f0e24f`), or full shared URL (`https://.../exam/os-f0e24f`), parses the slug cleanly via `extractSlugFromInput`, and navigates straight into the Student Examination Portal.
- **Open Examinations Directory**: Lists all currently `"open"` exams with subject, question count, total marks, duration, exam code, and a one-click **Start Exam** button.

---

### 2. Super Admin Authentication & Security Model (`/admin`)
Handled by `firebaseAuth.ts`, `AdminLoginView.tsx`, and `requireSuperAdmin` in `backend/server.ts`:
- **Only the Super Admin logs in**: Students never create accounts or sign in.
- **Google Sign-In + Workspace Scopes**:
  - Uses Firebase Authentication (`signInWithPopup`) with `GoogleAuthProvider`.
  - Requests two Google Workspace scopes explicitly:
    - `https://www.googleapis.com/auth/drive.file`
    - `https://www.googleapis.com/auth/spreadsheets`
  - Uses `prompt: 'select_account consent'` so the Super Admin chooses the exact Google account whose Drive & Sheets should store the exam papers and mark ledgers.
- **Token Handling & Privacy Boundaries**:
  - **OAuth Access Token**: Kept strictly **in memory** inside `frontend/src/services/firebaseAuth.ts` (`cachedAccessToken`). It is **never** written to `localStorage` or `sessionStorage`. If a page refresh clears memory, the UI shows a `Reconnect Google Drive` action or automatically prompts via popup synchronously when a Drive/Sheets action is triggered.
  - **Backend Verification**: Every `/api/admin/*` and `/api/ai/*` request attaches the user's current Firebase ID Token in the `X-Admin-Id-Token` header.
  - **Server-Side Identity Lookup**: `requireSuperAdmin` in `backend/server.ts` verifies the ID token directly with Google Identity Toolkit (`https://identitytoolkit.googleapis.com/v1/accounts:lookup`) using the `apiKey` in `firebase-applet-config.json`, caching verified tokens in memory for 5 minutes.

---

### 3. Super Admin Dashboard
Handled by `AdminDashboard.tsx`:
- **Top Metrics Summary**: Displays total exams, currently open exams, submitted attempts, and pending manual reviews.
- **Search & Segmented Filtering**: Filter exams instantly by status (`All`, `Open`, `Draft`, `Closed`) or search across exam title, subject, and slug.
- **Per-Exam Quick Actions**:
  - **Open / Close** examination toggle (`PATCH /api/admin/exams/:id/status`).
  - **Copy Link** copies `${window.location.origin}/exam/<slug>` directly to the clipboard.
  - **Save to Google Drive / Sync Sheets**: Runs `saveExamBundleToDriveAndSheets` and, if submissions exist, immediately runs `syncResultsToGoogleSheets` and marks submissions synced.
  - **Direct Drive / Sheet Links**: Opens the archived Google Drive exam folder or linked Google Spreadsheet in a new tab.
  - **Edit Paper** opens `ExamEditor`, **View Results** opens `ResultsDashboard`, and **Delete** opens `ConfirmModal` (with an optional checkbox to also move the exam's Google Drive folder to Google Drive Trash).

---

### 4. Multi-Format Question Editor & Image Uploads
Handled by `ExamEditor.tsx`:
- **Exam Configuration Settings**:
  - Title, Subject, Description, Candidate Instructions
  - Duration (minutes, min 1)
  - Passing Percentage (0–100%)
  - `showResultToStudent` toggle (controls whether students see their score/pass outcome immediately upon submission or only a confirmation receipt)
  - `shuffleQuestions` option
- **Supported Question Formats**:
  1. **Single Choice (`single_choice`)**: Multiple options (default 4, dynamically add/remove), exactly 1 correct option selected.
  2. **Multiple Choice (`multiple_choice`)**: Multiple options, 1 or more correct options selected via checkboxes.
  3. **True / False (`true_false`)**: Fixed `True` / `False` options with single correct selection.
  4. **Short Answer (`short_answer`)**: Free-text candidate input; supports an optional `correctTextAnswer` for automatic case-insensitive exact-match grading plus a `gradingRubric` for manual review.
  5. **Descriptive (`descriptive`)**: Long-form multi-line essay answer; evaluated manually by the Super Admin against a `gradingRubric`.
  6. **Image-Based Questions**: Any question type supports uploading an image/diagram (PNG, JPEG, WebP, GIF, SVG up to **10 MB**).
     - `ExamEditor` converts the file to base64 and sends it to `POST /api/admin/uploads`.
     - `backend/server.ts` writes the binary file with a UUID filename into `data/uploads/` and returns `/api/uploads/<uuid>.<ext>`.
     - When saved to Google Drive, the image is also uploaded into the exam's `Question Images` Drive folder.
- **Scoring & Explanations**: Each question defines positive `marks`, optional `negativeMarks` (applied when an objective question is answered incorrectly), and an `explanation` archived in the Drive paper and available during review. Questions can be reordered up/down, switched between types cleanly, or deleted.

---

### 5. Server-Side Gemini AI Question Generator
Handled by `AIQuestionModal.tsx` and `POST /api/ai/generate-questions` in `backend/server.ts`:
- **Security**: `GEMINI_API_KEY` stays strictly on the server inside `process.env.GEMINI_API_KEY`—the frontend never sees or handles the Gemini API key.
- **Prompt & Structured Schema Output**:
  - Inputs: `topic`, `difficulty` (`Foundational`, `Intermediate`, `Advanced`), `count` (`1–15`), `questionTypes` (any combination of `single_choice`, `multiple_choice`, `true_false`, `short_answer`, `descriptive`), `marksPerQuestion`, `negativeMarks`, and optional `contextMaterial` (up to 6,000 characters of notes/syllabus text).
  - Calls `ai.models.generateContent` using **`gemini-4-hydrogen`** with `responseMimeType: 'application/json'` and a strict `Type.ARRAY` `responseSchema`.
  - Server normalizes all option IDs (`crypto.randomUUID()`), maps `correctOptionIndices` to `correctOptionIds`, enforces rules for True/False and Short/Descriptive items, and returns ready-to-insert `Question[]` objects.
- **Selective Insertion**: The Super Admin previews all generated questions, checks/unchecks individual items, and inserts only selected questions into the active exam.

---

### 6. Google Drive, Docs & Sheets Ownership Engine
Handled by `frontend/src/services/googleWorkspace.ts`:
- **Folder Hierarchy Created Automatically in Super Admin's Google Drive**:
  ```text
  My Drive/
  └── Talent-IQ Examinations/
      └── <Exam Title> (<slug>)/
          ├── Question Images/
          │   └── <uploaded diagram files>
          ├── Question Paper - <Exam Title>.json      (Full structured exam JSON backup)
          ├── Question Paper - <Exam Title>           (Formatted Google Doc w/ answer keys & explanations)
          └── Results - <Exam Title>                  (Google Spreadsheet with 2 tabs)
  ```
- **Idempotent Upsert & Existence Checks**: Before reusing stored Drive/Sheet IDs (`driveRootFolderId`, `driveExamFolderId`, `drivePaperJsonFileId`, `drivePaperDocFileId`, `spreadsheetId`), `googleWorkspace.ts` verifies with Drive v3 (`fields=id,trashed`) that the file still exists and wasn't manually deleted/trashed—recreating cleanly if missing.
- **Auto-Archive on First Publish**: Switching a draft exam to `open` automatically archives the bundle to Drive & creates its spreadsheet if not yet linked.
- **Google Doc Generation**: Converts formatted HTML (exam header, instructions, numbered questions, `[Correct]` tags, rubrics, and explanations) into a native Google Docs file (`application/vnd.google-apps.document`) via multipart upload (`POST` on create, `PATCH` on update).
- **Google Sheets Structure (`Results - <Exam Title>`)**:
  - **`Summary Results`** tab (row 1 frozen):
    `Submission ID`, `Student Name`, `Register Number`, `Start Time`, `Submission Time`, `Total Duration (s)`, `Total Marks Obtained`, `Max Marks`, `Percentage (%)`, `Outcome`, `Evaluation Status`, followed by 4 columns per question: `Q# Student Answer`, `Q# Correct Answer`, `Q# Marks Obtained`, `Q# Time Spent (s)`.
  - **`Question Analytics`** tab (row 1 frozen):
    `Question #`, `Type`, `Question Prompt`, `Max Marks`, `Average Marks`, `Accuracy (%)`, `Avg Time Spent (s)`, `Attempts`.
  - Sync clears and rewrites both tabs cleanly (`valueInputOption=USER_ENTERED`) after verifying spreadsheet tab metadata, then records `syncedToSheet: true` and `sheetsLastSyncedAt` via `POST /api/admin/exams/:id/mark-synced`.

---

### 7. Publishing & Zero-Login Student Examination Portal (`/exam/:slug`)
Handled by `StudentPortal.tsx` and `/api/public/*` routes in `backend/server.ts`:
- **Shareable Links**: Each exam receives a unique slug (`slugify(title)` + 6-character random hex suffix) accessible at `/exam/<slug>` or `/?exam=<slug>`.
- **Zero-Login Entry & Duplicate Prevention**:
  - Students see exam title, subject, duration, question count, total marks, and instructions.
  - Entering **Full Name** and **Register Number** calls `POST /api/public/exams/:slug/start`.
  - If the exam is `draft` or `closed`, access is rejected (`HTTP 403`).
  - If that Register Number has already **submitted** the exam (case-insensitive), `HTTP 409` prevents duplicate retakes.
  - If that Register Number has an **in-progress** attempt—or `sessionStorage` retains `talent_iq_attempt_<slug>` across a browser refresh—the candidate resumes seamlessly with all saved answers and remaining server-calculated clock time intact.
- **Answer Key Stripping**: `toPublicExam` removes `correctOptionIds`, `correctTextAnswer`, `gradingRubric`, `explanation`, and Drive metadata before delivering questions to the student browser.
- **Live Timed Test Runner**:
  - **1-Second Countdown & Per-Question Timer**: Computes remaining time from `startedAt` + `durationMinutes`, turns warning color under 5 minutes / critical under 1 minute, and increments `timeSpentSeconds` on the currently viewed question every second.
  - **Question Palette & Flagging**: Sidebar navigator shows total/answered/flagged counts and color-coded status buttons for jumping to any question immediately.
  - **Image Lightbox**: Image-based questions support one-click full-screen zoom (`Maximize2`).
  - **Auto-Save**: Runs automatically every **10 seconds** in the background AND triggers immediately whenever navigating between questions (`PATCH /api/public/submissions/:submissionId/autosave`).
  - **Auto-Submit & Confirmation Receipt**: Automatically submits via `POST /api/public/submissions/:submissionId/submit` if the timer hits `00:00`, or when the student confirms in `ConfirmModal`. Displays start/submission times, total duration, answered count, and—if `showResultToStudent` is enabled—final marks, percentage, and pass/review status.

---

### 8. Automated & Manual Evaluation Engine
Handled by `evaluateSubmission` in `backend/server.ts` and `ResultsDashboard.tsx`:
- **Automatic Objective Grading**:
  - `single_choice`, `multiple_choice`, and `true_false`: Compares sorted deduplicated `selectedOptionIds` against sorted `correctOptionIds`.
    - Unanswered (`0` selected): `0` marks (`evaluationState: 'unanswered'`).
    - Exact match: `+question.marks` (`evaluationState: 'auto_correct'`).
    - Mismatch: `-Math.abs(question.negativeMarks || 0)` (`evaluationState: 'auto_incorrect'`).
  - `short_answer`: If `correctTextAnswer` is set and matches the trimmed student answer case-insensitively, awards full `+question.marks` (`auto_correct`); otherwise flags `pending_manual`.
  - `descriptive`: Empty answers receive `0` (`unanswered`); non-empty answers enter `pending_manual`.
- **Manual Grading (`PATCH /api/admin/submissions/:submissionId/evaluate`)**:
  - Super Admin opens any student submission in `ResultsDashboard`, reviews the student answer alongside the question prompt, reference key/rubric, and time spent on that question.
  - Enters marks (clamped between `-negativeMarks` and `+marks`) and optional `evaluatorNote`.
  - Backend recalculates `totalMarksObtained`, `percentage`, `passed` (`percentage >= exam.passingPercentage`), updates `evaluationStatus` to `'evaluated'` once no pending manual items remain, resets `syncedToSheet: false` so outdated Sheet rows are flagged for re-sync, and returns updated exam statistics.

---

### 9. Results & Analytics Dashboard + CSV Export
Handled by `ResultsDashboard.tsx` and `computeStatistics` in `backend/server.ts`:
- **Exam Statistics Cards**: Submitted count, Pending Manual count, Average Marks & Percentage, Pass Rate (`%`), Highest/Lowest Score, and Average Completion Duration.
- **Score Distribution Histogram**: Groups submitted attempts across four percentage bands: `0–24%`, `25–49%`, `50–74%`, and `75–100%`.
- **Question-Wise Performance Table**: Shows question order, type, prompt preview, attempt count, average marks vs. max marks, accuracy `%`, and average seconds spent per question.
- **Search, Filter & Review Drawer**: Search students by name or register number, filter by `All` / `Pending Manual` / `Evaluated`, inspect every question's answer and timing, and grade manually.
- **CSV Export (`GET /api/admin/exams/:id/export-csv`)**: Streams a clean RFC-4180 escaped `<slug>-results.csv` download (with `X-Admin-Id-Token` auth via `adminApi.downloadCsv`) containing summary metadata and 4 columns per question matching the Google Sheet layout.

---

### 10. Apple-Inspired UI & Moving Ambient Backdrop
Handled by `frontend/src/index.css` and `frontend/src/components/AppleAmbientBackdrop.tsx`:
- **Ambient Liquid-Glass Backdrop**: Fixed `z-0` background rendering `/assets/aistudio/image_c13a2283.png` with slow `.wallpaper-drift` animation (`ambientWallpaperDrift`, 26.5s alternate cycle) beneath a balanced pearlescent radial veil for dark-ink readability (`#1D1D1F` / `#6E6E73`), honoring `@media (prefers-reduced-motion: reduce)`.
- **Translucent Glass & Surface Hierarchy**:
  - `.apple-glass`: Frosted sticky top bars (`rgba(255, 255, 255, 0.78)` + `backdrop-filter: blur(22px) saturate(180%)`).
  - `.apple-card` / `.apple-card-static`: Elevated floating white rounded cards (`border-radius: 22px`) hovering cleanly over the drifting backdrop.
  - `.apple-btn-primary` (`#0071E3`), `.apple-btn-secondary`, `.apple-segmented-container`, `.apple-segmented-item-active`, `.tabular-nums`, and sleek custom scrollbars.

---

## Data Persistence & Storage Layout (`data/`)

All application state persists locally inside `/data` (created automatically at server startup via `ensureDirectories()`):

- **`data/store.json`**: Written atomically using a temporary UUID file (`store.json.<uuid>.tmp`) + `fs.renameSync` to prevent file corruption on concurrent saves. Contains:
  - `exams: Exam[]` — Full exam definitions, questions, answer keys, rubrics, status, and Google Drive/Sheets IDs & timestamps.
  - `submissions: Submission[]` — Candidate registration details, `in_progress` and `submitted` sessions, per-question responses (`selectedOptionIds`, `textAnswer`, `timeSpentSeconds`, `flagged`, `marksAwarded`, `evaluationState`, `evaluatorNote`), totals, and `syncedToSheet` flags.
- **`data/uploads/`**: Binary image files uploaded for image-based questions, served publicly at `/api/uploads/<uuid>.<ext>`.

---

## Prerequisites & Setup Instructions

### Prerequisites
- **Node.js `>= 20`** and **npm** (or **bun**)
- A **Gemini API Key** (`GEMINI_API_KEY`) for AI question generation
- A **Google Cloud / Firebase Project** with:
  1. **Firebase Authentication** enabled with the **Google** sign-in provider
  2. Authorized domains configured in Firebase Auth (`localhost`, plus your deployed app domain)
  3. **Google Drive API** and **Google Sheets API** enabled in Google Cloud Console
  4. OAuth consent screen configured for scopes:
     - `https://www.googleapis.com/auth/drive.file`
     - `https://www.googleapis.com/auth/spreadsheets`

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

Edit `.env`:
```env
GEMINI_API_KEY="your_gemini_api_key_here"
APP_URL="http://localhost:3000"
```

### Step 3: Verify Firebase Configuration
Ensure `firebase-applet-config.json` in the repository root matches your Firebase project:
```json
{
  "apiKey": "...",
  "authDomain": "...",
  "projectId": "...",
  "appId": "..."
}
```
> Both `frontend/src/services/firebaseAuth.ts` (client Google Sign-In) and `backend/server.ts` (server-side ID token verification via Google Identity Toolkit) read from this file.

---

## Running, Linting, Building & Production Deployment

| Command | Script | Description |
|---|---|---|
| `npm run dev` | `tsx backend/server.ts` | Starts Express API + Vite dev middleware on **`http://0.0.0.0:3000`** |
| `npm run lint` | `tsc --noEmit` | Runs full TypeScript type check across `frontend/`, `backend/`, and configs |
| `npm run build` | `vite build` | Bundles `frontend/` into `dist/` and copies `frontend/src/assets` to `dist/src/assets` |
| `npm start` | `NODE_ENV=production node backend/server.ts` | Runs production Express server serving pre-built `dist/` + `/api/*` routes on port **3000** |
| `npm run clean` | `rm -rf dist server.js` | Cleans build artifacts |

> **Note**: In AI Studio Build environments, `DISABLE_HMR=true` is respected automatically in `vite.config.ts`.

---

## Complete Backend REST API Reference

### Public Routes (No Authentication Required)
| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Health check returning `{ ok: true }` |
| `GET` | `/api/uploads/:file` | Static image serving for question diagrams |
| `GET` | `/api/public/overview` | Returns currently open exams (`openExams[]`) and aggregate stats (`totalExams`, `openExamCount`, `totalSubmissions`) |
| `GET` | `/api/public/exams/:slug` | Returns exam metadata and sanitized `PublicQuestion[]` (answer keys & rubrics stripped) |
| `POST` | `/api/public/exams/:slug/start` | Starts a new student session or resumes an existing `in_progress` session (`409` if register number already submitted; `403` if exam not open) |
| `GET` | `/api/public/submissions/:submissionId` | Fetches in-progress state for reload recovery or final confirmation receipt |
| `PATCH` | `/api/public/submissions/:submissionId/autosave` | Saves current answers, flags, and monotonic per-question `timeSpentSeconds` |
| `POST` | `/api/public/submissions/:submissionId/submit` | Finalizes submission, runs `evaluateSubmission`, and returns confirmation receipt (conditional scores via `showResultToStudent`) |

### Protected Super Admin Routes (`X-Admin-Id-Token` Required)
| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/admin/exams` | Lists all exams sorted by `updatedAt` with `submissionCount`, `pendingManualCount`, and `unsyncedCount` |
| `POST` | `/api/admin/exams` | Creates a new draft exam with auto-generated unique `slug` |
| `GET` | `/api/admin/exams/:id` | Fetches full exam including answer keys, explanations, rubrics, and Drive/Sheet IDs |
| `PUT` | `/api/admin/exams/:id` | Saves updated exam settings, questions, order, and computed `totalMarks` |
| `PATCH` | `/api/admin/exams/:id/status` | Updates status (`draft` \| `open` \| `closed`); enforces `questions.length > 0` before opening |
| `PATCH` | `/api/admin/exams/:id/workspace` | Persists Google Drive folder/file IDs, Doc URL, image Drive IDs, and Spreadsheet ID/URL |
| `DELETE` | `/api/admin/exams/:id` | Permanently deletes exam and all associated submissions from `data/store.json` |
| `POST` | `/api/admin/uploads` | Validates MIME & 10 MB limit and saves question image to `data/uploads/` |
| `POST` | `/api/ai/generate-questions` | Calls Gemini (`gemini-4-hydrogen`) server-side to generate structured multi-format questions |
| `GET` | `/api/admin/exams/:id/results` | Returns exam, all submitted `Submission[]`, and computed `ExamStatistics` |
| `PATCH` | `/api/admin/submissions/:submissionId/evaluate` | Applies manual marks & evaluator notes, recalculates score/percentage/pass status, marks `syncedToSheet: false` |
| `POST` | `/api/admin/exams/:id/mark-synced` | Marks submissions as synced to Google Sheets and records `sheetsLastSyncedAt` |
| `GET` | `/api/admin/exams/:id/export-csv` | Downloads complete student results and question-by-question answers/marks/times as CSV |

---

## Troubleshooting & Operational Notes

- **Google Drive / Sheets Permission Prompts or Expired Access Token**:
  - Because Google OAuth access tokens are stored strictly in memory for security (`firebaseAuth.ts`), refreshing `/admin` clears the Drive token while keeping Firebase Sign-In active. Simply click **Reconnect Google Drive** in the dashboard header (or any Drive/Sheets action button) to re-authorize via popup.
- **Popups Blocked During Google Sign-In or Drive Sync**:
  - Ensure popups are permitted for your app domain; `ExamEditor` and `AdminDashboard` always acquire the OAuth token synchronously at the start of button click handlers before async server calls to avoid browser popup blockers.
- **AI Question Generation Fails (`GEMINI_API_KEY` missing)**:
  - Verify `GEMINI_API_KEY` is configured in `.env` (or in your runtime environment secrets) and restart the server (`npm run dev`).
- **Student Cannot Open an Exam Link**:
  - Confirm the Super Admin has switched the exam status from **Draft** or **Closed** to **Open**, and verify the slug matches `/exam/<slug>`.
