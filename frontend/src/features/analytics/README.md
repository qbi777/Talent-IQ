# Academic Intelligence Analytics Feature (`frontend/src/features/analytics/`)

3-level analytical engine, interactive telemetry visuals, question breakdown panels, and multi-page PDF report generation.

## Subfolders

* **`components/`** — `AnalyticsDashboardSection.tsx` and `SessionQuestionBreakdownPanel.tsx`.
* **`engines/`** — Quantitative student intelligence, IQR, Pearson correlation, and Stress Management computation (`studentIntelligenceEngine.ts`).
* **`exporters/`** — Multi-page PDF report builder (`dashboardPdfExporter.ts`).
* **`visuals/`** — Custom SVG gauges, radars, Sankey flow, bubble maps, and stress waveforms (`StudentIntelVisuals.tsx`).
