# Integration Tests (`tests/integration/`)

Integration tests guarding cryptographic round-trips, standalone HTML assembly, and backend/template contracts.

## Files

* **`exam-package-crypto.test.mjs`** — Verifies Stage 1 open/time-locked, Stage 2 geofence, and Stage 3 passcode encryption & decryption round-trips.
* **`generation-smoke.test.mjs`** — Verifies standard exam and live quiz HTML assembly, master payload recovery, and string pool scrubbing.
* **`schema-guards.test.mjs`** — Guards `Exam_Logbook` (29 cols), `Deletion_Log` (16 cols), `buildCanonicalHeaders`, and frontend/backend ID parity.
* **`template-integrity.test.mjs`** — Guards `offlineExamTemplate.ts` file/segment SHA-256 hashes and 656-entry pool integrity.
