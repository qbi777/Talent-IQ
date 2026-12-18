import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT, bundleEntry } from '../helpers/bundle.mjs';

const catalogPath = bundleEntry(
  'frontend/src/features/analytics/exporters/pdfSectionCatalog.ts',
  'pdf-section-catalog.mjs'
);
const catalog = await import(pathToFileURL(catalogPath).href);

const {
  PDF_SECTIONS_BY_LEVEL,
  buildExcludedForPreset,
  commitPdfHistory,
  countIncludedSummary,
  createPdfHistoryState,
  getIncludedChartKeysForLevel,
  isPortionIncludedInPdf,
  isSectionIncludedInPdf,
  redoPdfHistory,
  removePortionFromPdf,
  removeSectionFromPdf,
  restorePortionInPdf,
  restoreSectionInPdf,
  undoPdfHistory,
} = catalog;

test('PDF catalog defines unique section & portion IDs matching dashboardPdfExporter.ts', () => {
  const exporterSrc = fs.readFileSync(
    path.join(REPO_ROOT, 'frontend/src/features/analytics/exporters/dashboardPdfExporter.ts'),
    'utf8'
  );

  for (const level of ['overall', 'student', 'session']) {
    const sections = PDF_SECTIONS_BY_LEVEL[level];
    assert.ok(Array.isArray(sections) && sections.length >= 10, `${level} should list sections`);

    const seenIds = new Set();
    for (const sec of sections) {
      assert.ok(!seenIds.has(sec.id), `Duplicate ID ${sec.id} in ${level}`);
      seenIds.add(sec.id);
      assert.ok(
        exporterSrc.includes(`'${sec.id}'`),
        `Exporter missing section guard '${sec.id}' for ${level}`
      );
      for (const por of sec.portions ?? []) {
        assert.ok(!seenIds.has(por.id), `Duplicate portion ID ${por.id} in ${level}`);
        seenIds.add(por.id);
        assert.ok(
          exporterSrc.includes(`'${por.id}'`),
          `Exporter missing portion guard '${por.id}' for ${level}`
        );
      }
    }
  }
});

test('Removing sections & portions with Undo / Redo preserves exact history snapshots', () => {
  const distSection = PDF_SECTIONS_BY_LEVEL.overall.find((s) => s.id === 'overall_distribution');
  const kpiSection = PDF_SECTIONS_BY_LEVEL.overall.find((s) => s.id === 'overall_kpis');
  assert.ok(distSection && kpiSection);

  let state = createPdfHistoryState();
  assert.equal(state.present.length, 0);
  assert.equal(state.past.length, 0);
  assert.equal(state.future.length, 0);

  // 1. Remove a single chart portion from overall_distribution
  state = removePortionFromPdf(state, distSection, 'overall-histogram-3d');
  assert.deepEqual(state.present, ['overall-histogram-3d']);
  assert.equal(isSectionIncludedInPdf(distSection, new Set(state.present)), true);
  assert.equal(isPortionIncludedInPdf(distSection, 'overall-histogram-3d', new Set(state.present)), false);
  assert.equal(isPortionIncludedInPdf(distSection, 'overall-pass-donut', new Set(state.present)), true);
  assert.ok(!getIncludedChartKeysForLevel('overall', state.present).includes('overall-histogram-3d'));
  assert.ok(getIncludedChartKeysForLevel('overall', state.present).includes('overall-pass-donut'));

  // 2. Remove KPI section
  state = removeSectionFromPdf(state, kpiSection);
  assert.deepEqual(state.present, ['overall-histogram-3d', 'overall_kpis']);
  assert.equal(state.past.length, 2);

  // 3. Undo KPI removal -> back to only histogram removed
  state = undoPdfHistory(state);
  assert.deepEqual(state.present, ['overall-histogram-3d']);
  assert.equal(state.future.length, 1);

  // 4. Undo portion removal -> back to all included
  state = undoPdfHistory(state);
  assert.deepEqual(state.present, []);
  assert.equal(state.past.length, 0);
  assert.equal(state.future.length, 2);

  // 5. Redo once -> histogram removed again
  state = redoPdfHistory(state);
  assert.deepEqual(state.present, ['overall-histogram-3d']);
  assert.equal(state.past.length, 1);
  assert.equal(state.future.length, 1);

  // 6. Making a new change clears the Redo stack
  state = restorePortionInPdf(state, distSection, 'overall-histogram-3d');
  assert.deepEqual(state.present, []);
  assert.equal(state.future.length, 0);
});

test('Removing all portions promotes section exclusion & restoring one keeps siblings excluded', () => {
  const dnaSection = PDF_SECTIONS_BY_LEVEL.student.find((s) => s.id === 'student_dna_constellation');
  assert.ok(dnaSection);

  let state = createPdfHistoryState();
  state = removePortionFromPdf(state, dnaSection, 'student-dna-radar');
  assert.equal(isSectionIncludedInPdf(dnaSection, new Set(state.present)), true);

  // Removing the last remaining portion promotes exclusion to the parent section
  state = removePortionFromPdf(state, dnaSection, 'student-constellation');
  assert.deepEqual(state.present, ['student_dna_constellation']);
  assert.equal(isSectionIncludedInPdf(dnaSection, new Set(state.present)), false);

  // Restoring just one portion restores parent section while keeping sibling excluded
  state = restorePortionInPdf(state, dnaSection, 'student-dna-radar');
  const excludedSet = new Set(state.present);
  assert.equal(isSectionIncludedInPdf(dnaSection, excludedSet), true);
  assert.equal(isPortionIncludedInPdf(dnaSection, 'student-dna-radar', excludedSet), true);
  assert.equal(isPortionIncludedInPdf(dnaSection, 'student-constellation', excludedSet), false);

  // Restoring whole section clears sibling exclusion too
  state = restoreSectionInPdf(state, dnaSection);
  assert.deepEqual(state.present, []);
});

test('Layout presets and countIncludedSummary compute accurate section and chart counts', () => {
  const chartsOnlyExcluded = buildExcludedForPreset('session', 'charts_only');
  const chartsSummary = countIncludedSummary('session', chartsOnlyExcluded);
  assert.ok(chartsSummary.includedSections > 0);
  assert.ok(chartsSummary.includedSections < chartsSummary.totalSections);
  assert.equal(chartsSummary.includedCharts, chartsSummary.totalCharts);

  const tablesExcluded = buildExcludedForPreset('session', 'tables_kpis_only');
  const tablesSummary = countIncludedSummary('session', tablesExcluded);
  assert.ok(tablesSummary.includedCharts < tablesSummary.totalCharts);

  let state = createPdfHistoryState();
  state = commitPdfHistory(state, tablesExcluded);
  assert.equal(state.past.length, 1);
  state = undoPdfHistory(state);
  assert.deepEqual(state.present, []);
});
