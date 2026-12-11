import React, { useEffect, useId, useState } from 'react';
import { Award, CheckCircle2, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import type {
  QuestionIntelligenceItem,
  QuestionStressPoint,
  StudentAward,
  StudentDNADimensions,
  StudentStressProfile,
} from '../engines/studentIntelligenceEngine';

/* ============================================================================
 * Live Score Counter Hook (respects prefers-reduced-motion)
 * ========================================================================== */
export function useAnimatedNumber(target: number, decimals = 1, duration = 650): number {
  const [display, setDisplay] = useState<number>(target);

  useEffect(() => {
    if (typeof window === 'undefined') {
      setDisplay(target);
      return;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) {
      setDisplay(target);
      return;
    }

    const startVal = display;
    const diff = target - startVal;
    if (Math.abs(diff) < 0.05) {
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();
    const factor = Math.pow(10, decimals);

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round((startVal + diff * eased) * factor) / factor;
      setDisplay(next);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, decimals, duration]);

  return display;
}

/* ============================================================================
 * 01. Hero Performance Intelligence Radial Gauge (Google Logo Light Palette)
 * ========================================================================== */
export const HeroPerformanceGauge: React.FC<{
  score: number;
  delta?: number;
  accuracy: number;
  speed: number;
  consistency: number;
  improvementDelta: number;
  subtitle?: string;
}> = ({
  score,
  delta = 0,
  accuracy,
  speed,
  consistency,
  improvementDelta,
  subtitle = 'Composite Intelligence Index',
}) => {
  const uid = useId().replace(/:/g, '');
  const animScore = useAnimatedNumber(score, 1);
  const animAcc = useAnimatedNumber(accuracy, 0);
  const animSpeed = useAnimatedNumber(speed, 0);
  const animCons = useAnimatedNumber(consistency, 0);

  const r = 68;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, animScore));
  const dashOffset = circ * (1 - clamped / 100);

  const subMetrics = [
    { label: 'Accuracy', val: animAcc, color: '#34A853' },
    { label: 'Speed', val: animSpeed, color: '#4285F4' },
    { label: 'Consistency', val: animCons, color: '#FBBC05' },
    {
      label: 'Improvement',
      val: Math.max(0, Math.min(100, 50 + improvementDelta * 2)),
      display: improvementDelta > 0 ? `+${improvementDelta}%` : `${improvementDelta}%`,
      color: improvementDelta >= 0 ? '#34A853' : '#EA4335',
    },
  ];

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6 w-full">
      <div className="relative shrink-0">
        <svg viewBox="0 0 176 176" className="h-44 w-44 select-none" role="img" aria-label={`Performance score ${score}`}>
          <defs>
            <linearGradient id={`heroGauge-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#4285F4" />
              <stop offset="40%" stopColor="#34A853" />
              <stop offset="72%" stopColor="#FBBC05" />
              <stop offset="100%" stopColor="#EA4335" />
            </linearGradient>
          </defs>
          <circle
            cx="88"
            cy="88"
            r={r + 10}
            fill="none"
            stroke="rgba(15, 23, 42, 0.08)"
            strokeWidth="1"
            strokeDasharray="3 5"
          />
          <circle
            cx="88"
            cy="88"
            r={r}
            fill="none"
            stroke="rgba(15, 23, 42, 0.08)"
            strokeWidth="12"
          />
          <circle
            cx="88"
            cy="88"
            r={r}
            fill="none"
            stroke={`url(#heroGauge-${uid})`}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 88 88)"
            style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          />
          <text
            x="88"
            y="84"
            textAnchor="middle"
            className="fill-[#0F172A] font-display text-[32px] font-bold tabular-nums"
          >
            {animScore.toFixed(1)}
          </text>
          <text
            x="88"
            y="102"
            textAnchor="middle"
            className="fill-[#64748B] font-sans text-[10px]"
          >
            out of 100
          </text>
          {delta !== 0 && (
            <text
              x="88"
              y="120"
              textAnchor="middle"
              className={`font-mono text-[11px] font-semibold tabular-nums ${
                delta > 0 ? 'fill-[#137333]' : 'fill-[#C5221F]'
              }`}
            >
              {delta > 0 ? `↑ +${delta}` : `↓ ${delta}`} pts
            </text>
          )}
        </svg>
      </div>

      <div className="flex-1 w-full space-y-3">
        <div>
          <p className="text-xs font-semibold text-[#1967D2]">{subtitle}</p>
          <p className="text-[11px] text-[#64748B] mt-0.5">
            Weighted synthesis of marks, precision, response speed, and stability
          </p>
        </div>

        <div className="space-y-2.5">
          {subMetrics.map((m) => (
            <div key={m.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#334155] font-medium">{m.label}</span>
                <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                  {m.display ?? `${Math.round(m.val)}%`}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden border border-black/[0.04]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(4, m.val))}%`, backgroundColor: m.color }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 02. Signature Student Performance DNA (6-Axis Multi-Layer Radar)
 * ========================================================================== */
export const PerformanceDNARadar: React.FC<{
  dna: StudentDNADimensions;
  benchmark?: StudentDNADimensions;
  primaryLabel?: string;
}> = ({ dna, benchmark, primaryLabel = 'Student DNA' }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const axes = [
    { label: 'Accuracy', val: dna.accuracy, bench: benchmark?.accuracy },
    { label: 'Processing Speed', val: dna.speed, bench: benchmark?.speed },
    { label: 'Problem Solving', val: dna.problemSolving, bench: benchmark?.problemSolving },
    { label: 'Logical Reasoning', val: dna.logicalReasoning, bench: benchmark?.logicalReasoning },
    { label: 'Conceptual', val: dna.conceptual, bench: benchmark?.conceptual },
    { label: 'Consistency', val: dna.consistency, bench: benchmark?.consistency },
  ];

  const cx = 185;
  const cy = 136;
  const maxR = 88;
  const rings = [25, 50, 75, 100];

  const pt = (idx: number, val: number) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / axes.length;
    const r = (Math.max(0, Math.min(100, val)) / 100) * maxR;
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  };

  const primaryPoly = axes.map((a, i) => `${pt(i, a.val).x},${pt(i, a.val).y}`).join(' ');
  const benchPoly = benchmark
    ? axes.map((a, i) => `${pt(i, a.bench ?? 0).x},${pt(i, a.bench ?? 0).y}`).join(' ')
    : '';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#475569] font-medium">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#4285F4]" />
          {primaryLabel}
        </span>
        {benchmark && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#34A853]" />
            Cohort Benchmark
          </span>
        )}
      </div>

      <svg viewBox="0 0 370 272" className="w-full max-w-[380px] mx-auto select-none" role="img" aria-label="Student Performance DNA radar">
        {rings.map((ring) => {
          const poly = axes.map((_, i) => `${pt(i, ring).x},${pt(i, ring).y}`).join(' ');
          return (
            <polygon
              key={ring}
              points={poly}
              fill={ring === 100 ? 'rgba(66, 133, 244, 0.04)' : 'none'}
              stroke="rgba(15, 23, 42, 0.09)"
              strokeDasharray={ring < 100 ? '2 3' : undefined}
            />
          );
        })}

        {axes.map((ax, i) => {
          const edge = pt(i, 100);
          const lbl = pt(i, 122);
          return (
            <g key={ax.label}>
              <line x1={cx} y1={cy} x2={edge.x} y2={edge.y} stroke="rgba(15, 23, 42, 0.09)" />
              <text
                x={lbl.x}
                y={lbl.y + 3}
                textAnchor={lbl.x < cx - 8 ? 'end' : lbl.x > cx + 8 ? 'start' : 'middle'}
                className={`font-sans text-[10px] font-semibold ${
                  hoveredIdx === i ? 'fill-[#1967D2]' : 'fill-[#334155]'
                }`}
              >
                {ax.label}
              </text>
            </g>
          );
        })}

        {benchmark && (
          <polygon
            points={benchPoly}
            fill="rgba(52, 168, 83, 0.14)"
            stroke="#34A853"
            strokeWidth={1.8}
            strokeDasharray="4 3"
          />
        )}

        <polygon
          points={primaryPoly}
          fill="rgba(66, 133, 244, 0.22)"
          stroke="#4285F4"
          strokeWidth={2.5}
        />

        {axes.map((ax, i) => {
          const p = pt(i, ax.val);
          return (
            <circle
              key={ax.label}
              cx={p.x}
              cy={p.y}
              r={hoveredIdx === i ? 6.5 : 4.5}
              fill="#4285F4"
              stroke="#FFFFFF"
              strokeWidth={1.8}
              className="cursor-pointer transition-all"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
            />
          );
        })}
      </svg>

      <div className="grid grid-cols-3 gap-2">
        {axes.map((ax, i) => (
          <div
            key={ax.label}
            onMouseEnter={() => setHoveredIdx(i)}
            onMouseLeave={() => setHoveredIdx(null)}
            className={`rounded-lg px-2.5 py-1.5 text-[11px] border transition-colors ${
              hoveredIdx === i
                ? 'border-[#4285F4]/40 bg-[#E8F0FE]'
                : 'border-black/[0.08] bg-[#F8FAFC]'
            }`}
          >
            <p className="text-[#64748B] truncate text-[10px]">{ax.label}</p>
            <p className="font-mono font-bold text-[#0F172A] tabular-nums">{ax.val}%</p>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
 * 03. Academic Journey Multi-Series Interactive Timeline + Session Compare
 * ========================================================================== */
export interface JourneyPoint {
  id: string;
  label: string;
  date: string;
  marksPct: number;
  classAvgPct?: number;
  rank?: number | null;
  totalCandidates?: number;
}

export const AcademicJourneyTimeline: React.FC<{
  points: JourneyPoint[];
  selectedId?: string;
  onSelectPoint?: (point: JourneyPoint) => void;
}> = ({ points, selectedId, onSelectPoint }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [compareMode, setCompareMode] = useState(false);

  if (points.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-[#64748B]">
        No chronological sessions recorded yet.
      </div>
    );
  }

  const w = 680;
  const h = 230;
  const padL = 44;
  const padR = 28;
  const padT = 26;
  const padB = 46;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const getX = (i: number) =>
    points.length === 1 ? padL + plotW / 2 : padL + (i / (points.length - 1)) * plotW;
  const getY = (pct: number) => padT + plotH - (Math.max(0, Math.min(100, pct)) / 100) * plotH;

  const marksPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(p.marksPct)}`)
    .join(' ');
  const areaPath =
    points.length > 1
      ? `${marksPath} L ${getX(points.length - 1)} ${padT + plotH} L ${getX(0)} ${padT + plotH} Z`
      : '';

  const hasAvg = points.some((p) => p.classAvgPct !== undefined);
  const avgPath = hasAvg
    ? points
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(p.classAvgPct ?? p.marksPct)}`)
        .join(' ')
    : '';

  const latest = points[points.length - 1];
  const previous = points.length >= 2 ? points[points.length - 2] : null;
  const activePt =
    hoveredIdx !== null
      ? points[hoveredIdx]
      : points.find((p) => p.id === selectedId) || latest;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-[11px] text-[#475569] font-medium">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#4285F4]" />
            Score %
          </span>
          {hasAvg && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#34A853]" />
              Class Avg %
            </span>
          )}
        </div>

        {previous && (
          <button
            type="button"
            onClick={() => setCompareMode((v) => !v)}
            className={`rounded-lg border px-3 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              compareMode
                ? 'border-[#4285F4]/40 bg-[#E8F0FE] text-[#1967D2]'
                : 'border-black/[0.1] bg-white text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
            }`}
          >
            {compareMode ? 'Hide Comparison Delta' : 'Compare Latest vs Previous'}
          </button>
        )}
      </div>

      {compareMode && previous && (
        <div className="grid grid-cols-3 gap-3 rounded-xl border border-black/[0.08] bg-[#F8FAFC] p-3 text-xs">
          <div>
            <p className="text-[10px] text-[#64748B]">Previous ({previous.label})</p>
            <p className="font-mono text-base font-bold text-[#0F172A] tabular-nums">
              {previous.marksPct}%
            </p>
          </div>
          <div>
            <p className="text-[10px] text-[#64748B]">Latest ({latest.label})</p>
            <p className="font-mono text-base font-bold text-[#1967D2] tabular-nums">
              {latest.marksPct}%
            </p>
          </div>
          <div>
            <p className="text-[10px] text-[#64748B]">Session Shift</p>
            <p
              className={`font-mono text-base font-bold tabular-nums inline-flex items-center gap-1 ${
                latest.marksPct >= previous.marksPct ? 'text-[#137333]' : 'text-[#C5221F]'
              }`}
            >
              {latest.marksPct >= previous.marksPct ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" />
              )}
              {latest.marksPct >= previous.marksPct ? '+' : ''}
              {Math.round((latest.marksPct - previous.marksPct) * 10) / 10}%
            </p>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[460px] select-none" role="img" aria-label="Academic Journey Timeline">
          <defs>
            <linearGradient id="journeyArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(66, 133, 244, 0.24)" />
              <stop offset="100%" stopColor="rgba(66, 133, 244, 0.01)" />
            </linearGradient>
          </defs>

          {[0, 25, 50, 75, 100].map((v) => {
            const y = getY(v);
            return (
              <g key={v}>
                <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="rgba(15,23,42,0.08)" strokeDasharray={v === 0 ? undefined : '3 4'} />
                <text x={padL - 8} y={y + 3} textAnchor="end" className="fill-[#64748B] font-mono text-[9.5px] tabular-nums">
                  {v}%
                </text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill="url(#journeyArea)" />}
          {avgPath && (
            <path d={avgPath} fill="none" stroke="#34A853" strokeWidth={2} strokeDasharray="5 4" />
          )}
          <path d={marksPath} fill="none" stroke="#4285F4" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />

          {points.map((p, i) => {
            const cx = getX(i);
            const cy = getY(p.marksPct);
            const active = activePt?.id === p.id;
            return (
              <g
                key={p.id}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => onSelectPoint?.(p)}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={active ? 7 : 4.8}
                  fill="#4285F4"
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
                <text
                  x={cx}
                  y={cy - 11}
                  textAnchor="middle"
                  className="fill-[#0F172A] font-mono text-[9.5px] font-bold tabular-nums"
                >
                  {p.marksPct}%
                </text>
                <text
                  x={cx}
                  y={padT + plotH + 18}
                  textAnchor="middle"
                  className="fill-[#334155] font-sans text-[10px] font-medium"
                >
                  {p.label.length > 12 ? `${p.label.slice(0, 11)}…` : p.label}
                </text>
                <text
                  x={cx}
                  y={padT + plotH + 31}
                  textAnchor="middle"
                  className="fill-[#64748B] font-mono text-[8.5px] tabular-nums"
                >
                  {p.date}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

/* ============================================================================
 * 04. Question Intelligence Bubble Map (Interactive Exploration)
 * ========================================================================== */
export const QuestionBubbleMap: React.FC<{
  items: QuestionIntelligenceItem[];
  emptyText?: string;
}> = ({ items, emptyText = 'Detailed question-level data is not available for this selection yet.' }) => {
  const [selected, setSelected] = useState<QuestionIntelligenceItem | null>(null);

  if (items.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-[#64748B] text-center px-4">
        {emptyText}
      </div>
    );
  }

  const displayItems = items.slice(0, 48);
  const w = 620;
  const h = 250;
  const padL = 46;
  const padR = 24;
  const padT = 22;
  const padB = 36;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const hasTiming = displayItems.some((q) => q.timeSec > 0);
  const maxTime = Math.max(60, Math.ceil(Math.max(...displayItems.map((q) => q.timeSec), 60) / 30) * 30);
  const maxMarksGlobal = Math.max(1, ...displayItems.map((q) => q.maxMarks));

  const getX = (item: QuestionIntelligenceItem, idx: number) =>
    hasTiming
      ? padL + (Math.min(maxTime, Math.max(0, item.timeSec)) / maxTime) * plotW
      : padL + ((idx + 0.5) / displayItems.length) * plotW;

  const getY = (item: QuestionIntelligenceItem) =>
    padT + plotH - (Math.min(100, Math.max(0, item.accuracyPct)) / 100) * plotH;

  const getColor = (acc: number) => {
    if (acc >= 75) return '#34A853';
    if (acc >= 45) return '#FBBC05';
    return '#EA4335';
  };

  const activeItem = selected || displayItems[0];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
        <span>
          Bubble size = marks weight · Color = accuracy tier · {hasTiming ? 'X = time taken (s)' : 'X = question order'}
        </span>
        <span className="text-[#1967D2] font-semibold">Click any bubble to inspect</span>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full select-none" role="img" aria-label="Question intelligence bubble map">
        {[0, 25, 50, 75, 100].map((v) => {
          const y = padT + plotH - (v / 100) * plotH;
          return (
            <g key={v}>
              <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="rgba(15,23,42,0.08)" />
              <text x={padL - 8} y={y + 3} textAnchor="end" className="fill-[#64748B] font-mono text-[9.5px] tabular-nums">
                {v}%
              </text>
            </g>
          );
        })}

        {hasTiming &&
          [0, Math.round(maxTime / 2), maxTime].map((sec) => (
            <text
              key={sec}
              x={padL + (sec / maxTime) * plotW}
              y={padT + plotH + 18}
              textAnchor="middle"
              className="fill-[#64748B] font-mono text-[9.5px] tabular-nums"
            >
              {sec}s
            </text>
          ))}

        {displayItems.map((item, idx) => {
          const cx = getX(item, idx);
          const cy = getY(item);
          const radius = 6 + (item.maxMarks / maxMarksGlobal) * 10;
          const color = getColor(item.accuracyPct);
          const isSel = activeItem?.id === item.id;
          return (
            <g
              key={item.id}
              className="cursor-pointer"
              onClick={() => setSelected(item)}
            >
              <circle
                cx={cx}
                cy={cy}
                r={isSel ? radius + 3 : radius}
                fill={color}
                fillOpacity={isSel ? 0.96 : 0.84}
                stroke={isSel ? '#1967D2' : '#FFFFFF'}
                strokeWidth={isSel ? 2.5 : 1.5}
              />
              <text
                x={cx}
                y={cy + 3}
                textAnchor="middle"
                className={`${item.accuracyPct >= 45 && item.accuracyPct < 75 ? 'fill-[#0F172A]' : 'fill-white'} font-mono text-[8.5px] font-bold pointer-events-none`}
              >
                Q{item.qNum}
              </text>
            </g>
          );
        })}
      </svg>

      {activeItem && (
        <div className="rounded-xl border border-black/[0.08] bg-[#F8FAFC] p-3.5 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#0F172A]">
              Q{activeItem.qNum} · {activeItem.typeLabel} · {activeItem.testCode}
            </span>
            <span className="font-mono text-[11px] font-semibold text-[#1967D2] tabular-nums">
              Marks: {activeItem.marksObtained}/{activeItem.maxMarks} ({activeItem.accuracyPct}%) ·{' '}
              {activeItem.timeSec > 0 ? `${activeItem.timeSec}s spent` : 'No timer data'}
              {activeItem.attemptsCount !== undefined ? ` · ${activeItem.attemptsCount} responses` : ''}
            </span>
          </div>
          <p className="text-[#475569] text-[11px] leading-relaxed line-clamp-2">
            {activeItem.prompt || 'Question prompt stored in Google Drive QuestionPaper.'}
          </p>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 06. Answer Behaviour Sankey Flow Diagram
 * ========================================================================== */
export const SankeyBehaviourFlow: React.FC<{
  total: number;
  attempted: number;
  skipped: number;
  correct: number;
  partial: number;
  incorrect: number;
  pending: number;
}> = ({ total, attempted, skipped, correct, partial, incorrect, pending }) => {
  if (total === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-[#64748B]">
        No question-level response flow data available yet.
      </div>
    );
  }

  const w = 580;
  const h = 210;
  const boxW = 14;
  const safeTotal = Math.max(1, total);

  const x0 = 96;
  const x1 = 278;
  const x2 = 468;

  const trackH = 148;
  const topY = 28;

  const attH = Math.max(attempted > 0 ? 12 : 0, (attempted / safeTotal) * trackH);
  const skipH = Math.max(skipped > 0 ? 8 : 0, trackH - attH - (skipped > 0 ? 10 : 0));

  const outcomes = [
    { label: 'Correct', count: correct, color: '#34A853' },
    { label: 'Partial', count: partial, color: '#FBBC05' },
    { label: 'Incorrect', count: incorrect, color: '#EA4335' },
    { label: 'Pending', count: pending, color: '#4285F4' },
  ].filter((o) => o.count > 0);

  const safeAtt = Math.max(1, attempted);
  let yCursorOut = topY;
  const outcomeNodes = outcomes.map((o) => {
    const nodeH = Math.max(12, (o.count / safeAtt) * Math.max(20, attH));
    const node = { ...o, y: yCursorOut, h: nodeH };
    yCursorOut += nodeH + 7;
    return node;
  });

  const ribbon = (
    sx: number,
    sy: number,
    sh: number,
    tx: number,
    ty: number,
    th: number,
    color: string
  ) => {
    const mx = (sx + tx) / 2;
    const d = [
      `M ${sx} ${sy}`,
      `C ${mx} ${sy}, ${mx} ${ty}, ${tx} ${ty}`,
      `L ${tx} ${ty + th}`,
      `C ${mx} ${ty + th}, ${mx} ${sy + sh}, ${sx} ${sy + sh}`,
      'Z',
    ].join(' ');
    return <path d={d} fill={color} fillOpacity={0.22} />;
  };

  let attSliceY = topY;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full select-none" role="img" aria-label="Answer behaviour Sankey flow">
      {/* Left -> Middle Ribbons */}
      {attempted > 0 && ribbon(x0 + boxW, topY, attH, x1, topY, attH, '#4285F4')}
      {skipped > 0 &&
        ribbon(x0 + boxW, topY + attH, Math.max(6, trackH - attH), x1, topY + attH + 10, skipH, '#94A3B8')}

      {/* Middle (Attempted) -> Right Outcome Ribbons */}
      {outcomeNodes.map((o) => {
        const sliceH = (o.count / safeAtt) * attH;
        const pathEl = ribbon(x1 + boxW, attSliceY, sliceH, x2, o.y, o.h, o.color);
        attSliceY += sliceH;
        return <React.Fragment key={o.label}>{pathEl}</React.Fragment>;
      })}

      {/* Source Node */}
      <rect x={x0} y={topY} width={boxW} height={trackH} rx={4} fill="#4285F4" />
      <text x={x0 - 8} y={topY + trackH / 2 - 4} textAnchor="end" className="fill-[#0F172A] font-sans text-[11px] font-semibold">
        Questions
      </text>
      <text x={x0 - 8} y={topY + trackH / 2 + 12} textAnchor="end" className="fill-[#1967D2] font-mono text-[11px] font-bold tabular-nums">
        {total}
      </text>

      {/* Mid Nodes */}
      <rect x={x1} y={topY} width={boxW} height={attH} rx={4} fill="#4285F4" />
      <text x={x1 + boxW / 2} y={topY - 8} textAnchor="middle" className="fill-[#334155] font-mono text-[10px] font-semibold tabular-nums">
        Attempted {attempted}
      </text>

      {skipped > 0 && (
        <>
          <rect x={x1} y={topY + attH + 10} width={boxW} height={skipH} rx={4} fill="#94A3B8" />
          <text
            x={x1 + boxW + 8}
            y={topY + attH + 10 + skipH / 2 + 3}
            className="fill-[#64748B] font-mono text-[10px] tabular-nums"
          >
            Skipped ({skipped})
          </text>
        </>
      )}

      {/* Right Outcome Nodes */}
      {outcomeNodes.map((o) => (
        <g key={o.label}>
          <rect x={x2} y={o.y} width={boxW} height={o.h} rx={4} fill={o.color} />
          <text
            x={x2 + boxW + 8}
            y={o.y + o.h / 2 + 3}
            className="fill-[#0F172A] font-sans text-[10.5px] font-semibold tabular-nums"
          >
            {o.label} · {o.count} ({Math.round((o.count / safeTotal) * 100)}%)
          </text>
        </g>
      ))}
    </svg>
  );
};

/* ============================================================================
 * 07. Speed vs. Accuracy 4-Quadrant Scatter Matrix
 * ========================================================================== */
export interface QuadrantPoint {
  id: string;
  label: string;
  subLabel?: string;
  timeSec: number;
  accuracyPct: number;
  passed?: boolean;
}

export const SpeedAccuracyQuadrant: React.FC<{
  points: QuadrantPoint[];
  timeThresholdSec?: number;
  accThresholdPct?: number;
  onPointClick?: (point: QuadrantPoint) => void;
}> = ({ points, timeThresholdSec, accThresholdPct = 60, onPointClick }) => {
  const [hovered, setHovered] = useState<QuadrantPoint | null>(null);

  if (points.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-[#64748B]">
        Timed response metrics will populate this matrix automatically.
      </div>
    );
  }

  const w = 520;
  const h = 236;
  const padL = 44;
  const padR = 20;
  const padT = 20;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const avgTime = points.reduce((s, p) => s + p.timeSec, 0) / points.length;
  const maxTime = Math.max(60, Math.ceil(Math.max(...points.map((p) => p.timeSec), 60) / 20) * 20);
  const midTime = timeThresholdSec ?? Math.max(15, Math.round(avgTime));

  const mapX = (sec: number) => padL + (Math.min(maxTime, Math.max(0, sec)) / maxTime) * plotW;
  const mapY = (acc: number) => padT + plotH - (Math.min(100, Math.max(0, acc)) / 100) * plotH;

  const qx = mapX(midTime);
  const qy = mapY(accThresholdPct);

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full select-none" role="img" aria-label="Speed versus accuracy quadrant matrix">
        {/* Soft Google Quadrant tints */}
        <rect x={padL} y={padT} width={Math.max(0, qx - padL)} height={Math.max(0, qy - padT)} fill="rgba(52, 168, 83, 0.08)" />
        <rect x={qx} y={padT} width={Math.max(0, padL + plotW - qx)} height={Math.max(0, qy - padT)} fill="rgba(66, 133, 244, 0.08)" />
        <rect x={padL} y={qy} width={Math.max(0, qx - padL)} height={Math.max(0, padT + plotH - qy)} fill="rgba(251, 188, 5, 0.1)" />
        <rect x={qx} y={qy} width={Math.max(0, padL + plotW - qx)} height={Math.max(0, padT + plotH - qy)} fill="rgba(234, 67, 53, 0.08)" />

        <line x1={qx} y1={padT} x2={qx} y2={padT + plotH} stroke="rgba(15,23,42,0.18)" strokeDasharray="4 4" />
        <line x1={padL} y1={qy} x2={padL + plotW} y2={qy} stroke="rgba(15,23,42,0.18)" strokeDasharray="4 4" />

        {/* Quadrant labels */}
        <text x={padL + 8} y={padT + 14} className="fill-[#137333] font-sans text-[9.5px] font-semibold">
          Fast &amp; Accurate
        </text>
        <text x={padL + plotW - 8} y={padT + 14} textAnchor="end" className="fill-[#1967D2] font-sans text-[9.5px] font-semibold">
          Slow &amp; Accurate
        </text>
        <text x={padL + 8} y={padT + plotH - 8} className="fill-[#B06000] font-sans text-[9.5px] font-semibold">
          Fast &amp; Inaccurate
        </text>
        <text x={padL + plotW - 8} y={padT + plotH - 8} textAnchor="end" className="fill-[#C5221F] font-sans text-[9.5px] font-semibold">
          Slow &amp; Inaccurate
        </text>

        {[0, 50, 100].map((v) => (
          <text key={v} x={padL - 8} y={mapY(v) + 3} textAnchor="end" className="fill-[#64748B] font-mono text-[9px] tabular-nums">
            {v}%
          </text>
        ))}

        <text x={padL + plotW / 2} y={padT + plotH + 22} textAnchor="middle" className="fill-[#64748B] font-mono text-[9.5px]">
          Time Taken (median {midTime}s)
        </text>

        {points.slice(0, 80).map((pt) => {
          const cx = mapX(pt.timeSec);
          const cy = mapY(pt.accuracyPct);
          const fast = pt.timeSec <= midTime;
          const acc = pt.accuracyPct >= accThresholdPct;
          const fill = fast && acc ? '#34A853' : !fast && acc ? '#4285F4' : fast && !acc ? '#FBBC05' : '#EA4335';
          const isHov = hovered?.id === pt.id;
          return (
            <circle
              key={pt.id}
              cx={cx}
              cy={cy}
              r={isHov ? 7 : 4.8}
              fill={fill}
              stroke="#FFFFFF"
              strokeWidth={1.6}
              className="cursor-pointer transition-all"
              onMouseEnter={() => setHovered(pt)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onPointClick?.(pt)}
            />
          );
        })}
      </svg>

      {hovered && (
        <div className="rounded-xl border border-black/[0.08] bg-[#F8FAFC] px-3 py-2 text-[11px] flex items-center justify-between text-[#0F172A]">
          <span className="font-semibold">{hovered.label}</span>
          <span className="font-mono font-semibold text-[#1967D2] tabular-nums">
            {hovered.accuracyPct}% accuracy · {hovered.timeSec}s
          </span>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 08. Achievement Universe (Gold / Silver / Bronze + Unlock Spotlight)
 * ========================================================================== */
const TIER_STYLES: Record<StudentAward['tier'], { border: string; text: string; accent: string }> = {
  Gold: {
    border: 'border-[#FBBC05]/45 bg-[#FEF7E0]',
    text: 'text-[#B06000]',
    accent: '#FBBC05',
  },
  Silver: {
    border: 'border-[#4285F4]/35 bg-[#E8F0FE]',
    text: 'text-[#1967D2]',
    accent: '#4285F4',
  },
  Bronze: {
    border: 'border-[#34A853]/35 bg-[#E6F4EA]',
    text: 'text-[#137333]',
    accent: '#34A853',
  },
};

export const AchievementUniverse: React.FC<{
  awards: StudentAward[];
}> = ({ awards }) => {
  const [scopeFilter, setScopeFilter] = useState<'All' | 'Overall' | 'Session'>('All');

  const filtered = awards.filter((a) => scopeFilter === 'All' || a.scope === scopeFilter);
  const topSpotlight = filtered[0] || awards[0];

  if (awards.length === 0) {
    return (
      <div className="rounded-2xl border border-black/[0.08] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B]">
        Complete graded sessions to unlock performance badges across speed, accuracy, strategy, and subject mastery.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
          <Award className="h-4 w-4 text-[#FBBC05]" />
          <span className="font-semibold text-[#0F172A]">
            {awards.length} Achievement(s) Unlocked
          </span>
          <span className="text-[#94A3B8]">·</span>
          <span className="font-mono font-semibold text-[#B06000] tabular-nums">
            {awards.filter((a) => a.tier === 'Gold').length} Gold
          </span>
          <span className="text-[#94A3B8]">·</span>
          <span className="font-mono font-semibold text-[#1967D2] tabular-nums">
            {awards.filter((a) => a.tier === 'Silver').length} Silver
          </span>
          <span className="text-[#94A3B8]">·</span>
          <span className="font-mono font-semibold text-[#137333] tabular-nums">
            {awards.filter((a) => a.tier === 'Bronze').length} Bronze
          </span>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-[#F1F5F9] p-1 border border-black/[0.06]">
          {(['All', 'Overall', 'Session'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setScopeFilter(s)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                scopeFilter === s
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Featured Achievement Spotlight */}
      {topSpotlight && (
        <div className="rounded-2xl border border-[#FBBC05]/45 bg-gradient-to-r from-[#FEF7E0] via-white to-[#E8F0FE] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FBBC05]/20 text-[#B06000] border border-[#FBBC05]/40">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#B06000]">
                Top Unlocked Distinction · {topSpotlight.tier} · {topSpotlight.category}
              </p>
              <h4 className="font-display text-base font-bold text-[#0F172A] mt-0.5">
                {topSpotlight.title}
              </h4>
              <p className="text-xs text-[#475569] mt-0.5">{topSpotlight.reason}</p>
            </div>
          </div>
          <span className="font-mono text-sm font-bold text-[#B06000] tabular-nums shrink-0">
            {topSpotlight.metricBadge}
          </span>
        </div>
      )}

      {/* Achievement Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {filtered.map((aw) => {
          const st = TIER_STYLES[aw.tier];
          return (
            <div
              key={aw.id}
              className={`rounded-xl border p-3.5 space-y-1.5 transition-shadow hover:shadow-sm ${st.border}`}
            >
              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <span className={`font-semibold ${st.text}`}>
                  {aw.tier} · {aw.scope}
                </span>
                <span className="font-mono font-bold text-[#0F172A] tabular-nums">{aw.metricBadge}</span>
              </div>
              <p className="font-display text-sm font-bold text-[#0F172A]">{aw.title}</p>
              <p className="text-[11px] text-[#475569] leading-snug">{aw.reason}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
 * 09. Marks Contribution Waterfall Chart
 * ========================================================================== */
export interface WaterfallStep {
  label: string;
  marks: number;
  maxMarks: number;
}

export const MarksWaterfallChart: React.FC<{
  steps: WaterfallStep[];
  unit?: string;
}> = ({ steps, unit = 'm' }) => {
  if (steps.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-[#64748B]">
        Section/topic breakdown will render once question marks are recorded.
      </div>
    );
  }

  const totalObtained = Math.round(steps.reduce((s, x) => s + x.marks, 0) * 10) / 10;
  const totalMax = Math.max(1, Math.round(steps.reduce((s, x) => s + x.maxMarks, 0) * 10) / 10);

  const w = Math.max(460, (steps.length + 1) * 86 + 60);
  const h = 220;
  const padL = 42;
  const padR = 24;
  const padT = 26;
  const padB = 46;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const colW = plotW / (steps.length + 1);
  const barW = Math.min(38, colW * 0.56);

  const scaleY = (v: number) => padT + plotH - (Math.min(totalMax, Math.max(0, v)) / totalMax) * plotH;

  let running = 0;
  const googleCycle = ['#4285F4', '#34A853', '#FBBC05', '#EA4335'];

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[400px] select-none" role="img" aria-label="Marks contribution waterfall chart">
        {[0, 0.5, 1].map((frac) => {
          const val = Math.round(totalMax * frac);
          const y = scaleY(val);
          return (
            <g key={frac}>
              <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="rgba(15,23,42,0.08)" strokeDasharray="3 4" />
              <text x={padL - 6} y={y + 3} textAnchor="end" className="fill-[#64748B] font-mono text-[9.5px] tabular-nums">
                {val}
              </text>
            </g>
          );
        })}

        {steps.map((st, idx) => {
          const prev = running;
          running = Math.min(totalMax, prev + st.marks);
          const yTop = scaleY(running);
          const yBot = scaleY(prev);
          const bh = Math.max(4, yBot - yTop);
          const bx = padL + idx * colW + (colW - barW) / 2;
          const fill = googleCycle[idx % googleCycle.length];

          return (
            <g key={st.label}>
              <rect x={bx} y={yTop} width={barW} height={bh} rx={4} fill={fill} />
              <line
                x1={bx + barW}
                y1={yTop}
                x2={padL + (idx + 1) * colW + (colW - barW) / 2}
                y2={yTop}
                stroke="rgba(15,23,42,0.22)"
                strokeDasharray="2 2"
              />
              <text x={bx + barW / 2} y={yTop - 6} textAnchor="middle" className="fill-[#0F172A] font-mono text-[9.5px] font-bold tabular-nums">
                +{Math.round(st.marks * 10) / 10}
              </text>
              <text x={bx + barW / 2} y={padT + plotH + 16} textAnchor="middle" className="fill-[#475569] font-sans text-[10px]">
                {st.label.length > 11 ? `${st.label.slice(0, 10)}…` : st.label}
              </text>
            </g>
          );
        })}

        {/* Final Total Column */}
        {(() => {
          const idx = steps.length;
          const bx = padL + idx * colW + (colW - barW) / 2;
          const yTop = scaleY(totalObtained);
          const bh = Math.max(4, padT + plotH - yTop);
          return (
            <g>
              <rect x={bx} y={yTop} width={barW} height={bh} rx={4} fill="#34A853" />
              <text x={bx + barW / 2} y={yTop - 6} textAnchor="middle" className="fill-[#137333] font-mono text-[10px] font-bold tabular-nums">
                {totalObtained}/{totalMax}
                {unit === '%' ? '%' : ''}
              </text>
              <text x={bx + barW / 2} y={padT + plotH + 16} textAnchor="middle" className="fill-[#0F172A] font-sans text-[10.5px] font-bold">
                Total
              </text>
            </g>
          );
        })()}
      </svg>
    </div>
  );
};

/* ============================================================================
 * 10. GitHub / LeetCode Style Examination Activity Calendar Heatmap
 * ========================================================================== */
export interface CalendarEntry {
  date: string; // YYYY-MM-DD
  count: number;
  avgPct: number;
  label: string;
}

export const ActivityCalendarHeatmap: React.FC<{
  entries: CalendarEntry[];
}> = ({ entries }) => {
  const [hovered, setHovered] = useState<CalendarEntry | null>(null);

  if (entries.length === 0) {
    return (
      <div className="py-6 text-center text-xs text-[#64748B]">
        No dated examination activity recorded yet.
      </div>
    );
  }

  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));

  const tone = (pct: number) => {
    if (pct >= 80) return 'bg-[#34A853] border-[#2E9448] text-white';
    if (pct >= 60) return 'bg-[#4285F4] border-[#3375E0] text-white';
    if (pct >= 40) return 'bg-[#FBBC05] border-[#E5AA04] text-[#0F172A]';
    return 'bg-[#EA4335] border-[#D63628] text-white';
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {sorted.map((en) => (
          <button
            key={`${en.date}-${en.label}`}
            type="button"
            onMouseEnter={() => setHovered(en)}
            onFocus={() => setHovered(en)}
            onMouseLeave={() => setHovered(null)}
            className={`group relative h-8 min-w-[34px] rounded-lg border px-2 font-mono text-[10px] font-bold transition-transform hover:scale-105 tabular-nums shadow-xs ${tone(en.avgPct)}`}
            title={`${en.date}: ${en.label} (${en.avgPct}%)`}
          >
            {en.date.slice(5)}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
        <span>
          {hovered ? (
            <span className="text-[#0F172A] font-medium">
              {hovered.date} · {hovered.label} ·{' '}
              <span className="font-mono font-bold text-[#1967D2] tabular-nums">{hovered.avgPct}%</span> ({hovered.count} attempt{hovered.count === 1 ? '' : 's'})
            </span>
          ) : (
            `${sorted.length} active examination date(s)`
          )}
        </span>
        <span className="font-mono text-[10px]">Red → Yellow → Blue → Green (Peak)</span>
      </div>
    </div>
  );
};

/* ============================================================================
 * 11. Performance Trajectory & Cautious Forecast Interval
 * ========================================================================== */
export const TrajectoryForecastChart: React.FC<{
  labels: string[];
  actuals: number[];
  projectedNext: number | null;
  lowerBound: number | null;
  upperBound: number | null;
}> = ({ labels, actuals, projectedNext, lowerBound, upperBound }) => {
  if (actuals.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-[#64748B]">
        Complete at least 2 sessions to view trajectory forecasting.
      </div>
    );
  }

  const allLabels = projectedNext !== null ? [...labels, 'Next (Est.)'] : labels;
  const w = 540;
  const h = 210;
  const padL = 42;
  const padR = 28;
  const padT = 22;
  const padB = 38;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const getX = (i: number) =>
    allLabels.length === 1 ? padL + plotW / 2 : padL + (i / (allLabels.length - 1)) * plotW;
  const getY = (pct: number) => padT + plotH - (Math.max(0, Math.min(100, pct)) / 100) * plotH;

  const histPath = actuals
    .map((val, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(val)}`)
    .join(' ');

  const lastIdx = actuals.length - 1;
  const nextIdx = actuals.length;

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full select-none" role="img" aria-label="Performance trajectory with cautious forecast range">
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={padL} y1={getY(v)} x2={padL + plotW} y2={getY(v)} stroke="rgba(15,23,42,0.08)" strokeDasharray="3 4" />
            <text x={padL - 6} y={getY(v) + 3} textAnchor="end" className="fill-[#64748B] font-mono text-[9.5px] tabular-nums">
              {v}%
            </text>
          </g>
        ))}

        {/* Cautious Forecast Confidence Cone */}
        {projectedNext !== null && lowerBound !== null && upperBound !== null && actuals.length >= 2 && (
          <>
            <polygon
              points={`${getX(lastIdx)},${getY(actuals[lastIdx])} ${getX(nextIdx)},${getY(upperBound)} ${getX(nextIdx)},${getY(lowerBound)}`}
              fill="rgba(52, 168, 83, 0.16)"
            />
            <line
              x1={getX(lastIdx)}
              y1={getY(actuals[lastIdx])}
              x2={getX(nextIdx)}
              y2={getY(projectedNext)}
              stroke="#34A853"
              strokeWidth={2.5}
              strokeDasharray="5 4"
            />
            <circle cx={getX(nextIdx)} cy={getY(projectedNext)} r={5.5} fill="#34A853" stroke="#FFFFFF" strokeWidth={2} />
            <text x={getX(nextIdx)} y={getY(upperBound) - 6} textAnchor="middle" className="fill-[#137333] font-mono text-[9.5px] font-bold tabular-nums">
              {lowerBound}–{upperBound}%
            </text>
          </>
        )}

        <path d={histPath} fill="none" stroke="#4285F4" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />

        {actuals.map((v, i) => (
          <g key={`${allLabels[i]}-${i}`}>
            <circle cx={getX(i)} cy={getY(v)} r={4.5} fill="#4285F4" stroke="#FFFFFF" strokeWidth={1.8} />
            <text x={getX(i)} y={getY(v) - 9} textAnchor="middle" className="fill-[#0F172A] font-mono text-[9px] font-bold tabular-nums">
              {v}%
            </text>
          </g>
        ))}

        {allLabels.map((lbl, i) => (
          <text key={`${lbl}-${i}`} x={getX(i)} y={padT + plotH + 18} textAnchor="middle" className="fill-[#475569] font-sans text-[9.5px]">
            {lbl.length > 10 ? `${lbl.slice(0, 9)}…` : lbl}
          </text>
        ))}
      </svg>

      {projectedNext !== null && lowerBound !== null && upperBound !== null && (
        <p className="text-[11px] text-[#475569]">
          Projected next examination range:{' '}
          <span className="font-mono font-bold text-[#137333] tabular-nums">
            {lowerBound}% – {upperBound}%
          </span>{' '}
          (linear estimate {projectedNext}%)
        </p>
      )}
    </div>
  );
};

