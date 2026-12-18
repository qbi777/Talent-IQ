import React from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import {
  round1,
  type IntelligenceInsightItem,
} from '../engines/studentIntelligenceEngine';
import type { CalendarEntry } from '../visuals/StudentIntelVisuals';
import type {
  CapturedChart,
  OverallPdfPayload,
  SessionPdfPayload,
  StudentPdfPayload,
} from '../exporters/dashboardPdfExporter';
import {
  PDF_SECTIONS_BY_LEVEL,
  type PdfReportLevel,
  type PdfSectionDefinition,
} from '../exporters/pdfSectionCatalog';

export type PdfPreviewPayload =
  | { level: 'overall'; data: OverallPdfPayload }
  | { level: 'student'; data: StudentPdfPayload }
  | { level: 'session'; data: SessionPdfPayload };

interface PdfDocumentPreviewProps {
  preview: PdfPreviewPayload;
  charts: Record<string, CapturedChart | null>;
  capturingCharts: boolean;
  excludedIds: string[];
  disabled?: boolean;
  onRemoveSection: (section: PdfSectionDefinition) => void;
  onRemovePortion: (section: PdfSectionDefinition, portionId: string) => void;
}

const PAL = {
  blue: '#4285F4',
  blueBg: '#E8F0FE',
  blueInk: '#1967D2',
  red: '#EA4335',
  redBg: '#FCE8E6',
  redInk: '#C5221F',
  yellow: '#FBBC05',
  yellowBg: '#FEF7E0',
  yellowInk: '#B06000',
  green: '#34A853',
  greenBg: '#E6F4EA',
  greenInk: '#137333',
  ink: '#0F172A',
  body: '#334155',
  muted: '#64748B',
  border: '#DCE2EA',
  surface: '#F8FAFC',
  white: '#FFFFFF',
};

const TONE_MAP: Record<
  IntelligenceInsightItem['tone'],
  { bg: string; border: string; text: string }
> = {
  positive: { bg: PAL.greenBg, border: PAL.green, text: PAL.greenInk },
  warning: { bg: PAL.yellowBg, border: PAL.yellow, text: PAL.yellowInk },
  critical: { bg: PAL.redBg, border: PAL.red, text: PAL.redInk },
  info: { bg: PAL.blueBg, border: PAL.blue, text: PAL.blueInk },
};

function findSection(level: PdfReportLevel, id: string): PdfSectionDefinition {
  const found = PDF_SECTIONS_BY_LEVEL[level].find((s) => s.id === id);
  if (!found) {
    return { id, title: id, description: '', category: 'overview' };
  }
  return found;
}

interface FrameProps {
  section: PdfSectionDefinition;
  disabled?: boolean;
  onRemove: (section: PdfSectionDefinition) => void;
  children: React.ReactNode;
}

const PreviewSectionFrame: React.FC<FrameProps> = ({
  section,
  disabled,
  onRemove,
  children,
}) => (
  <div
    data-pdf-preview-section={section.id}
    className="group/sec relative rounded-lg border border-transparent hover:border-[#EA4335]/40 hover:bg-[#FCE8E6]/10 p-1.5 -mx-1.5 transition-colors"
  >
    <div className="flex justify-end mb-1">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onRemove(section)}
        title={`Remove "${section.title}" from PDF`}
        style={{
          backgroundColor: '#FFF5F5',
          color: PAL.redInk,
          borderColor: 'rgba(234,67,53,0.35)',
        }}
        className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-semibold opacity-80 group-hover/sec:opacity-100 hover:brightness-95 disabled:opacity-40 transition-opacity whitespace-nowrap shrink-0"
      >
        <Trash2 className="h-3 w-3" />
        Remove section
      </button>
    </div>
    {children}
  </div>
);

const SectionHeading: React.FC<{
  title: string;
  caption?: string;
  dotColor?: string;
}> = ({ title, caption, dotColor = PAL.blue }) => (
  <div className="mb-2.5">
    <div className="flex items-start gap-2">
      <span
        className="mt-1.5 inline-block h-2 w-2 rounded-full shrink-0"
        style={{ backgroundColor: dotColor }}
      />
      <div className="min-w-0">
        <h4 className="text-[13px] font-bold leading-tight" style={{ color: PAL.ink }}>
          {title}
        </h4>
        {caption && (
          <p className="text-[10px] leading-snug mt-0.5" style={{ color: PAL.muted }}>
            {caption}
          </p>
        )}
      </div>
    </div>
    <div className="mt-1.5 h-px w-full" style={{ backgroundColor: PAL.border }} />
  </div>
);

const KpiGrid: React.FC<{
  cols?: 1 | 2 | 3;
  items: Array<{
    label: string;
    value: string;
    sub: string;
    accent: string;
    valueColor?: string;
  }>;
}> = ({ cols = 3, items }) => {
  const gridClass =
    cols === 1
      ? 'grid-cols-1'
      : cols === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-3';
  return (
    <div className={`grid ${gridClass} gap-2.5`}>
      {items.map((item, idx) => (
        <div
          key={idx}
          className="pdf-paper-card relative overflow-hidden rounded-lg border px-3 py-2.5"
          style={{ backgroundColor: PAL.white, borderColor: PAL.border }}
        >
          <div
            className="absolute inset-x-0 top-0 h-1"
            style={{ backgroundColor: item.accent }}
          />
          <p
            className="text-[9.5px] font-bold uppercase tracking-wide mt-0.5"
            style={{ color: PAL.muted }}
          >
            {item.label}
          </p>
          <p
            className="text-base font-bold leading-tight mt-0.5 tabular-nums truncate"
            style={{ color: item.valueColor || PAL.ink }}
          >
            {item.value}
          </p>
          <p className="text-[9px] leading-tight mt-0.5 truncate" style={{ color: PAL.muted }}>
            {item.sub}
          </p>
        </div>
      ))}
    </div>
  );
};

