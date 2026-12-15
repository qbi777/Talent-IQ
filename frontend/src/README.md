# Frontend Source Root (`frontend/src/`)

Source root for the Talent-IQ React + TypeScript SPA.

## Files & Subfolders

* **`index.css`** — Global Tailwind CSS v4 styles, glass theme tokens, light/dark overrides, and ambient wave animations.
* **`types.ts`** — Compatibility shim re-exporting core domain types from `@talent-iq/core`.
* **`app/`** — Application entry point (`main.tsx`), root shell (`App.tsx`), routing (`routes.tsx`), and context providers (`providers/`).
* **`components/`** — Top-level landing, LENS 3D showcase, and Paper Story views.
* **`features/`** — Feature-first domain modules (exam authoring, live quizzes, analytics, administration, results, students, authentication).
* **`services/`** — Unified API facade, Google Sheets/Drive integration, local storage engine, and appearance context.
* **`shared/`** — Cross-feature reusable components, charts, modals, and download utilities.
* **`assets/`** — Bundled wallpapers and visual textures.
