# `@talent-iq/core`

Shared TypeScript logic intended for reuse by the frontend and the standalone exam runner.

- `src/types/` — shared domain types (question, exam, student, submission, logbook)
- `src/grading/` — evaluation engine and mark calculation
- `src/schemas/` — does not exist yet; reserved for shared validation schemas if/when they are extracted

The existing frontend keeps its import paths unchanged through the compatibility
shims `frontend/src/types.ts` and `frontend/src/services/evaluationEngine.ts`,
which re-export from this package.
