# Application Shell & Bootstrap (`frontend/src/app/`)

Bootstraps the React DOM root, registers the PWA service worker, configures SPA routing, and wraps global appearance providers.

## Files & Subfolders

* **`main.tsx`** — React 19 entry point mounting `<App />` and registering `/sw.js`.
* **`App.tsx`** — Root layout wrapper rendering `AppearanceProvider`, `AppleAmbientBackdrop`, and `AppRoutes`.
* **`routes.tsx`** — Client route handler switching between the public landing portal (`HomePage`), Faculty Console (`AdminLoginView` / `AdminDashboard`), and exam links (`StudentPortal`).
* **`providers/`** — Top-level React context providers.
