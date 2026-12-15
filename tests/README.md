# Automated Test Suite (`tests/`)

Node.js built-in test runner (`node --test "tests/**/*.test.mjs"`, invoked via `npm test`) verifying cryptography, template integrity, HTML generation, Apps Script schema contracts, and core grading logic.

## Subfolders

* **`unit/`** — Pure unit tests for `@talent-iq/core` grading & mark calculation.
* **`integration/`** — End-to-end checks for 3-stage HTML encryption, standalone bundle generation, Apps Script schema alignment, and `offlineExamTemplate.ts` SHA-256 integrity.
* **`helpers/`** — Shared test harnesses, fixture bundle builders, and Stage 1/2/3 decryptors.