const HeroBlockPreview: React.FC<{
  gaugeChart: CapturedChart | null;
  capturingCharts: boolean;
  title: string;
  subtitle: string;
  accuracy: number;
  speed: number;
  consistency: number;
  improvementDelta: number;
}> = ({
  gaugeChart,
  capturingCharts,
  title,
  subtitle,
  accuracy,
  speed,
  consistency,
  improvementDelta,
}) => {
  const bars = [
    { label: 'Accuracy', pct: accuracy, display: `${Math.round(accuracy)}%`, color: PAL.green },
    { label: 'Speed', pct: speed, display: `${Math.round(speed)}%`, color: PAL.blue },
    {
      label: 'Consistency',
      pct: consistency,
      display: `${Math.round(consistency)}%`,
      color: PAL.yellow,
    },
    {
      label: 'Improvement',
      pct: Math.max(4, Math.min(100, 50 + improvementDelta * 2)),
      display: `${improvementDelta > 0 ? '+' : ''}${improvementDelta}%`,
      color: improvementDelta >= 0 ? PAL.green : PAL.red,
    },
  ];

  return (
    <div
      className="pdf-paper-card rounded-lg border p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center"
      style={{ backgroundColor: PAL.white, borderColor: PAL.border }}
    >
      <div className="sm:col-span-4 flex items-center justify-center">
        {capturingCharts && !gaugeChart ? (
          <div
            className="h-28 w-28 rounded-lg flex flex-col items-center justify-center gap-1.5 text-[10px]"
            style={{ backgroundColor: PAL.surface, color: PAL.muted }}
          >
            <Loader2 className="h-4 w-4 animate-spin" style={{ color: PAL.blue }} />
            Rendering gauge
          </div>
        ) : gaugeChart ? (
          <img
            src={gaugeChart.dataUrl}
            alt={title}
            className="max-h-32 w-auto object-contain"
          />
        ) : (
          <div
            className="h-28 w-28 rounded-lg flex items-center justify-center text-[10px] font-semibold"
            style={{ backgroundColor: PAL.surface, color: PAL.muted }}
          >
            Score Gauge
          </div>
        )}
      </div>

      <div className="sm:col-span-8 space-y-2">
        <div>
          <p className="text-xs font-bold" style={{ color: PAL.blueInk }}>
            {title}
          </p>
          <p className="text-[10px]" style={{ color: PAL.muted }}>
            {subtitle}
          </p>
        </div>

        <div className="space-y-1.5">
          {bars.map((b) => (
            <div key={b.label} className="space-y-0.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-bold" style={{ color: PAL.body }}>
                  {b.label}
                </span>
                <span className="font-bold tabular-nums" style={{ color: PAL.ink }}>
                  {b.display}
                </span>
              </div>
              <div
                className="h-1.5 w-full rounded-full overflow-hidden"
                style={{ backgroundColor: '#F1F5F9' }}
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.min(100, Math.max(3, b.pct))}%`,
                    backgroundColor: b.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

interface ChartCardSpec {
  portionId: string;
  title: string;
  caption?: string;
  chart: CapturedChart | null;
  accent?: string;
}

function compactCards(items: Array<ChartCardSpec | null>): ChartCardSpec[] {
  return items.filter((item): item is ChartCardSpec => item !== null);
}

const ChartCardsGrid: React.FC<{
  section: PdfSectionDefinition;
  cards: ChartCardSpec[];
  capturingCharts: boolean;
  disabled?: boolean;
  onRemovePortion: (section: PdfSectionDefinition, portionId: string) => void;
}> = ({ section, cards, capturingCharts, disabled, onRemovePortion }) => {
  const colsClass =
    cards.length === 1
      ? 'grid-cols-1'
      : cards.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-3';

  return (
    <div className={`grid ${colsClass} gap-2.5`}>
      {cards.map((card) => (
        <div
          key={card.portionId}
          data-pdf-preview-portion={card.portionId}
          className="group/por pdf-paper-card rounded-lg border p-2.5 flex flex-col justify-between gap-2 transition-colors hover:border-[#EA4335]/50"
          style={{ backgroundColor: PAL.white, borderColor: PAL.border }}
        >
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: card.accent || PAL.blue }}
                />
                <p
                  className="text-[11px] font-bold leading-tight truncate"
                  style={{ color: PAL.ink }}
                >
                  {card.title}
                </p>
              </div>
              {card.caption && (
                <p className="text-[9.5px] truncate mt-0.5 pl-3" style={{ color: PAL.muted }}>
                  {card.caption}
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={disabled}
              onClick={() => onRemovePortion(section, card.portionId)}
              title={`Remove "${card.title}" from PDF`}
              style={{
                backgroundColor: '#FFF5F5',
                color: PAL.redInk,
                borderColor: 'rgba(234,67,53,0.35)',
              }}
              className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[9.5px] font-semibold opacity-80 group-hover/por:opacity-100 hover:brightness-95 disabled:opacity-40 transition-opacity whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-2.5 w-2.5" />
              Remove
            </button>
          </div>

          <div className="flex items-center justify-center min-h-[110px]">
            {capturingCharts && !card.chart ? (
              <div
                className="w-full h-28 rounded flex flex-col items-center justify-center gap-1 text-[10px]"
                style={{ backgroundColor: PAL.surface, color: PAL.muted }}
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: PAL.blue }} />
                Capturing chart
              </div>
            ) : card.chart ? (
              <img
                src={card.chart.dataUrl}
                alt={card.title}
                className="w-full max-h-52 object-contain rounded"
              />
            ) : (
              <div
                className="w-full h-24 rounded flex items-center justify-center px-3 text-center text-[9.5px]"
                style={{ backgroundColor: PAL.surface, color: PAL.muted }}
              >
                No recorded visual data for current filter selection.
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};

const InsightsListPreview: React.FC<{
  heading: string;
  insights: IntelligenceInsightItem[];
}> = ({ heading, insights }) => {
  if (insights.length === 0) return null;
  return (
    <div className="space-y-2">
      <SectionHeading
        title={heading}
        caption="Automated analytical observations derived from live records"
        dotColor={PAL.blue}
      />
      <div className="space-y-1.5">
        {insights.map((ins) => {
          const style = TONE_MAP[ins.tone];
          return (
            <div
              key={ins.id}
              className="rounded-md border px-3 py-2"
              style={{ backgroundColor: style.bg, borderColor: style.border }}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold" style={{ color: style.text }}>
                  {ins.headline}
                </p>
                {ins.metric && (
                  <span
                    className="text-[10.5px] font-bold tabular-nums shrink-0"
                    style={{ color: style.text }}
                  >
                    {ins.metric}
                  </span>
                )}
              </div>
              <p className="text-[10px] leading-snug mt-0.5" style={{ color: PAL.ink }}>
                {ins.detail}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const CalendarTilesPreview: React.FC<{
  heading: string;
  entries: CalendarEntry[];
}> = ({ heading, entries }) => {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div>
      <SectionHeading
        title={heading}
        caption="Color key: Green >= 80% | Blue >= 60% | Yellow >= 40% | Red < 40%"
        dotColor={PAL.green}
      />
      {sorted.length === 0 ? (
        <p className="text-[10.5px]" style={{ color: PAL.muted }}>
          No dated examination activity recorded yet.
        </p>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {sorted.map((en, idx) => {
            const fill =
              en.avgPct >= 80
                ? PAL.green
                : en.avgPct >= 60
                  ? PAL.blue
                  : en.avgPct >= 40
                    ? PAL.yellow
                    : PAL.red;
            const txt = en.avgPct >= 40 && en.avgPct < 60 ? PAL.ink : PAL.white;
            return (
              <div
                key={`${en.date}-${idx}`}
                className="rounded px-2 py-1.5"
                style={{ backgroundColor: fill, color: txt }}
              >
                <div className="flex items-center justify-between text-[9.5px] font-bold tabular-nums">
                  <span>{en.date.slice(5)}</span>
                  <span>{en.avgPct}%</span>
                </div>
                <p className="text-[8.5px] truncate mt-0.5 opacity-95">{en.label}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const PdfTablePreview: React.FC<{
  head: string[];
  rows: Array<Array<{ text: string; align?: 'left' | 'center' | 'right'; bold?: boolean; color?: string; bg?: string }>>;
  headBg?: string;
  headColor?: string;
}> = ({ head, rows, headBg = PAL.blueBg, headColor = PAL.blueInk }) => (
  <div className="overflow-x-auto rounded-md border" style={{ borderColor: PAL.border }}>
    <table className="w-full border-collapse text-[10px]">
      <thead>
        <tr style={{ backgroundColor: headBg, color: headColor }}>
          {head.map((h, i) => (
            <th
              key={i}
              className="border-b px-2 py-1.5 text-left font-bold whitespace-nowrap"
              style={{ borderColor: PAL.border }}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, rIdx) => (
          <tr
            key={rIdx}
            style={{ backgroundColor: rIdx % 2 === 1 ? PAL.surface : PAL.white }}
          >
            {row.map((cell, cIdx) => (
              <td
                key={cIdx}
                className={`border-t px-2 py-1.5 whitespace-pre-line tabular-nums ${
                  cell.align === 'right'
                    ? 'text-right'
                    : cell.align === 'center'
                      ? 'text-center'
                      : 'text-left'
                } ${cell.bold ? 'font-bold' : ''}`}
                style={{
                  borderColor: PAL.border,
                  color: cell.color || PAL.ink,
                  backgroundColor: cell.bg,
                }}
              >
                {cell.text}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export const PdfDocumentPreview: React.FC<PdfDocumentPreviewProps> = ({
  preview,
  charts,
  capturingCharts,
  excludedIds,
  disabled,
  onRemoveSection,
  onRemovePortion,
}) => {
  const excluded = new Set(excludedIds);
  const has = (sectionId: string, portionId?: string) =>
    !excluded.has(sectionId) && (!portionId || !excluded.has(portionId));

  let reportTitle = '';
  let reportSubtitle = '';
  let filters: string[] = [];

  if (preview.level === 'overall') {
    const m = preview.data.overallMetrics;
    reportTitle = 'Overall Institutional Analytics Report';
    reportSubtitle = `Comprehensive cross-examination summary across ${m.totalCandidates} candidate(s) and ${m.totalExams} examination(s).`;
    filters = preview.data.filters;
  } else if (preview.level === 'student') {
    const { student } = preview.data;
    reportTitle = `Student Performance Intelligence: ${student.name}`;
    reportSubtitle = `Reg. No: ${student.registerNumber}  |  ${student.department}${
      student.email ? `  |  ${student.email}` : ''
    }`;
    filters = preview.data.filters;
  } else {
    const s = preview.data.session;
    const ex = s.ex;
    const passThresh = ex.passingPercentage ?? 40;
    const deptLabel = ex.department || preview.data.defaultDepartment || 'General';
    reportTitle = `Session Cohort Report: ${ex.title}`;
    reportSubtitle = `Test Code: ${ex.testCode || 'EXAM'}  |  Subject: ${ex.subject}  |  Department: ${deptLabel}  |  Pass Threshold: >= ${passThresh}%`;
    filters = preview.data.filters;
  }

  const filterLine =
    filters.length > 0
      ? `Scope: ${filters.join('  |  ')}`
      : 'Scope: All Departments, Subjects & Sessions';

  const generatedStr = new Date().toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const renderOverallBody = (payload: OverallPdfPayload) => {
    const { overallMetrics: m } = payload;
    const sec = (id: string) => findSection('overall', id);

    const distCards = compactCards([
      has('overall_distribution', 'overall-pass-donut')
        ? {
            portionId: 'overall-pass-donut',
            title: '3D Pass / Fail Outcome',
            caption: `${m.passRate}% pass rate`,
            chart: charts['overall-pass-donut'] ?? null,
            accent: PAL.green,
          }
        : null,
      has('overall_distribution', 'overall-grade-3d')
        ? {
            portionId: 'overall-grade-3d',
            title: '3D Grade Distribution',
            caption: 'A+ down to F',
            chart: charts['overall-grade-3d'] ?? null,
            accent: PAL.blue,
          }
        : null,
      has('overall_distribution', 'overall-histogram-3d')
        ? {
            portionId: 'overall-histogram-3d',
            title: '3D Marks Histogram',
            caption: 'Score bracket spread',
            chart: charts['overall-histogram-3d'] ?? null,
            accent: PAL.yellow,
          }
        : null,
    ]);

    const trendSnake = has('overall_trends', 'overall-snake');
    const trendBottomCards = compactCards([
      has('overall_trends', 'overall-forecast')
        ? {
            portionId: 'overall-forecast',
            title: 'Cohort Trajectory & Forecast',
            caption: 'Linear forecast confidence interval',
            chart: charts['overall-forecast'] ?? null,
            accent: PAL.green,
          }
        : null,
      has('overall_trends', 'overall-subject-3d')
        ? {
            portionId: 'overall-subject-3d',
            title: 'Subject Mastery & Pass Rate (3D)',
            caption: 'Subject comparison under filters',
            chart: charts['overall-subject-3d'] ?? null,
            accent: PAL.blue,
          }
        : null,
    ]);

    const diagRow1 = compactCards([
      has('overall_diagnostics', 'overall-bubble')
        ? {
            portionId: 'overall-bubble',
            title: 'Cohort Question Intelligence Map',
            caption: 'Marks weight vs accuracy tier',
            chart: charts['overall-bubble'] ?? null,
            accent: PAL.blue,
          }
        : null,
      has('overall_diagnostics', 'overall-sankey')
        ? {
            portionId: 'overall-sankey',
            title: 'Answer Behaviour Flow',
            caption: 'Attempted vs skipped to accuracy states',
            chart: charts['overall-sankey'] ?? null,
            accent: PAL.green,
          }
        : null,
    ]);
    const diagQuad = has('overall_diagnostics', 'overall-quadrant');

    return (
      <div className="space-y-4">
        {has('overall_hero') && (
          <PreviewSectionFrame
            section={sec('overall_hero')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <HeroBlockPreview
              gaugeChart={charts['overall-hero-gauge'] ?? null}
              capturingCharts={capturingCharts}
              title="Institutional Academic Intelligence Index"
              subtitle={`Composite index ${m.cohortIndex}/100 (latest shift ${m.latestDelta > 0 ? '+' : ''}${m.latestDelta} pts)`}
              accuracy={m.cohortIntel.dna.accuracy}
              speed={m.cohortIntel.dna.speed}
              consistency={m.cohortIntel.dna.consistency}
              improvementDelta={m.overallDelta}
            />
          </PreviewSectionFrame>
        )}

        {has('overall_kpis') && (
          <PreviewSectionFrame
            section={sec('overall_kpis')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <KpiGrid
              cols={3}
              items={[
                {
                  label: 'Candidates',
                  value: String(m.totalCandidates),
                  sub: `${m.totalAttempts + m.logbookAttendedOnly} recorded attempts`,
                  accent: PAL.blue,
                },
                {
                  label: 'Examinations',
                  value: String(m.totalExams),
                  sub: `${payload.subjectsCount} subject(s) | ${payload.questionTypesCount} topic(s)`,
                  accent: PAL.yellow,
                },
                {
                  label: 'Overall Pass Rate',
                  value: `${m.passRate}%`,
                  sub: `${m.passCount} passed | ${m.failCount} failed`,
                  accent: PAL.green,
                  valueColor: PAL.greenInk,
                },
                {
                  label: 'Cohort Mean Score',
                  value: `${m.avgPct}%`,
                  sub:
                    payload.questionTypeFilter === 'all'
                      ? 'Across all graded scripts'
                      : `${payload.questionTypeFilter} subset`,
                  accent: PAL.blue,
                  valueColor: PAL.blueInk,
                },
                {
                  label: 'Peak Performance',
                  value: `${m.highestPct}%`,
                  sub: 'Highest filtered score',
                  accent: PAL.yellow,
                  valueColor: PAL.yellowInk,
                },
                {
                  label: 'Needs Academic Support',
                  value: String(m.atRiskCount),
                  sub: 'Below 50% or declining trend',
                  accent: PAL.red,
                  valueColor: PAL.redInk,
                },
              ]}
            />
          </PreviewSectionFrame>
        )}

        {has('overall_insights') && m.cohortInsights.length > 0 && (
          <PreviewSectionFrame
            section={sec('overall_insights')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <InsightsListPreview
              heading="Cohort Intelligence Insights"
              insights={m.cohortInsights}
            />
          </PreviewSectionFrame>
        )}

        {distCards.length > 0 && (
          <PreviewSectionFrame
            section={sec('overall_distribution')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Distribution & Outcome Overview"
              caption="Pass/fail split, grade spread, and marks concentration"
              dotColor={PAL.green}
            />
            <ChartCardsGrid
              section={sec('overall_distribution')}
              cards={distCards}
              capturingCharts={capturingCharts}
              disabled={disabled}
              onRemovePortion={onRemovePortion}
            />
          </PreviewSectionFrame>
        )}

        {(trendSnake || trendBottomCards.length > 0) && (
          <PreviewSectionFrame
            section={sec('overall_trends')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Chronological Trend & Forecast"
              caption="Session-to-session score trajectory and next-exam projection"
              dotColor={PAL.blue}
            />
            <div className="space-y-2.5">
              {trendSnake && (
                <ChartCardsGrid
                  section={sec('overall_trends')}
                  cards={[
                    {
                      portionId: 'overall-snake',
                      title: 'Serpentine Examination Trend',
                      caption: 'Chronological class averages',
                      chart: charts['overall-snake'] ?? null,
                      accent: PAL.blue,
                    },
                  ]}
                  capturingCharts={capturingCharts}
                  disabled={disabled}
                  onRemovePortion={onRemovePortion}
                />
              )}
              {trendBottomCards.length > 0 && (
                <ChartCardsGrid
                  section={sec('overall_trends')}
                  cards={trendBottomCards}
                  capturingCharts={capturingCharts}
                  disabled={disabled}
                  onRemovePortion={onRemovePortion}
                />
              )}
            </div>
          </PreviewSectionFrame>
        )}

        {(diagRow1.length > 0 || diagQuad) && (
          <PreviewSectionFrame
            section={sec('overall_diagnostics')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Question & Response Diagnostics"
              caption="Question difficulty distribution, Sankey flow, and pace vs precision"
              dotColor={PAL.yellow}
            />
            <div className="space-y-2.5">
              {diagRow1.length > 0 && (
                <ChartCardsGrid
                  section={sec('overall_diagnostics')}
                  cards={diagRow1}
                  capturingCharts={capturingCharts}
                  disabled={disabled}
                  onRemovePortion={onRemovePortion}
                />
              )}
              {diagQuad && (
                <ChartCardsGrid
                  section={sec('overall_diagnostics')}
                  cards={[
                    {
                      portionId: 'overall-quadrant',
                      title: 'Speed vs. Accuracy Quadrant',
                      caption: 'Pace and precision across timed scripts',
                      chart: charts['overall-quadrant'] ?? null,
                      accent: PAL.yellow,
                    },
                  ]}
                  capturingCharts={capturingCharts}
                  disabled={disabled}
                  onRemovePortion={onRemovePortion}
                />
              )}
            </div>
          </PreviewSectionFrame>
        )}

        {has('overall_heatmap') &&
          m.activeExamsWithData.length > 0 &&
          m.heatmapSubjects.length > 0 && (
            <PreviewSectionFrame
              section={sec('overall_heatmap')}
              disabled={disabled}
              onRemove={onRemoveSection}
            >
              <SectionHeading
                title="Subject x Session Heatmap Matrix"
                caption="Color-coded cohort averages across recent examinations"
                dotColor={PAL.blue}
              />
              <PdfTablePreview
                head={[
                  'Subject',
                  ...m.activeExamsWithData.map((ex) => ex.testCode || ex.title.slice(0, 12)),
                ]}
                rows={m.heatmapSubjects.map((subj) => [
                  { text: subj, bold: true },
                  ...m.activeExamsWithData.map((ex) => {
                    if ((ex.subject || 'General').trim() !== subj) {
                      return { text: '—', align: 'center' as const };
                    }
                    const exSubs = payload.filteredSubmissions.filter((s) => s.examId === ex.id);
                    if (exSubs.length === 0) return { text: '—', align: 'center' as const };
                    const avg = round1(
                      exSubs.reduce((acc, s) => acc + payload.computePctForSub(s, ex), 0) /
                        exSubs.length
                    );
                    const cellStyle =
                      avg >= 80
                        ? { bg: PAL.greenBg, color: PAL.greenInk }
                        : avg >= 65
                          ? { bg: PAL.blueBg, color: PAL.blueInk }
                          : avg >= 45
                            ? { bg: PAL.yellowBg, color: PAL.yellowInk }
                            : { bg: PAL.redBg, color: PAL.redInk };
                    return {
                      text: `${avg}%`,
                      align: 'center' as const,
                      bold: true,
                      ...cellStyle,
                    };
                  }),
                ])}
              />
            </PreviewSectionFrame>
          )}

        {has('overall_calendar') && (
          <PreviewSectionFrame
            section={sec('overall_calendar')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <CalendarTilesPreview
              heading="Examination Activity Calendar"
              entries={m.calendarEntries}
            />
          </PreviewSectionFrame>
        )}

        {has('overall_toppers') && m.overallToppers.length > 0 && (
          <PreviewSectionFrame
            section={sec('overall_toppers')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Overall Toppers Profiles Leaderboard"
              caption="Top-performing students ranked by cumulative average under active filters"
              dotColor={PAL.yellow}
            />
            <PdfTablePreview
              head={[
                'Rank',
                'Student Name',
                'Register No.',
                'Department',
                'Peak Session',
                'Tests',
                'Best %',
                'Avg %',
              ]}
              rows={m.overallToppers.map((stu, idx) => [
                { text: `#${idx + 1}`, align: 'center', bold: true },
                { text: stu.name },
                { text: stu.registerNumber },
                { text: stu.department },
                {
                  text: `${stu.bestTestCode !== 'TEST' ? `${stu.bestTestCode} · ` : ''}${stu.bestExamTitle}`,
                },
                { text: String(stu.count), align: 'right' },
                { text: `${stu.bestPct}%`, align: 'right', bold: true, color: PAL.greenInk },
                { text: `${stu.avgPct}%`, align: 'right', bold: true, color: PAL.blueInk },
              ])}
            />
          </PreviewSectionFrame>
        )}

        {has('overall_watchlist') && m.lowPerformers.length > 0 && (
          <PreviewSectionFrame
            section={sec('overall_watchlist')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Academic Support Watchlist"
              caption="Students scoring below 60% or showing significant decline"
              dotColor={PAL.red}
            />
            <PdfTablePreview
              headBg={PAL.redBg}
              headColor={PAL.redInk}
              head={['Student Name', 'Register No.', 'Completed Tests', 'Cumulative Avg %']}
              rows={m.lowPerformers.map((stu) => [
                { text: stu.name },
                { text: stu.registerNumber },
                { text: String(stu.count), align: 'right' },
                { text: `${stu.avgPct}%`, align: 'right', bold: true, color: PAL.redInk },
              ])}
            />
          </PreviewSectionFrame>
        )}

        {has('overall_subject_summary') && m.subjectStats.length > 0 && (
          <PreviewSectionFrame
            section={sec('overall_subject_summary')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Subject Performance Summary"
              caption="Mean score and pass rate breakdown per subject"
              dotColor={PAL.blue}
            />
            <PdfTablePreview
              head={['Subject', 'Attempts', 'Mean Score %', 'Pass Rate %']}
              rows={m.subjectStats.map((s) => [
                { text: s.subject },
                { text: String(s.attempts), align: 'right' },
                { text: `${s.avgPct}%`, align: 'right', bold: true, color: PAL.blueInk },
                { text: `${s.passRate}%`, align: 'right', bold: true, color: PAL.greenInk },
              ])}
            />
          </PreviewSectionFrame>
        )}

        {has('overall_stress') && m.cohortStress && m.cohortStress.evaluatedStudents > 0 && (
          <PreviewSectionFrame
            section={sec('overall_stress')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Cohort Stress Level & Management Analysis"
              caption={`Mean Stress ${m.cohortStress.avgStressScore}/100 (${m.cohortStress.avgStressBand}) | Mean Composure ${m.cohortStress.avgManagementScore}/100 (${m.cohortStress.avgManagementTier})`}
              dotColor={PAL.blue}
            />
            <PdfTablePreview
              head={[
                'Student',
                'Register No.',
                'Stress Level',
                'Management Tier',
                'Composure %',
                'Recovery %',
              ]}
              rows={m.cohortStress.studentRows.slice(0, 15).map((r) => [
                { text: r.name },
                { text: r.registerNumber },
                { text: `${r.stressLevelScore} (${r.stressBand})` },
                { text: r.managementTier },
                {
                  text: `${r.managementAbilityScore}%`,
                  align: 'right',
                  bold: true,
                  color: PAL.greenInk,
                },
                { text: `${r.errorRecoveryRate}%`, align: 'right' },
              ])}
            />
          </PreviewSectionFrame>
        )}
      </div>
    );
  };

  const renderStudentBody = (payload: StudentPdfPayload) => {
    const { student, report } = payload;
    const sec = (id: string) => findSection('student', id);

    const dnaCards = compactCards([
      has('student_dna_constellation', 'student-dna-radar')
        ? {
            portionId: 'student-dna-radar',
            title: 'Signature Student Performance DNA',
            caption: 'Compared against cohort average',
            chart: charts['student-dna-radar'] ?? null,
            accent: PAL.blue,
          }
        : null,
      has('student_dna_constellation', 'student-constellation')
        ? {
            portionId: 'student-constellation',
            title: 'Topic Performance Constellation',
            caption: 'Node size & color reflect mastery %',
            chart: charts['student-constellation'] ?? null,
            accent: PAL.green,
          }
        : null,
    ]);

    const trajRow1 = compactCards([
      has('student_trajectory', 'student-journey')
        ? {
            portionId: 'student-journey',
            title: 'Academic Journey Timeline',
            caption: 'Personal scores vs class average',
            chart: charts['student-journey'] ?? null,
            accent: PAL.blue,
          }
        : null,
      has('student_trajectory', 'student-forecast')
        ? {
            portionId: 'student-forecast',
            title: 'Score Trajectory & Forecast',
            caption: 'Cautious linear projection',
            chart: charts['student-forecast'] ?? null,
            accent: PAL.green,
          }
        : null,
    ]);

    const trajRow2 = compactCards([
      has('student_trajectory', 'student-compare-3d')
        ? {
            portionId: 'student-compare-3d',
            title: '3D Score vs. Class Average',
            caption: 'Session-by-session peer comparison',
            chart: charts['student-compare-3d'] ?? null,
            accent: PAL.blue,
          }
        : null,
      has('student_trajectory', 'student-grade-3d')
        ? {
            portionId: 'student-grade-3d',
            title: '3D Personal Grade Spread',
            caption: `Mean ${report.meanPct}% across tests`,
            chart: charts['student-grade-3d'] ?? null,
            accent: PAL.green,
          }
        : null,
    ]);

    const diagRow1 = compactCards([
      has('student_diagnostics', 'student-bubble')
        ? {
            portionId: 'student-bubble',
            title: 'Question Intelligence Bubble Map',
            caption: 'Marks weight vs accuracy',
            chart: charts['student-bubble'] ?? null,
            accent: PAL.blue,
          }
        : null,
      has('student_diagnostics', 'student-sankey')
        ? {
            portionId: 'student-sankey',
            title: 'Answer Behaviour Flow',
            caption: 'Attempted to outcome distribution',
            chart: charts['student-sankey'] ?? null,
            accent: PAL.green,
          }
        : null,
    ]);

    const diagRow2 = compactCards([
      has('student_diagnostics', 'student-waterfall')
        ? {
            portionId: 'student-waterfall',
            title: 'Marks Contribution Waterfall',
            caption: 'Cumulative marks by topic',
            chart: charts['student-waterfall'] ?? null,
            accent: PAL.blue,
          }
        : null,
      has('student_diagnostics', 'student-quadrant')
        ? {
            portionId: 'student-quadrant',
            title: 'Speed vs. Accuracy Matrix',
            caption: 'Question response time vs correctness',
            chart: charts['student-quadrant'] ?? null,
            accent: PAL.yellow,
          }
        : null,
    ]);

    const stressCards = compactCards([
      has('student_stress', 'student-stress-card')
        ? {
            portionId: 'student-stress-card',
            title: 'Stress Management Ability',
            caption: `${report.stressProfile.managementTier} (${report.stressProfile.managementAbilityScore}/100)`,
            chart: charts['student-stress-card'] ?? null,
            accent: PAL.green,
          }
        : null,
      has('student_stress', 'student-stress-wave')
        ? {
            portionId: 'student-stress-wave',
            title: 'Inter-Problem Stress Waveform & Answer Outcomes',
            caption: 'Solve-time transitions between problems',
            chart: charts['student-stress-wave'] ?? null,
            accent: PAL.blue,
          }
        : null,
    ]);

    return (
      <div className="space-y-4">
        {has('student_profile_kpis') && (
          <PreviewSectionFrame
            section={sec('student_profile_kpis')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title={`Candidate Profile — ${report.personalityTitle}`}
              caption={report.personalitySummary}
              dotColor={PAL.blue}
            />
            <KpiGrid
              cols={2}
              items={[
                {
                  label: 'Attendance',
                  value: `${student.attendedCount}/${student.eligibleCount}`,
                  sub: `${student.notAppearedCount} examination(s) missed`,
                  accent: PAL.blue,
                },
                {
                  label: 'Cumulative Mean',
                  value: `${report.meanPct}%`,
                  sub: 'Across graded assessments',
                  accent: PAL.blue,
                  valueColor: PAL.blueInk,
                },
                {
                  label: 'Best Performance',
                  value: `${report.bestPct}%`,
                  sub: report.bestExamTitle,
                  accent: PAL.green,
                  valueColor: PAL.greenInk,
                },
                {
                  label: 'Consistency & Streak',
                  value: `${report.consistencyLabel} (±${report.stdDev}%)`,
                  sub: `Pass Streak: ${report.passStreak} | Awards: ${report.awards.length}`,
                  accent: PAL.yellow,
                  valueColor: PAL.yellowInk,
                },
                {
                  label: 'Stress Level',
                  value: `${report.stressProfile.stressLevelScore}/100 (${report.stressProfile.stressBand})`,
                  sub: `Avg Pace Swing: ${report.stressProfile.avgTransitionSwingSec > 0 ? `+/-${report.stressProfile.avgTransitionSwingSec}s` : 'N/A'} | Panic Rushes: ${report.stressProfile.panicRushErrorCount}`,
                  accent: PAL.red,
                  valueColor:
                    report.stressProfile.stressTone === 'positive'
                      ? PAL.greenInk
                      : report.stressProfile.stressTone === 'critical'
                        ? PAL.redInk
                        : PAL.blueInk,
                },
                {
                  label: 'Stress Management Ability',
                  value: `${report.stressProfile.managementAbilityScore}/100 (${report.stressProfile.managementTier})`,
                  sub: `Error Recovery: ${report.stressProfile.errorRecoveryRate}% | Stalls: ${report.stressProfile.overtimeStallCount}`,
                  accent: PAL.green,
                  valueColor: PAL.greenInk,
                },
              ]}
            />
          </PreviewSectionFrame>
        )}

        {has('student_hero') && (
          <PreviewSectionFrame
            section={sec('student_hero')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <HeroBlockPreview
              gaugeChart={charts['student-hero-gauge'] ?? null}
              capturingCharts={capturingCharts}
              title="Personal Performance Intelligence Score"
              subtitle={`Composite index ${report.performanceIndex}/100 (${report.indexDelta > 0 ? '+' : ''}${report.indexDelta} pts recent delta)`}
              accuracy={report.dna.accuracy}
              speed={report.dna.speed}
              consistency={report.dna.consistency}
              improvementDelta={report.improvementDelta}
            />
          </PreviewSectionFrame>
        )}

        {dnaCards.length > 0 && (
          <PreviewSectionFrame
            section={sec('student_dna_constellation')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Cognitive Skill DNA & Topic Constellation"
              caption="6-axis profile vs cohort benchmark and subject/topic mastery nodes"
              dotColor={PAL.blue}
            />
            <ChartCardsGrid
              section={sec('student_dna_constellation')}
              cards={dnaCards}
              capturingCharts={capturingCharts}
              disabled={disabled}
              onRemovePortion={onRemovePortion}
            />
          </PreviewSectionFrame>
        )}

        {has('student_calendar') && (
          <PreviewSectionFrame
            section={sec('student_calendar')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <CalendarTilesPreview
              heading="Personal Examination Activity Calendar"
              entries={payload.calendarEntries}
            />
          </PreviewSectionFrame>
        )}

        {has('student_action_plan') && (
          <PreviewSectionFrame
            section={sec('student_action_plan')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Strengths, Learning Behaviour & Personalized Action Plan"
              caption="Actionable guidance tailored from attempt history"
              dotColor={PAL.green}
            />
            <PdfTablePreview
              head={['Core Strengths & Learning Behaviour', 'Personalized Action Plan']}
              rows={[
                [
                  {
                    text: [
                      ...report.strengths.map((s) => `* ${s}`),
                      ...report.learningBehaviour.map((l) => `> ${l}`),
                    ].join('\n'),
                  },
                  {
                    text: report.actionPlan.map((step, i) => `${i + 1}. ${step}`).join('\n'),
                  },
                ],
              ]}
            />
          </PreviewSectionFrame>
        )}

        {has('student_gaps') && report.gaps.length > 0 && (
          <PreviewSectionFrame
            section={sec('student_gaps')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Automated Gap Identification"
              caption="Targeted concepts or pacing metrics below benchmark"
              dotColor={PAL.red}
            />
            <PdfTablePreview
              headBg={PAL.yellowBg}
              headColor={PAL.yellowInk}
              head={['Priority Area', 'Severity', 'Observed', 'Benchmark', 'Recommendation']}
              rows={report.gaps.map((g) => [
                { text: g.title },
                {
                  text: g.severity.toUpperCase(),
                  bold: true,
                  color: g.severity.toUpperCase() === 'HIGH' ? PAL.redInk : PAL.yellowInk,
                },
                { text: g.actualLabel },
                { text: g.referenceLabel },
                { text: g.recommendation },
              ])}
            />
          </PreviewSectionFrame>
        )}

        {has('student_insights') && report.insights.length > 0 && (
          <PreviewSectionFrame
            section={sec('student_insights')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <InsightsListPreview
              heading="Personal Intelligence Insights Feed"
              insights={report.insights}
            />
          </PreviewSectionFrame>
        )}

        {has('student_awards') && report.awards.length > 0 && (
          <PreviewSectionFrame
            section={sec('student_awards')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Achievement Universe"
              caption={`${report.awards.length} verified academic distinction(s) unlocked`}
              dotColor={PAL.yellow}
            />
            <PdfTablePreview
              head={['Tier', 'Scope', 'Distinction Title', 'Metric', 'Evidence']}
              rows={report.awards.map((aw) => [
                {
                  text: aw.tier,
                  bold: true,
                  bg:
                    aw.tier === 'Gold'
                      ? PAL.yellowBg
                      : aw.tier === 'Silver'
                        ? PAL.blueBg
                        : PAL.greenBg,
                  color:
                    aw.tier === 'Gold'
                      ? PAL.yellowInk
                      : aw.tier === 'Silver'
                        ? PAL.blueInk
                        : PAL.greenInk,
                },
                { text: aw.scope },
                { text: aw.title },
                { text: aw.metricBadge },
                { text: aw.reason },
              ])}
            />
          </PreviewSectionFrame>
        )}

        {has('student_snake') && (
          <PreviewSectionFrame
            section={sec('student_snake')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <ChartCardsGrid
              section={sec('student_snake')}
              cards={[
                {
                  portionId: 'student-snake',
                  title: 'Cross-Session Serpentine Progression Snake',
                  caption: 'Chronological session milestones',
                  chart: charts['student-snake'] ?? null,
                  accent: PAL.blue,
                },
              ]}
              capturingCharts={capturingCharts}
              disabled={disabled}
              onRemovePortion={() => onRemoveSection(sec('student_snake'))}
            />
          </PreviewSectionFrame>
        )}

        {(trajRow1.length > 0 || trajRow2.length > 0) && (
          <PreviewSectionFrame
            section={sec('student_trajectory')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Chronological Trajectory & Forecast"
              caption="Score timeline vs class average and projected next exam band"
              dotColor={PAL.blue}
            />
            <div className="space-y-2.5">
              {trajRow1.length > 0 && (
                <ChartCardsGrid
                  section={sec('student_trajectory')}
                  cards={trajRow1}
                  capturingCharts={capturingCharts}
                  disabled={disabled}
                  onRemovePortion={onRemovePortion}
                />
              )}
              {trajRow2.length > 0 && (
                <ChartCardsGrid
                  section={sec('student_trajectory')}
                  cards={trajRow2}
                  capturingCharts={capturingCharts}
                  disabled={disabled}
                  onRemovePortion={onRemovePortion}
                />
              )}
            </div>
          </PreviewSectionFrame>
        )}

        {(diagRow1.length > 0 || diagRow2.length > 0) && (
          <PreviewSectionFrame
            section={sec('student_diagnostics')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Question-Level Behaviour & Pace Diagnostics"
              caption="Bubble map, response Sankey, topic marks waterfall, and quadrant"
              dotColor={PAL.yellow}
            />
            <div className="space-y-2.5">
              {diagRow1.length > 0 && (
                <ChartCardsGrid
                  section={sec('student_diagnostics')}
                  cards={diagRow1}
                  capturingCharts={capturingCharts}
                  disabled={disabled}
                  onRemovePortion={onRemovePortion}
                />
              )}
              {diagRow2.length > 0 && (
                <ChartCardsGrid
                  section={sec('student_diagnostics')}
                  cards={diagRow2}
                  capturingCharts={capturingCharts}
                  disabled={disabled}
                  onRemovePortion={onRemovePortion}
                />
              )}
            </div>
          </PreviewSectionFrame>
        )}

        {stressCards.length > 0 && (
          <PreviewSectionFrame
            section={sec('student_stress')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Stress Level & Stress Management Analysis"
              caption={report.stressProfile.managementSummary}
              dotColor={PAL.red}
            />
            <ChartCardsGrid
              section={sec('student_stress')}
              cards={stressCards}
              capturingCharts={capturingCharts}
              disabled={disabled}
              onRemovePortion={onRemovePortion}
            />
          </PreviewSectionFrame>
        )}

        {has('student_transcript') && student.testRecords.length > 0 && (
          <PreviewSectionFrame
            section={sec('student_transcript')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Complete Examination Transcript"
              caption="Chronological record across all eligible and completed tests"
              dotColor={PAL.blue}
            />
            <PdfTablePreview
              head={['Session / Test', 'Date', 'Status', 'Marks', 'Score %', 'Class Avg', 'Rank']}
              rows={student.testRecords.map((rec) => {
                const cAvg = payload.examClassAvgMap.get(rec.examId);
                return [
                  {
                    text: `${rec.testCode !== '—' ? `${rec.testCode} · ` : ''}${rec.examTitle}`,
                  },
                  { text: rec.examDate },
                  { text: rec.status },
                  {
                    text: rec.marksObtained !== null ? `${rec.marksObtained}/${rec.maxMarks}` : '—',
                    align: 'right',
                  },
                  {
                    text: rec.percentage !== null ? `${rec.percentage}%` : '—',
                    align: 'right',
                    bold: true,
                    color: PAL.blueInk,
                  },
                  { text: cAvg !== undefined ? `${cAvg}%` : '—', align: 'right' },
                  {
                    text: rec.rank ? `#${rec.rank}/${rec.totalCandidates}` : '—',
                    align: 'right',
                    bold: true,
                    color: PAL.yellowInk,
                  },
                ];
              })}
            />
          </PreviewSectionFrame>
        )}
      </div>
    );
  };

  const renderSessionBody = (payload: SessionPdfPayload) => {
    const { session: s } = payload;
    const ex = s.ex;
    const passThresh = ex.passingPercentage ?? 40;
    const sec = (id: string) => findSection('session', id);

    const hasBenchmarks = has('session_benchmarks_scatter', 'session_benchmarks');
    const hasScatter = has('session_benchmarks_scatter', 'session-scatter');

    const sessDistCards = compactCards([
      has('session_distribution', 'session-pass-donut')
        ? {
            portionId: 'session-pass-donut',
            title: '3D Session Pass / Fail Split',
            caption: `${s.passRate}% pass rate`,
            chart: charts['session-pass-donut'] ?? null,
            accent: PAL.green,
          }
        : null,
      has('session_distribution', 'session-grade-3d')
        ? {
            portionId: 'session-grade-3d',
            title: '3D Session Grade Columns',
            caption: 'A+ through F distribution',
            chart: charts['session-grade-3d'] ?? null,
            accent: PAL.blue,
          }
        : null,
      has('session_distribution', 'session-buckets-3d')
        ? {
            portionId: 'session-buckets-3d',
            title: '3D Session Score Brackets',
            caption: 'Candidate percentage ranges',
            chart: charts['session-buckets-3d'] ?? null,
            accent: PAL.yellow,
          }
        : null,
    ]);

    const sessDiagRow1 = compactCards([
      has('session_diagnostics', 'session-snake')
        ? {
            portionId: 'session-snake',
            title: 'Cohort Q1–Qn Serpentine Difficulty Flow',
            caption: 'Class accuracy across sequential questions',
            chart: charts['session-snake'] ?? null,
            accent: PAL.blue,
          }
        : null,
      has('session_diagnostics', 'session-topic-radar')
        ? {
            portionId: 'session-topic-radar',
            title: 'Topic Skill Radar (Class Mean vs 75% Target)',
            caption: 'Cohort topic balance',
            chart: charts['session-topic-radar'] ?? null,
            accent: PAL.green,
          }
        : null,
    ]);

    const sessDiagRow2 = compactCards([
      has('session_diagnostics', 'session-bubble')
        ? {
            portionId: 'session-bubble',
            title: 'Cohort Question Intelligence Bubble Map (Q1–Qn)',
            caption: 'Size = marks, Color = accuracy',
            chart: charts['session-bubble'] ?? null,
            accent: PAL.blue,
          }
        : null,
      has('session_diagnostics', 'session-sankey')
        ? {
            portionId: 'session-sankey',
            title: 'Entire Test Answer Behaviour Flow',
            caption: 'Attempted vs skipped states',
            chart: charts['session-sankey'] ?? null,
            accent: PAL.green,
          }
        : null,
    ]);

    const sessDiagRow3 = compactCards([
      has('session_diagnostics', 'session-waterfall')
        ? {
            portionId: 'session-waterfall',
            title: 'Topic / Question Type Contribution to Class Mean',
            caption: 'Marks waterfall across topics',
            chart: charts['session-waterfall'] ?? null,
            accent: PAL.blue,
          }
        : null,
      has('session_diagnostics', 'session-quadrant')
        ? {
            portionId: 'session-quadrant',
            title: 'Candidate Speed vs. Accuracy Matrix',
            caption: 'Response pace vs accuracy quadrants',
            chart: charts['session-quadrant'] ?? null,
            accent: PAL.yellow,
          }
        : null,
    ]);

    const passedCandidates = s.rankedCandidates.filter((r) => r.passed);
    const failedCandidates = s.rankedCandidates.filter((r) => !r.passed);

    return (
      <div className="space-y-4">
        {has('session_hero') && (
          <PreviewSectionFrame
            section={sec('session_hero')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <HeroBlockPreview
              gaugeChart={charts['session-hero-gauge'] ?? null}
              capturingCharts={capturingCharts}
              title="Entire Test Cohort Intelligence Index"
              subtitle={`${s.totalSubCount} submitted out of ${s.eligibleCount} eligible candidates`}
              accuracy={s.cohortIntel.dna.accuracy}
              speed={s.cohortIntel.dna.speed}
              consistency={s.cohortIntel.dna.consistency}
              improvementDelta={round1(s.classAvgPct - passThresh)}
            />
          </PreviewSectionFrame>
        )}

        {has('session_kpis') && (
          <PreviewSectionFrame
            section={sec('session_kpis')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <KpiGrid
              cols={3}
              items={[
                {
                  label: 'Attendance',
                  value: `${s.totalSubCount}/${s.eligibleCount}`,
                  sub: 'Candidates submitted',
                  accent: PAL.blue,
                },
                {
                  label: 'Cohort Pass Rate',
                  value: `${s.passRate}%`,
                  sub: `${s.passCount} passed | ${s.failCount} failed`,
                  accent: PAL.green,
                  valueColor: PAL.greenInk,
                },
                {
                  label: 'Class Average',
                  value: `${s.classAvgPct}%`,
                  sub: `${s.classAvgMarks} / ${s.maxMarks} marks`,
                  accent: PAL.blue,
                  valueColor: PAL.blueInk,
                },
                {
                  label: 'Highest Score',
                  value: `${s.highestPct}%`,
                  sub: `${s.highestMarks} / ${s.maxMarks} marks`,
                  accent: PAL.yellow,
                  valueColor: PAL.yellowInk,
                },
                {
                  label: 'Lowest Score',
                  value: `${s.lowestPct}%`,
                  sub: 'Cohort spread floor',
                  accent: PAL.red,
                  valueColor: PAL.redInk,
                },
                {
                  label: 'Avg Duration',
                  value: `${s.classAvgDurationMin}m`,
                  sub: `Time limit: ${ex.durationMinutes}m`,
                  accent: PAL.green,
                  valueColor: PAL.blueInk,
                },
              ]}
            />
          </PreviewSectionFrame>
        )}

        {has('session_top3') && s.top3Ranks.length > 0 && (
          <PreviewSectionFrame
            section={sec('session_top3')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title={`Top 3 Rank Holders — ${ex.testCode || ex.title}`}
              caption="Highest achieving candidates ranked by marks obtained and completion speed"
              dotColor={PAL.yellow}
            />
            <KpiGrid
              cols={s.top3Ranks.length === 1 ? 1 : s.top3Ranks.length === 2 ? 2 : 3}
              items={s.top3Ranks.map((entry, idx) => ({
                label: `${idx === 0 ? '1st Rank' : idx === 1 ? '2nd Rank' : '3rd Rank'} · Grade ${entry.grade}`,
                value: `${entry.sub.studentName} (${entry.pct}%)`,
                sub: `${entry.sub.registerNumber} | ${entry.marks}/${entry.maxMarks} marks | ${entry.durationMin}m`,
                accent: idx === 0 ? PAL.yellow : idx === 1 ? PAL.blue : PAL.green,
                valueColor:
                  idx === 0 ? PAL.yellowInk : idx === 1 ? PAL.blueInk : PAL.greenInk,
              }))}
            />
          </PreviewSectionFrame>
        )}

        {has('session_movement') && s.movementSummary && (
          <PreviewSectionFrame
            section={sec('session_movement')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Session Performance Movement & Cohort Dynamics"
              caption={s.movementSummary.headline}
              dotColor={PAL.blue}
            />
            <InsightsListPreview
              heading="Analytical Movement Brief"
              insights={[
                {
                  id: 'pdf-mv-brief',
                  tone: s.movementSummary.regimeTone,
                  headline: `${s.movementSummary.regimeLabel}  |  ${s.movementSummary.flowLabel}  |  ${s.movementSummary.paceLabel}`,
                  detail: `${s.movementSummary.summaryParagraph} (Median ${s.movementSummary.medianPct}%, IQR ${s.movementSummary.iqrPct}%, Q1-Q3: ${s.movementSummary.q1Pct}%-${s.movementSummary.q3Pct}%)`,
                  metric:
                    s.movementSummary.meanShiftDelta !== null
                      ? `${s.movementSummary.meanShiftDelta > 0 ? '+' : ''}${s.movementSummary.meanShiftDelta}% shift`
                      : `SD +/-${s.movementSummary.stdDevPct}%`,
                },
              ]}
            />
          </PreviewSectionFrame>
        )}

        {(hasBenchmarks || hasScatter) && (
          <PreviewSectionFrame
            section={sec('session_benchmarks_scatter')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Class Marks Benchmarks & Completion Scatter"
              caption="Class average & topper marks vs maximum score and duration spread"
              dotColor={PAL.blue}
            />
            <div className="space-y-2.5">
              {hasBenchmarks && (
                <div
                  className="group/por pdf-paper-card rounded-lg border p-3 space-y-2.5 hover:border-[#EA4335]/50 transition-colors"
                  style={{ backgroundColor: PAL.white, borderColor: PAL.border }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold" style={{ color: PAL.ink }}>
                      Class Mean &amp; Top Ranker Bullet Gauges
                    </span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        onRemovePortion(sec('session_benchmarks_scatter'), 'session_benchmarks')
                      }
                      style={{
                        backgroundColor: '#FFF5F5',
                        color: PAL.redInk,
                        borderColor: 'rgba(234,67,53,0.35)',
                      }}
                      className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[9.5px] font-semibold opacity-80 group-hover/por:opacity-100 hover:brightness-95 transition-opacity whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                      Remove
                    </button>
                  </div>
                  {[
                    {
                      label: 'Class Mean Marks',
                      value: s.classAvgMarks,
                      max: s.maxMarks,
                      bench: round1((s.maxMarks * passThresh) / 100),
                      color: PAL.blue,
                    },
                    {
                      label: 'Top Ranker Marks',
                      value: s.highestMarks,
                      max: s.maxMarks,
                      bench: s.classAvgMarks,
                      color: PAL.green,
                    },
                  ].map((b) => {
                    const pct = b.max > 0 ? Math.min(100, Math.max(0, (b.value / b.max) * 100)) : 0;
                    const benchPct =
                      b.max > 0 ? Math.min(100, Math.max(0, (b.bench / b.max) * 100)) : 0;
                    return (
                      <div key={b.label} className="space-y-1">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-bold" style={{ color: PAL.ink }}>
                            {b.label}
                          </span>
                          <span className="tabular-nums" style={{ color: PAL.body }}>
                            {b.value} / {b.max} marks (Benchmark: {b.bench})
                          </span>
                        </div>
                        <div
                          className="relative h-2.5 w-full rounded"
                          style={{ backgroundColor: '#F1F5F9' }}
                        >
                          <div
                            className="h-full rounded"
                            style={{ width: `${Math.max(2, pct)}%`, backgroundColor: b.color }}
                          />
                          <div
                            className="absolute -top-0.5 -bottom-0.5 w-0.5"
                            style={{ left: `${benchPct}%`, backgroundColor: PAL.red }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {hasScatter && (
                <ChartCardsGrid
                  section={sec('session_benchmarks_scatter')}
                  cards={[
                    {
                      portionId: 'session-scatter',
                      title: 'Time Spent vs. Score % Scatter',
                      caption: `Pass threshold at ${passThresh}%`,
                      chart: charts['session-scatter'] ?? null,
                      accent: PAL.blue,
                    },
                  ]}
                  capturingCharts={capturingCharts}
                  disabled={disabled}
                  onRemovePortion={onRemovePortion}
                />
              )}
            </div>
          </PreviewSectionFrame>
        )}

        {has('session_insights') && s.sessionInsights.length > 0 && (
          <PreviewSectionFrame
            section={sec('session_insights')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <InsightsListPreview
              heading="Session Cohort Intelligence Feed"
              insights={s.sessionInsights}
            />
          </PreviewSectionFrame>
        )}

        {sessDistCards.length > 0 && (
          <PreviewSectionFrame
            section={sec('session_distribution')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="3D Session Outcome & Grade Distribution"
              caption="Cohort pass split, letter grades, and marks brackets"
              dotColor={PAL.green}
            />
            <ChartCardsGrid
              section={sec('session_distribution')}
              cards={sessDistCards}
              capturingCharts={capturingCharts}
              disabled={disabled}
              onRemovePortion={onRemovePortion}
            />
          </PreviewSectionFrame>
        )}

        {(sessDiagRow1.length > 0 || sessDiagRow2.length > 0 || sessDiagRow3.length > 0) && (
          <PreviewSectionFrame
            section={sec('session_diagnostics')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Question-Level Cohort Diagnostics"
              caption="Serpentine item progression, topic radar, bubble map, Sankey, waterfall & speed matrix"
              dotColor={PAL.blue}
            />
            <div className="space-y-2.5">
              {sessDiagRow1.length > 0 && (
                <ChartCardsGrid
                  section={sec('session_diagnostics')}
                  cards={sessDiagRow1}
                  capturingCharts={capturingCharts}
                  disabled={disabled}
                  onRemovePortion={onRemovePortion}
                />
              )}
              {sessDiagRow2.length > 0 && (
                <ChartCardsGrid
                  section={sec('session_diagnostics')}
                  cards={sessDiagRow2}
                  capturingCharts={capturingCharts}
                  disabled={disabled}
                  onRemovePortion={onRemovePortion}
                />
              )}
              {sessDiagRow3.length > 0 && (
                <ChartCardsGrid
                  section={sec('session_diagnostics')}
                  cards={sessDiagRow3}
                  capturingCharts={capturingCharts}
                  disabled={disabled}
                  onRemovePortion={onRemovePortion}
                />
              )}
            </div>
          </PreviewSectionFrame>
        )}

        {has('session_lowest') && s.lowestRankHolders.length > 0 && (
          <PreviewSectionFrame
            section={sec('session_lowest')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Lowest Rank Holders (Academic Support Priority)"
              caption="Candidates at the bottom of the rank distribution needing follow-up"
              dotColor={PAL.red}
            />
            <PdfTablePreview
              headBg={PAL.redBg}
              headColor={PAL.redInk}
              head={['Rank', 'Student Name', 'Register No.', 'Marks', 'Score %']}
              rows={s.lowestRankHolders.map((entry) => [
                { text: `#${entry.rank}`, align: 'center', bold: true },
                { text: entry.sub.studentName },
                { text: entry.sub.registerNumber },
                { text: `${entry.marks}/${entry.maxMarks}`, align: 'right' },
                { text: `${entry.pct}%`, align: 'right', bold: true, color: PAL.redInk },
              ])}
            />
          </PreviewSectionFrame>
        )}

        {has('session_question_table') &&
          ((s.questionBreakdown && s.questionBreakdown.items.length > 0) ||
            s.cohortIntel.questionItems.length > 0) && (
            <PreviewSectionFrame
              section={sec('session_question_table')}
              disabled={disabled}
              onRemove={onRemoveSection}
            >
              <SectionHeading
                title="Question-by-Question Cohort Performance"
                caption={
                  s.questionBreakdown && s.questionBreakdown.items.length > 0
                    ? 'Average time spent, marks, accuracy %, and Correct / Wrong / Skipped counts'
                    : 'Average marks, cohort accuracy %, and prompt breakdown'
                }
                dotColor={PAL.blue}
              />
              {s.questionBreakdown && s.questionBreakdown.items.length > 0 ? (
                <PdfTablePreview
                  head={[
                    'Q#',
                    'Topic / Type',
                    'Question Prompt',
                    'Avg Marks',
                    'Acc %',
                    'Avg Time',
                    'Correct',
                    'Wrong',
                    'Skipped',
                  ]}
                  rows={s.questionBreakdown.items.map((qi) => [
                    { text: `Q${qi.qNum}`, align: 'center', bold: true },
                    { text: qi.typeLabel },
                    {
                      text:
                        qi.prompt.length > 72
                          ? `${qi.prompt.slice(0, 70)}...`
                          : qi.prompt || 'Stored in Drive',
                    },
                    { text: `${qi.avgMarks}/${qi.maxMarks}`, align: 'right' },
                    {
                      text: `${qi.accuracyPct}%`,
                      align: 'right',
                      bold: true,
                      color:
                        qi.accuracyPct >= 75
                          ? PAL.greenInk
                          : qi.accuracyPct >= 45
                            ? PAL.yellowInk
                            : PAL.redInk,
                    },
                    { text: qi.avgTimeSec > 0 ? `${qi.avgTimeSec}s` : '—', align: 'right' },
                    { text: String(qi.correctCount), align: 'center', bold: true, color: PAL.greenInk },
                    { text: String(qi.wrongCount), align: 'center', bold: true, color: PAL.redInk },
                    { text: String(qi.skippedCount), align: 'center' },
                  ])}
                />
              ) : (
                <PdfTablePreview
                  head={['Q#', 'Type', 'Question Prompt', 'Max', 'Avg Marks', 'Accuracy', 'Avg Time']}
                  rows={s.cohortIntel.questionItems.map((qi) => [
                    { text: `Q${qi.qNum}`, align: 'center', bold: true },
                    { text: qi.typeLabel },
                    {
                      text:
                        qi.prompt.length > 90
                          ? `${qi.prompt.slice(0, 88)}...`
                          : qi.prompt || 'Stored in Drive',
                    },
                    { text: String(qi.maxMarks), align: 'right' },
                    { text: String(qi.marksObtained), align: 'right' },
                    {
                      text: `${qi.accuracyPct}%`,
                      align: 'right',
                      bold: true,
                      color:
                        qi.accuracyPct >= 75
                          ? PAL.greenInk
                          : qi.accuracyPct >= 45
                            ? PAL.yellowInk
                            : PAL.redInk,
                    },
                    { text: qi.timeSec > 0 ? `${qi.timeSec}s` : '—', align: 'right' },
                  ])}
                />
              )}
            </PreviewSectionFrame>
          )}

        {has('session_leaderboard') && s.rankedCandidates.length > 0 && (
          <PreviewSectionFrame
            section={sec('session_leaderboard')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title={`Complete Session Cohort Leaderboard (${s.rankedCandidates.length} Candidates)`}
              caption="Full unclipped rank sheet sorted by marks, percentage, and time taken"
              dotColor={PAL.green}
            />
            <PdfTablePreview
              head={['Rank', 'Student Name', 'Register No.', 'Marks', 'Score %', 'Duration', 'Grade', 'Result']}
              rows={s.rankedCandidates.map((row) => [
                { text: `#${row.rank}`, align: 'center', bold: true },
                { text: row.sub.studentName },
                { text: row.sub.registerNumber },
                { text: `${row.marks}/${row.maxMarks}`, align: 'right' },
                { text: `${row.pct}%`, align: 'right', bold: true, color: PAL.blueInk },
                { text: `${row.durationMin}m`, align: 'right' },
                { text: row.grade, align: 'center', bold: true },
                {
                  text: row.passed ? 'Passed' : 'Needs Support',
                  align: 'right',
                  bold: true,
                  color: row.passed ? PAL.greenInk : PAL.redInk,
                },
              ])}
            />
          </PreviewSectionFrame>
        )}

        {has('session_passed_list') && passedCandidates.length > 0 && (
          <PreviewSectionFrame
            section={sec('session_passed_list')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title={`Passed Students List (${passedCandidates.length})`}
              caption={`Candidates meeting or exceeding the >= ${passThresh}% pass benchmark`}
              dotColor={PAL.green}
            />
            <PdfTablePreview
              headBg={PAL.greenBg}
              headColor={PAL.greenInk}
              head={['Rank', 'Student Name', 'Register No.', 'Marks', 'Score %', 'Duration', 'Grade']}
              rows={passedCandidates.map((row) => [
                { text: `#${row.rank}`, align: 'center', bold: true },
                { text: row.sub.studentName },
                { text: row.sub.registerNumber },
                { text: `${row.marks}/${row.maxMarks}`, align: 'right' },
                { text: `${row.pct}%`, align: 'right', bold: true, color: PAL.greenInk },
                { text: `${row.durationMin}m`, align: 'right' },
                { text: row.grade, align: 'center', bold: true },
              ])}
            />
          </PreviewSectionFrame>
        )}

        {has('session_failed_list') && failedCandidates.length > 0 && (
          <PreviewSectionFrame
            section={sec('session_failed_list')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title={`Failed Students List (${failedCandidates.length})`}
              caption={`Candidates below the ${passThresh}% pass threshold requiring academic support`}
              dotColor={PAL.red}
            />
            <PdfTablePreview
              headBg={PAL.redBg}
              headColor={PAL.redInk}
              head={['Rank', 'Student Name', 'Register No.', 'Marks', 'Score %', 'Gap to Pass', 'Duration']}
              rows={failedCandidates.map((row) => [
                { text: `#${row.rank}`, align: 'center', bold: true },
                { text: row.sub.studentName },
                { text: row.sub.registerNumber },
                { text: `${row.marks}/${row.maxMarks}`, align: 'right' },
                { text: `${row.pct}%`, align: 'right', bold: true, color: PAL.redInk },
                {
                  text: `-${round1(Math.max(0, passThresh - row.pct))}%`,
                  align: 'right',
                  bold: true,
                  color: PAL.redInk,
                },
                { text: `${row.durationMin}m`, align: 'right' },
              ])}
            />
          </PreviewSectionFrame>
        )}

        {has('session_stress') && s.sessionStress && s.sessionStress.studentRows.length > 0 && (
          <PreviewSectionFrame
            section={sec('session_stress')}
            disabled={disabled}
            onRemove={onRemoveSection}
          >
            <SectionHeading
              title="Session Stress Level & Management Analysis"
              caption={`Avg Stress ${s.sessionStress.avgStressScore}/100 (${s.sessionStress.avgStressBand}) | Mean Composure ${s.sessionStress.avgManagementScore}/100`}
              dotColor={PAL.blue}
            />
            <PdfTablePreview
              head={[
                'Student Name',
                'Register No.',
                'Stress Level',
                'Management Tier',
                'Composure %',
                'Recovery %',
              ]}
              rows={s.sessionStress.studentRows.map((r) => [
                { text: r.name },
                { text: r.registerNumber },
                { text: `${r.stressLevelScore} (${r.stressBand})` },
                { text: r.managementTier },
                {
                  text: `${r.managementAbilityScore}%`,
                  align: 'right',
                  bold: true,
                  color: PAL.greenInk,
                },
                { text: `${r.errorRecoveryRate}%`, align: 'right' },
              ])}
            />
          </PreviewSectionFrame>
        )}
      </div>
    );
  };

  return (
    <div
      className="pdf-paper-root mx-auto w-full max-w-[820px] rounded-md border shadow-md overflow-hidden"
      style={{ backgroundColor: PAL.white, borderColor: PAL.border, color: PAL.ink }}
    >
      {/* Top 4-Color Google Accent Bar */}
      <div className="grid grid-cols-4 h-1.5">
        <div style={{ backgroundColor: PAL.blue }} />
        <div style={{ backgroundColor: PAL.red }} />
        <div style={{ backgroundColor: PAL.yellow }} />
        <div style={{ backgroundColor: PAL.green }} />
      </div>

      {/* Document Body */}
      <div className="p-5 sm:p-7 space-y-5">
        {/* PDF Page 1 Cover Banner */}
        <div
          className="pdf-paper-surface rounded-lg border px-4 py-3.5 space-y-1.5"
          style={{ backgroundColor: PAL.surface, borderColor: PAL.border }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1" aria-hidden="true">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: PAL.blue }} />
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: PAL.red }} />
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: PAL.yellow }} />
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: PAL.green }} />
              </div>
              <span
                className="text-[10px] font-bold tracking-wide"
                style={{ color: PAL.blueInk }}
              >
                TALENT-IQ | ACADEMIC INTELLIGENCE REPORT
              </span>
            </div>
            <span className="text-[9.5px] tabular-nums" style={{ color: PAL.muted }}>
              Generated {generatedStr}
            </span>
          </div>

          <h2 className="text-base sm:text-lg font-bold leading-snug" style={{ color: PAL.ink }}>
            {reportTitle}
          </h2>
          <p className="text-[11px] leading-snug" style={{ color: PAL.body }}>
            {reportSubtitle}
          </p>
          <p className="text-[10px] font-bold" style={{ color: PAL.blueInk }}>
            {filterLine}
          </p>
        </div>

        {/* Dynamic Report Body */}
        {preview.level === 'overall' && renderOverallBody(preview.data)}
        {preview.level === 'student' && renderStudentBody(preview.data)}
        {preview.level === 'session' && renderSessionBody(preview.data)}

        {/* PDF Footer Strip */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-[10px]"
          style={{ borderColor: PAL.border, color: PAL.muted }}
        >
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1" aria-hidden="true">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: PAL.blue }} />
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: PAL.red }} />
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: PAL.yellow }} />
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: PAL.green }} />
            </div>
            <span>Talent-IQ Academic Intelligence | {reportTitle}</span>
          </div>
          <span className="font-bold">Live A4 PDF Preview</span>
        </div>
      </div>
    </div>
  );
};
