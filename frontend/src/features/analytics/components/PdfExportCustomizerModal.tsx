import React, { useEffect, useMemo } from 'react';
import {
  FileDown,
  Loader2,
  Redo2,
  RotateCcw,
  Undo2,
  X,
} from 'lucide-react';
import type { CapturedChart } from '../exporters/dashboardPdfExporter';
import {
  PDF_SECTIONS_BY_LEVEL,
  buildExcludedForPreset,
  commitPdfHistory,
  countIncludedSummary,
  isPortionIncludedInPdf,
  isSectionIncludedInPdf,
  removePortionFromPdf,
  removeSectionFromPdf,
  restorePortionInPdf,
  restoreSectionInPdf,
  type PdfHistoryState,
  type PdfPortionDefinition,
  type PdfReportLevel,
  type PdfSectionCategory,
  type PdfSectionDefinition,
} from '../exporters/pdfSectionCatalog';
import { PdfDocumentPreview, type PdfPreviewPayload } from './PdfDocumentPreview';

interface PdfExportCustomizerModalProps {
  open: boolean;
  level: PdfReportLevel;
  scopeLabel: string;
  preview: PdfPreviewPayload | null;
  charts: Record<string, CapturedChart | null>;
  capturingCharts: boolean;
  history: PdfHistoryState;
  isExporting: boolean;
  onChangeHistory: (next: PdfHistoryState) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClose: () => void;
  onConfirmExport: () => void;
}

const LEVEL_TITLES: Record<PdfReportLevel, string> = {
  overall: 'Overall Institutional Analytics PDF',
  student: 'Student Wise Performance PDF',
  session: 'Session / Particular Test Cohort PDF',
};

const CATEGORY_LABELS: Record<PdfSectionCategory, string> = {
  overview: 'Overview',
  kpis: 'KPIs',
  insights: 'Insights',
  charts: 'Visual Charts',
  tables: 'Data Table',
};

interface RemovedEntry {
  key: string;
  kind: 'section' | 'portion';
  section: PdfSectionDefinition;
  portion?: PdfPortionDefinition;
}

