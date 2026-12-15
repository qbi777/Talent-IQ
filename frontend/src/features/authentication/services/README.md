# Authentication Services (`frontend/src/features/authentication/services/`)

Client session persistence and cross-tab authentication handoff helpers.

## Files

* **`authSession.ts`** — Sustains authenticated sessions for a rolling **30-minute** TTL across `localStorage`, `Cache Storage`, `BroadcastChannel`, and `#tiq_auth=` URL fragments when launching New Tab student profile views.
