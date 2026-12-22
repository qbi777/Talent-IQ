# Database documentation

Documentation for the Google Sheets / Google Drive data model used by Talent-IQ.
There is no relational database: Google Workspace is the system of record and browser
storage is the working/session layer. Start with `documentation/data-flow.md`.

- `schemas/` — per-structure schema documentation
  - [`schemas/exam-logbook.md`](schemas/exam-logbook.md) — 29-column master logbook
  - [`schemas/deletion-log.md`](schemas/deletion-log.md) — 16-column deletion audit
  - [`schemas/department-result-tab.md`](schemas/department-result-tab.md) — canonical per-session result tab + `Live Status` lifecycle
  - [`schemas/faculty-directory.md`](schemas/faculty-directory.md) — login CSV fields and usage
- `documentation/` — architecture and storage references
  - [`documentation/data-flow.md`](documentation/data-flow.md) — preparation sync, backend, generation, runner execution, API actions
  - [`documentation/browser-storage.md`](documentation/browser-storage.md) — localStorage / IndexedDB / Cache Storage / service-worker / Apps Script runtime identifiers
- `changes/` — baseline and future schema change records
  - [`changes/baseline-dynamic-19.md`](changes/baseline-dynamic-19.md) — audited `dynamic-19` baseline (documentation only, not a migration)

> The backend deployment guide remains authoritative for operators: see [`../apps-script/README.md`](../apps-script/README.md). Platform behaviour rules: see [`../RULES.md`](../RULES.md).