export const PdfExportCustomizerModal: React.FC<PdfExportCustomizerModalProps> = ({
  open,
  level,
  scopeLabel,
  preview,
  charts,
  capturingCharts,
  history,
  isExporting,
  onChangeHistory,
  onUndo,
  onRedo,
  onClose,
  onConfirmExport,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) {
        onClose();
        return;
      }
      const isMod = e.metaKey || e.ctrlKey;
      if (!isMod) return;
      const lower = e.key.toLowerCase();
      if (lower === 'z' && !e.shiftKey) {
        if (history.past.length > 0) {
          e.preventDefault();
          onUndo();
        }
      } else if (lower === 'y' || (lower === 'z' && e.shiftKey)) {
        if (history.future.length > 0) {
          e.preventDefault();
          onRedo();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isExporting, history.past.length, history.future.length, onUndo, onRedo, onClose]);

  const sections = PDF_SECTIONS_BY_LEVEL[level];
  const excludedSet = useMemo(() => new Set(history.present), [history.present]);
  const summary = useMemo(
    () => countIncludedSummary(level, history.present),
    [level, history.present]
  );

  const removedEntries = useMemo<RemovedEntry[]>(() => {
    const list: RemovedEntry[] = [];
    for (const sec of sections) {
      if (!isSectionIncludedInPdf(sec, excludedSet)) {
        list.push({
          key: `sec:${sec.id}`,
          kind: 'section',
          section: sec,
        });
      } else if (sec.portions && sec.portions.length > 0) {
        for (const portion of sec.portions) {
          if (!isPortionIncludedInPdf(sec, portion.id, excludedSet)) {
            list.push({
              key: `por:${sec.id}:${portion.id}`,
              kind: 'portion',
              section: sec,
              portion,
            });
          }
        }
      }
    }
    return list;
  }, [sections, excludedSet]);

  if (!open) return null;

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-designer-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isExporting) onClose();
      }}
    >
      <div className="w-full max-w-7xl h-[92vh] flex flex-col rounded-2xl border border-black/[0.08] bg-white shadow-2xl overflow-hidden">
        {/* Top Dialog Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-black/[0.08] px-5 sm:px-6 py-3.5">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-semibold text-[#1967D2]">
              Live Export PDF Preview · Remove Sections Directly Below (PDF Only)
            </p>
            <h3
              id="pdf-designer-title"
              className="font-display text-lg sm:text-xl font-bold text-[#0F172A]"
            >
              {LEVEL_TITLES[level]}
            </h3>
            <p className="text-xs text-[#64748B] truncate">
              {scopeLabel} — Click Remove on any section or chart inside the PDF preview. Your live dashboard remains unchanged.
            </p>
          </div>

          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            aria-label="Close PDF preview designer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-black/[0.08] text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-50 transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Decision Toolbar: Undo / Redo + Quick Layout Presets */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.08] bg-[#F8FAFC] px-5 sm:px-6 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canUndo || isExporting}
              onClick={onUndo}
              title="Undo last decision (Ctrl+Z)"
              className="inline-flex items-center gap-1.5 rounded-lg border border-black/[0.09] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Undo2 className="h-3.5 w-3.5 text-[#1967D2]" />
              Undo
              {canUndo && (
                <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                  ({history.past.length})
                </span>
              )}
            </button>

            <button
              type="button"
              disabled={!canRedo || isExporting}
              onClick={onRedo}
              title="Redo reverted decision (Ctrl+Y)"
              className="inline-flex items-center gap-1.5 rounded-lg border border-black/[0.09] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Redo2 className="h-3.5 w-3.5 text-[#1967D2]" />
              Redo
              {canRedo && (
                <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                  ({history.future.length})
                </span>
              )}
            </button>

            <span className="hidden sm:inline-block h-5 w-px bg-black/[0.08] mx-1" aria-hidden="true" />

            <button
              type="button"
              disabled={history.present.length === 0 || isExporting}
              onClick={() => onChangeHistory(commitPdfHistory(history, []))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#137333]" />
              Include All
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={() =>
                onChangeHistory(
                  commitPdfHistory(history, buildExcludedForPreset(level, 'charts_only'))
                )
              }
              className="inline-flex items-center rounded-lg border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              Charts Only
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={() =>
                onChangeHistory(
                  commitPdfHistory(history, buildExcludedForPreset(level, 'tables_kpis_only'))
                )
              }
              className="inline-flex items-center rounded-lg border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              Tables &amp; KPIs Only
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#475569] tabular-nums">
            {capturingCharts && (
              <span className="inline-flex items-center gap-1.5 text-[#1967D2] font-medium">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Rendering charts…
              </span>
            )}
            <span>
              <span className="font-semibold text-[#0F172A]">{summary.includedSections}</span> of{' '}
              {summary.totalSections} sections ·{' '}
              <span className="font-semibold text-[#0F172A]">{summary.includedCharts}</span> of{' '}
              {summary.totalCharts} visuals
            </span>
          </div>
        </div>

        {/* Main Studio Body: Exact Interactive PDF Preview + Compact Removed Tray */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Primary Workspace: Exact Interactive A4 PDF Document Preview */}
          <div className="lg:col-span-9 flex-1 min-h-0 overflow-y-auto bg-[#EEF2F6] p-4 sm:p-6">
            {summary.includedSections === 0 ? (
              <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-black/[0.15] bg-white p-10 text-center space-y-3 mt-10">
                <p className="text-base font-bold text-[#0F172A]">
                  All PDF sections are currently removed
                </p>
                <p className="text-xs text-[#64748B]">
                  Use Undo to revert your last removal, restore specific sections from the Removed panel, or include all sections again.
                </p>
                <div className="flex items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={!canUndo || isExporting}
                    onClick={onUndo}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-40"
                  >
                    <Undo2 className="h-3.5 w-3.5 text-[#1967D2]" />
                    Undo Last
                  </button>
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => onChangeHistory(commitPdfHistory(history, []))}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0077ed]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore All Sections
                  </button>
                </div>
              </div>
            ) : preview ? (
              <PdfDocumentPreview
                preview={preview}
                charts={charts}
                capturingCharts={capturingCharts}
                excludedIds={history.present}
                disabled={isExporting}
                onRemoveSection={(sec) =>
                  onChangeHistory(removeSectionFromPdf(history, sec))
                }
                onRemovePortion={(sec, portionId) =>
                  onChangeHistory(removePortionFromPdf(history, sec, portionId))
                }
              />
            ) : (
              <div className="mx-auto max-w-xl rounded-2xl border border-black/[0.08] bg-white p-10 text-center text-xs text-[#64748B]">
                Preparing PDF preview…
              </div>
            )}
          </div>

          {/* Right Sidebar: Removed Portions & Sections (PDF Only) */}
          <div className="lg:col-span-3 flex flex-col min-h-0 border-t lg:border-t-0 lg:border-l border-black/[0.08] bg-[#F8FAFC] overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-black/[0.06]">
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-[#0F172A]">
                  Removed from PDF ({removedEntries.length})
                </h4>
                <p className="text-[11px] text-[#64748B]">
                  Excluded from PDF download only.
                </p>
              </div>
              {removedEntries.length > 0 && (
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => onChangeHistory(commitPdfHistory(history, []))}
                  className="text-[11px] font-semibold text-[#1967D2] hover:underline whitespace-nowrap shrink-0"
                >
                  Restore All
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
              {removedEntries.length === 0 ? (
                <div className="rounded-xl border border-dashed border-black/[0.1] bg-white/80 p-5 text-center space-y-1.5">
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Nothing removed yet
                  </p>
                  <p className="text-[11px] text-[#64748B] leading-relaxed">
                    Click <span className="font-semibold text-[#C5221F]">Remove</span> directly on any section or chart inside the PDF preview on the left.
                  </p>
                </div>
              ) : (
                removedEntries.map((entry) => (
                  <div
                    key={entry.key}
                    className="rounded-xl border border-black/[0.08] bg-white px-3 py-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-[10.5px] text-[#64748B] truncate">
                        {entry.kind === 'section'
                          ? `Section · ${CATEGORY_LABELS[entry.section.category]}`
                          : `Chart in ${entry.section.title}`}
                      </p>
                      <p className="text-xs font-semibold text-[#0F172A] truncate">
                        {entry.kind === 'portion' && entry.portion
                          ? entry.portion.label
                          : entry.section.title}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={() => {
                        if (entry.kind === 'portion' && entry.portion) {
                          onChangeHistory(
                            restorePortionInPdf(history, entry.section, entry.portion.id)
                          );
                        } else {
                          onChangeHistory(restoreSectionInPdf(history, entry.section));
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-black/[0.09] bg-[#E6F4EA]/70 px-2.5 py-1 text-[11px] font-semibold text-[#137333] hover:bg-[#E6F4EA] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restore
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.08] bg-white px-5 sm:px-6 py-3">
          <p className="text-xs text-[#64748B]">
            {summary.includedSections === 0
              ? 'Keep at least one section to export your custom PDF.'
              : summary.removedCount === 0
                ? 'Exact PDF preview ready — download full report or remove any section above.'
                : `${summary.removedCount} item(s) removed from PDF preview only.`}
          </p>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isExporting}
              onClick={onClose}
              className="rounded-lg border border-black/[0.09] bg-white px-4 py-2 text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={summary.includedSections === 0 || isExporting}
              onClick={onConfirmExport}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0071e3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0077ed] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              {isExporting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Generating PDF…
                </>
              ) : (
                <>
                  <FileDown className="h-3.5 w-3.5" />
                  Download Custom PDF ({summary.includedSections})
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