/* ============================================================================
 * Interactive Subject & Topic Performance Constellation
 * ========================================================================== */
export interface ConstellationNode {
  id: string;
  label: string;
  scorePct: number;
  attempts: number;
}

export const PerformanceConstellation: React.FC<{
  nodes: ConstellationNode[];
  onSelectNode?: (node: ConstellationNode) => void;
}> = ({ nodes, onSelectNode }) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (nodes.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-[#64748B]">
        No subject/topic nodes recorded yet.
      </div>
    );
  }

  const display = nodes.slice(0, 8);
  const w = 440;
  const h = 230;
  const cx = w / 2;
  const cy = h / 2;

  const positioned = display.map((n, idx) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / display.length;
    const orbit = idx % 2 === 0 ? 78 : 60;
    return {
      ...n,
      x: cx + orbit * Math.cos(angle) * 1.45,
      y: cy + orbit * Math.sin(angle),
      r: 10 + (n.scorePct / 100) * 11,
      color: n.scorePct >= 75 ? '#34A853' : n.scorePct >= 50 ? '#4285F4' : '#EA4335',
    };
  });

  const active = positioned.find((n) => n.id === selectedId) || positioned[0];

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full select-none" role="img" aria-label="Skill performance constellation">
        {/* Links to center hub */}
        {positioned.map((n) => (
          <line
            key={`edge-${n.id}`}
            x1={cx}
            y1={cy}
            x2={n.x}
            y2={n.y}
            stroke="rgba(15, 23, 42, 0.12)"
            strokeWidth={1.2}
          />
        ))}
        {/* Adjacent ring links */}
        {positioned.map((n, i) => {
          const next = positioned[(i + 1) % positioned.length];
          return (
            <line
              key={`ring-${n.id}`}
              x1={n.x}
              y1={n.y}
              x2={next.x}
              y2={next.y}
              stroke="rgba(66, 133, 244, 0.16)"
              strokeDasharray="3 3"
            />
          );
        })}

        {/* Central Hub */}
        <circle cx={cx} cy={cy} r={18} fill="#FFFFFF" stroke="#4285F4" strokeWidth={2.5} />
        <text x={cx} y={cy + 3} textAnchor="middle" className="fill-[#1967D2] font-mono text-[9px] font-bold">
          CORE
        </text>

        {positioned.map((n) => {
          const sel = active?.id === n.id;
          return (
            <g
              key={n.id}
              className="cursor-pointer"
              onClick={() => {
                setSelectedId(n.id);
                onSelectNode?.(n);
              }}
            >
              <circle cx={n.x} cy={n.y} r={n.r + 5} fill={n.color} opacity={sel ? 0.24 : 0.1} />
              <circle
                cx={n.x}
                cy={n.y}
                r={n.r}
                fill="#FFFFFF"
                stroke={n.color}
                strokeWidth={sel ? 2.8 : 2}
              />
              <text x={n.x} y={n.y + 3} textAnchor="middle" className="fill-[#0F172A] font-mono text-[9.5px] font-bold tabular-nums">
                {n.scorePct}%
              </text>
              <text x={n.x} y={n.y + n.r + 12} textAnchor="middle" className="fill-[#334155] font-sans text-[9.5px] font-medium">
                {n.label.length > 14 ? `${n.label.slice(0, 13)}…` : n.label}
              </text>
            </g>
          );
        })}
      </svg>

      {active && (
        <div className="rounded-xl border border-black/[0.08] bg-[#F8FAFC] px-3 py-2 text-xs flex items-center justify-between">
          <span className="font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#34A853]" />
            {active.label}
          </span>
          <span className="font-mono text-[11px] font-bold text-[#1967D2] tabular-nums">
            {active.scorePct}% mastery · {active.attempts} attempt(s)
          </span>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * Stress Management Ability Overview & 4-Pillar Composure Card
 * ========================================================================== */
const STRESS_TONE_BADGE: Record<
  StudentStressProfile['stressTone'],
  { bg: string; border: string; text: string; bar: string }
> = {
  positive: {
    bg: 'bg-[#E6F4EA]',
    border: 'border-[#34A853]/35',
    text: 'text-[#137333]',
    bar: '#34A853',
  },
  info: {
    bg: 'bg-[#E8F0FE]',
    border: 'border-[#4285F4]/35',
    text: 'text-[#1967D2]',
    bar: '#4285F4',
  },
  warning: {
    bg: 'bg-[#FEF7E0]',
    border: 'border-[#FBBC05]/45',
    text: 'text-[#B06000]',
    bar: '#FBBC05',
  },
  critical: {
    bg: 'bg-[#FCE8E6]',
    border: 'border-[#EA4335]/35',
    text: 'text-[#C5221F]',
    bar: '#EA4335',
  },
};

export const StressManagementCard: React.FC<{
  profile: StudentStressProfile;
}> = ({ profile }) => {
  const animStress = useAnimatedNumber(profile.stressLevelScore, 1);
  const animMgmt = useAnimatedNumber(profile.managementAbilityScore, 1);
  const tone = STRESS_TONE_BADGE[profile.stressTone];

  const r = 34;
  const circ = 2 * Math.PI * r;
  const mgmtOffset = circ * (1 - Math.max(0, Math.min(100, animMgmt)) / 100);
  const mgmtColor =
    profile.managementAbilityScore >= 78
      ? '#34A853'
      : profile.managementAbilityScore >= 62
        ? '#4285F4'
        : profile.managementAbilityScore >= 45
          ? '#FBBC05'
          : '#EA4335';

  const pillars = [
    {
      label: 'Inter-Problem Pace Stability',
      value: profile.pacingStabilityScore,
      color: '#4285F4',
    },
    {
      label: 'Post-Error Bounce-Back',
      value: profile.errorRecoveryRate,
      color: '#34A853',
    },
    {
      label: 'High-Load / Late Precision',
      value: profile.pressureAccuracyScore,
      color: '#FBBC05',
    },
    {
      label: 'Panic-Rush Impulse Control',
      value: profile.rushControlScore,
      color: profile.rushControlScore >= 70 ? '#34A853' : '#EA4335',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-xl border border-black/[0.08] bg-[#F8FAFC] p-3.5">
        <div className="flex items-center gap-3.5">
          <svg
            viewBox="0 0 88 88"
            className="h-20 w-20 shrink-0 select-none"
            role="img"
            aria-label={`Stress management ability ${profile.managementAbilityScore} out of 100`}
          >
            <circle cx="44" cy="44" r={r} fill="none" stroke="rgba(15,23,42,0.08)" strokeWidth="8" />
            <circle
              cx="44"
              cy="44"
              r={r}
              fill="none"
              stroke={mgmtColor}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={mgmtOffset}
              transform="rotate(-90 44 44)"
              style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
            />
            <text
              x="44"
              y="43"
              textAnchor="middle"
              className="fill-[#0F172A] font-display text-[17px] font-bold tabular-nums"
            >
              {Math.round(animMgmt)}
            </text>
            <text
              x="44"
              y="55"
              textAnchor="middle"
              className="fill-[#64748B] font-mono text-[8.5px]"
            >
              / 100 calm
            </text>
          </svg>

          <div className="space-y-1">
            <p className="text-[11px] font-semibold text-[#64748B]">Stress Management Ability</p>
            <p className="font-display text-base font-bold text-[#0F172A]">
              {profile.managementTier}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums ${tone.bg} ${tone.border} ${tone.text}`}
              >
                Stress Level: {animStress.toFixed(1)}/100 · {profile.stressBand}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Composure Pillars */}
      <div className="space-y-2.5">
        {pillars.map((p) => (
          <div key={p.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#334155] font-medium">{p.label}</span>
              <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                {Math.round(p.value)}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden border border-black/[0.04]">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(4, p.value))}%`, backgroundColor: p.color }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Telemetry Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="rounded-lg border border-black/[0.08] bg-[#F8FAFC] px-2.5 py-2">
          <p className="text-[10px] text-[#64748B]">Avg Pace Swing</p>
          <p className="font-mono font-bold text-[#1967D2] tabular-nums">
            {profile.avgTransitionSwingSec > 0 ? `±${profile.avgTransitionSwingSec}s` : '—'}
          </p>
        </div>
        <div className="rounded-lg border border-black/[0.08] bg-[#F8FAFC] px-2.5 py-2">
          <p className="text-[10px] text-[#64748B]">Error Recovery</p>
          <p className="font-mono font-bold text-[#137333] tabular-nums">
            {profile.postErrorOpportunityCount > 0
              ? `${profile.postErrorRecoveryCount}/${profile.postErrorOpportunityCount}`
              : `${Math.round(profile.errorRecoveryRate)}%`}
          </p>
        </div>
        <div className="rounded-lg border border-black/[0.08] bg-[#F8FAFC] px-2.5 py-2">
          <p className="text-[10px] text-[#64748B]">Panic Rush Errors</p>
          <p
            className={`font-mono font-bold tabular-nums ${
              profile.panicRushErrorCount > 0 ? 'text-[#C5221F]' : 'text-[#137333]'
            }`}
          >
            {profile.panicRushErrorCount}
          </p>
        </div>
        <div className="rounded-lg border border-black/[0.08] bg-[#F8FAFC] px-2.5 py-2">
          <p className="text-[10px] text-[#64748B]">Overtime Stalls</p>
          <p
            className={`font-mono font-bold tabular-nums ${
              profile.overtimeStallCount > 0 ? 'text-[#B06000]' : 'text-[#137333]'
            }`}
          >
            {profile.overtimeStallCount}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-[#4285F4]/25 bg-[#E8F0FE]/60 px-3 py-2.5 text-[11px] text-[#1E293B] space-y-1">
        <p className="font-medium leading-relaxed">{profile.managementSummary}</p>
        <p className="text-[#1967D2] font-semibold">Coaching Cue: {profile.coachingTip}</p>
      </div>
    </div>
  );
};

/* ============================================================================
 * Inter-Problem Stress Level & Solve-Time Transition Waveform (Q1 -> Qn)
 * ========================================================================== */
export const StressTransitionWaveform: React.FC<{
  points: QuestionStressPoint[];
}> = ({ points }) => {
  const [selected, setSelected] = useState<QuestionStressPoint | null>(null);

  if (points.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-[#64748B] text-center px-4">
        Question-by-question timing and answer outcomes will populate the stress waveform automatically.
      </div>
    );
  }

  const w = Math.max(520, points.length * 42 + 76);
  const h = 232;
  const padL = 44;
  const padR = 24;
  const padT = 22;
  const padB = 46;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const getX = (i: number) =>
    points.length === 1 ? padL + plotW / 2 : padL + (i / (points.length - 1)) * plotW;
  const getY = (stress: number) =>
    padT + plotH - (Math.max(0, Math.min(100, stress)) / 100) * plotH;

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(p.stressScore)}`)
    .join(' ');
  const areaPath =
    points.length > 1
      ? `${linePath} L ${getX(points.length - 1)} ${padT + plotH} L ${getX(0)} ${padT + plotH} Z`
      : '';

  const statusColor = (status: QuestionStressPoint['status']) => {
    if (status === 'correct') return '#34A853';
    if (status === 'partial') return '#FBBC05';
    if (status === 'incorrect') return '#EA4335';
    if (status === 'pending') return '#4285F4';
    return '#94A3B8';
  };

  const active = selected && points.some((p) => p.id === selected.id)
    ? selected
    : points[points.length - 1];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#34A853]" />
            Correct
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FBBC05]" />
            Partial
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#EA4335]" />
            Wrong
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#94A3B8]" />
            Skipped
          </span>
        </div>
        <span className="text-[#1967D2] font-semibold">Click any node for transition details</span>
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="w-full min-w-[460px] select-none"
          role="img"
          aria-label="Inter-problem stress level and solve-time waveform"
        >
          {/* Soft Strain Zones */}
          <rect
            x={padL}
            y={getY(100)}
            width={plotW}
            height={getY(60) - getY(100)}
            fill="rgba(234, 67, 53, 0.06)"
          />
          <rect
            x={padL}
            y={getY(60)}
            width={plotW}
            height={getY(30) - getY(60)}
            fill="rgba(251, 188, 5, 0.06)"
          />
          <rect
            x={padL}
            y={getY(30)}
            width={plotW}
            height={getY(0) - getY(30)}
            fill="rgba(52, 168, 83, 0.06)"
          />

          {[0, 30, 60, 100].map((v) => (
            <g key={v}>
              <line
                x1={padL}
                y1={getY(v)}
                x2={padL + plotW}
                y2={getY(v)}
                stroke="rgba(15,23,42,0.09)"
                strokeDasharray={v === 0 ? undefined : '3 4'}
              />
              <text
                x={padL - 7}
                y={getY(v) + 3}
                textAnchor="end"
                className="fill-[#64748B] font-mono text-[9.5px] tabular-nums"
              >
                {v}
              </text>
            </g>
          ))}

          {areaPath && <path d={areaPath} fill="rgba(66, 133, 244, 0.12)" />}
          <path
            d={linePath}
            fill="none"
            stroke="#4285F4"
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {points.map((pt, i) => {
            const cx = getX(i);
            const cy = getY(pt.stressScore);
            const fill = statusColor(pt.status);
            const isSel = active?.id === pt.id;
            return (
              <g
                key={pt.id}
                className="cursor-pointer"
                onClick={() => setSelected(pt)}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSel ? 7 : 5}
                  fill={fill}
                  stroke={isSel ? '#1967D2' : '#FFFFFF'}
                  strokeWidth={isSel ? 2.4 : 1.8}
                />
                <text
                  x={cx}
                  y={cy - 10}
                  textAnchor="middle"
                  className="fill-[#0F172A] font-mono text-[8.5px] font-bold tabular-nums"
                >
                  {Math.round(pt.stressScore)}
                </text>
                <text
                  x={cx}
                  y={padT + plotH + 16}
                  textAnchor="middle"
                  className="fill-[#334155] font-mono text-[9.5px] font-semibold"
                >
                  {pt.label}
                </text>
                <text
                  x={cx}
                  y={padT + plotH + 29}
                  textAnchor="middle"
                  className={`font-mono text-[8.5px] tabular-nums ${
                    pt.timeDeltaPrevSec !== null && Math.abs(pt.timeDeltaPrevSec) > pt.expectedSec * 0.65
                      ? 'fill-[#C5221F] font-bold'
                      : 'fill-[#64748B]'
                  }`}
                >
                  {pt.timeSec > 0 ? `${pt.timeSec}s` : '—'}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {active && (
        <div className="rounded-xl border border-black/[0.08] bg-[#F8FAFC] p-3 text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <p className="font-semibold text-[#0F172A]">
              {active.label} ({active.testCode}) · {active.topic} ·{' '}
              <span className="text-[#1967D2]">{active.pressureDriver}</span>
            </p>
            <p className="text-[11px] text-[#64748B]">
              Solve Time: {active.timeSec > 0 ? `${active.timeSec}s` : 'Untimed'} (target {active.expectedSec}s)
              {active.timeDeltaPrevSec !== null
                ? ` · Step Δt vs prev: ${active.timeDeltaPrevSec > 0 ? '+' : ''}${active.timeDeltaPrevSec}s`
                : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] font-bold tabular-nums">
            <span
              className="rounded-md px-2 py-0.5 text-white capitalize"
              style={{ backgroundColor: statusColor(active.status) }}
            >
              {active.status}
            </span>
            <span className="text-[#0F172A]">Strain {Math.round(active.stressScore)}/100</span>
          </div>
        </div>
      )}
    </div>
  );
};

