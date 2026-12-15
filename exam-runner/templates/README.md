# Exam Runner HTML Templates (`exam-runner/templates/`)

Serialized standalone HTML/JS runtime template segments used to compile standard Examination HTML files (`*-exam.html`).

## Files

* **`offlineExamTemplate.ts`** — Exports the four ordered template segments (`OFFLINE_TEMPLATE_HEAD`, `OFFLINE_TEMPLATE_BODY_BEFORE_POOL`, `OFFLINE_TEMPLATE_DEFAULT_POOL_B64`, `OFFLINE_TEMPLATE_AFTER_POOL`) interleaved by `offlineExamBuilder.ts` with runtime tokens, encrypted master bundles, and scrubbed string pools. Supports all 5 question types, `negativeMarks`, `1s` `localStorage` / `2s` `IndexedDB` crash recovery, fullscreen proctoring, `beforeunload` sync locks, shared-PC DOM sealing, and receipt JSON export.
* Protected by SHA-256 integrity verification in [`../../tests/integration/template-integrity.test.mjs`](../../tests/integration/template-integrity.test.mjs).
