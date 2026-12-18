# Public Static Assets & PWA Shell (`public/`)

Static files copied directly into the Vite build root (`dist/`) and served at `/`.

## Files & Subfolders

* **`icon.svg`** — Talent-IQ vector brand icon used by the HTML favicon, header, README, and PWA manifest.
* **`manifest.json`** — Web App Manifest configuring standalone PWA installation metadata and icons.
* **`sw.js`** — Network-first static service worker (`talent-iq-static-v2`) with safe Promise-chained offline navigation fallback (`/` -> `/index.html`).
* **`assets/`** — Static media and sample documents bundled under `/assets/*`.
