# Analytics Exporters (`frontend/src/features/analytics/exporters/`)

Report exporters converting live dashboard metrics and SVG visualizations into printable PDFs.

## Files

* **`dashboardPdfExporter.ts`** — Uses `jsPDF` + `jspdf-autotable` to generate clean light-contrast PDF reports tailored separately for Overall, Student Wise, and Session views.
