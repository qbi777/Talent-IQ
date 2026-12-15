# Results Exporters (`frontend/src/features/results/exporters/`)

Structured Excel `.xlsx` workbook generator for faculty result distribution.

## Files

* **`resultsWorkbookExporter.ts`** — Builds 2-tab Clan-enabled `.xlsx` workbooks (`Summary Results` + `Question Analytics`) using `getSubmissionAnswerForQuestion` and `Not Served` / `N/A` `randomQuestionLimit` parity matching `EvaluationEngine.buildCsvContent`.
