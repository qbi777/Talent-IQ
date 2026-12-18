# Frontend Services (`frontend/src/services/`)

Client service layer coordinating local state, Google Workspace integration, evaluation, and appearance preferences.

## Files & Subfolders

* **`api.ts`** — Unified async service facade exposing `adminApi` and `studentApi` over local persistence and Google Sheets/Drive helpers.
* **`appearanceSettings.tsx`** — React context managing Light/Dark mode, wave animation speed, wallpaper opacity, and glass blur persisted in `localStorage`.
* **`evaluationEngine.ts`** — Compatibility shim re-exporting grading, statistics, and CSV builders from `@talent-iq/core`.
* **`integrations/`** — Google Sheets, Google Docs, and Google Drive (`MCQstore`) HTTP/JSONP sync adapter.
* **`storage/`** — Local exam/session/submission store, slot/quiz branching, and Drive hydration manager.
