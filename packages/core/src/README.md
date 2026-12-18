# Core Package Source (`packages/core/src/`)

Entry point and shared source modules for `@talent-iq/core`.

## Structure

* **`index.ts`** — Public barrel exporting shared domain types, grading functions, and mark calculation helpers.
* **`grading/`** — Deterministic auto-grading, manual grade application, statistics aggregation, CSV serialization, and mark calculation.
* **`types/`** — Canonical TypeScript interfaces for exams, questions, students, submissions, and logbook records.
