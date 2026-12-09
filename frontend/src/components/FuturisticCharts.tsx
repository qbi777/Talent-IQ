import React, { useId, useState } from 'react';

/**
 * Google Brand Core Palette + Futuristic Luminous Accents
 */
export const GOOGLE_PALETTE = {
  blue: '#4285F4',
  blueLight: '#60A5FA',
  blueDeep: '#2563EB',
  cyan: '#06B6D4',
  red: '#EA4335',
  redLight: '#FB7185',
  redDeep: '#DC2626',
  yellow: '#FBBC05',
  yellowLight: '#FCD34D',
  amberDeep: '#D97706',
  green: '#34A853',
  greenLight: '#34D399',
  greenDeep: '#15803D',
  indigo: '#6366F1',
  violet: '#8B5CF6',
  teal: '#14B8A6',
} as const;

export const SERIES_PALETTE = [
  { fill: '#4285F4', top: '#7AB0FF', side: '#2563EB', glow: 'rgba(66, 133, 244, 0.35)' }, // Google Blue
  { fill: '#34A853', top: '#6EE798', side: '#15803D', glow: 'rgba(52, 168, 83, 0.35)' }, // Google Green
  { fill: '#FBBC05', top: '#FFE066', side: '#D97706', glow: 'rgba(251, 188, 5, 0.35)' }, // Google Yellow
  { fill: '#EA4335', top: '#FF857A', side: '#B91C1C', glow: 'rgba(234, 67, 53, 0.35)' }, // Google Red
  { fill: '#06B6D4', top: '#67E8F9', side: '#0E7490', glow: 'rgba(6, 182, 212, 0.35)' }, // Futuristic Cyan
  { fill: '#6366F1', top: '#A5B4FC', side: '#4338CA', glow: 'rgba(99, 102, 241, 0.35)' }, // Futuristic Indigo
];

function adjustHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const clamp = (n: number) => Math.max(0, Math.min(255, n));
  const r = clamp((num >> 16) + amount);
  const g = clamp(((num >> 8) & 0xff) + amount);
  const b = clamp((num & 0xff) + amount);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/* ============================================================================
 * 1. 3D Isometric Extruded Bar / Grouped Column Chart
 * ========================================================================== */
export interface Bar3DItem {
  label: string;
  subLabel?: string;
  values: Array<{
    seriesName: string;
    value: number;
    color?: string;
    formatted?: string;
  }>;
  highlight?: boolean;
}

interface Chart3DBarGroupProps {
  data: Bar3DItem[];
  maxValue?: number;
  unitSuffix?: string;
  height?: number;
  showLegend?: boolean;
  onItemClick?: (item: Bar3DItem) => void;
}

export const Chart3DBarGroup: React.FC<Chart3DBarGroupProps> = ({
  data,
  maxValue,
  unitSuffix = '',
  height = 260,
  showLegend = true,
  onItemClick,
}) => {
  const uid = useId().replace(/:/g, '');
  const [hovered, setHovered] = useState<{
    itemIdx: number;
    seriesIdx: number;
    x: number;
    y: number;
  } | null>(null);

  if (data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-[#64748B]">
        No data available for current filter selection.
      </div>
    );
  }

  const seriesNames = data[0]?.values.map((v) => v.seriesName) || [];
  const allVals = data.flatMap((d) => d.values.map((v) => v.value));
  const resolvedMax = Math.max(1, maxValue ?? Math.max(...allVals, 1));
  const yTicks = 4;

  const svgWidth = Math.max(460, data.length * (seriesNames.length > 1 ? 82 : 66) + 70);
  const padLeft = 44;
  const padRight = 24;
  const padTop = 28;
  const padBottom = 52;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const groupW = plotW / data.length;
  const depthX = 8;
  const depthY = 6;

  return (
    <div className="relative w-full">
      {showLegend && seriesNames.length > 1 && (
        <div className="mb-3 flex flex-wrap items-center gap-4 text-[11px] font-medium text-[#475569]">
          {seriesNames.map((name, sIdx) => {
            const explicitColor = data[0]?.values[sIdx]?.color;
            const color = explicitColor || SERIES_PALETTE[sIdx % SERIES_PALETTE.length].fill;
            return (
              <span key={name} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-sm shadow-xs"
                  style={{ backgroundColor: color }}
                />
                {name}
              </span>
            );
          })}
        </div>
      )}

      <div className="relative overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${height}`}
          className="w-full min-w-[380px] select-none"
          role="img"
          aria-label="3D column comparison chart"
        >
          <defs>
            {SERIES_PALETTE.map((pal, idx) => (
              <linearGradient key={idx} id={`barGrad-${uid}-${idx}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={pal.top} />
                <stop offset="55%" stopColor={pal.fill} />
                <stop offset="100%" stopColor={pal.side} />
              </linearGradient>
            ))}
          </defs>

          {/* Subtle perspective floor plate */}
          <polygon
            points={`${padLeft},${padTop + plotH} ${padLeft + depthX * 1.4},${padTop + plotH - depthY * 1.4} ${padLeft + plotW + depthX * 1.4},${padTop + plotH - depthY * 1.4} ${padLeft + plotW},${padTop + plotH}`}
            fill="rgba(66, 133, 244, 0.06)"
          />

          {/* Horizontal Y grid lines */}
          {Array.from({ length: yTicks + 1 }).map((_, idx) => {
            const frac = idx / yTicks;
            const yPos = padTop + plotH - frac * plotH;
            const labelVal = Math.round(resolvedMax * frac);
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={yPos}
                  x2={padLeft + plotW}
                  y2={yPos}
                  stroke={idx === 0 ? 'rgba(15, 23, 42, 0.16)' : 'rgba(15, 23, 42, 0.07)'}
                  strokeDasharray={idx === 0 ? undefined : '3 4'}
                />
                <text
                  x={padLeft - 8}
                  y={yPos + 4}
                  textAnchor="end"
                  className="fill-[#64748B] font-mono text-[10px] tabular-nums"
                >
                  {labelVal}
                  {unitSuffix}
                </text>
              </g>
            );
          })}

          {/* 3D Columns */}
          {data.map((item, gIdx) => {
            const groupCenterX = padLeft + gIdx * groupW + groupW / 2;
            const numBars = item.values.length;
            const singleBarW = Math.min(28, Math.max(12, (groupW * 0.62) / numBars));
            const totalBarsW = numBars * singleBarW + (numBars - 1) * 5;
            const startX = groupCenterX - totalBarsW / 2;

            return (
              <g
                key={`${item.label}-${gIdx}`}
                className={onItemClick ? 'cursor-pointer' : undefined}
                onClick={() => onItemClick?.(item)}
              >
                {item.highlight && (
                  <rect
                    x={groupCenterX - totalBarsW / 2 - 6}
                    y={padTop - 4}
                    width={totalBarsW + depthX + 12}
                    height={plotH + 8}
                    rx={8}
                    fill="rgba(66, 133, 244, 0.06)"
                    stroke="rgba(66, 133, 244, 0.25)"
                    strokeDasharray="3 3"
                  />
                )}

                {item.values.map((valObj, sIdx) => {
                  const baseColor =
                    valObj.color || SERIES_PALETTE[(numBars === 1 ? gIdx : sIdx) % SERIES_PALETTE.length].fill;
                  const topColor = adjustHex(baseColor, 34);
                  const sideColor = adjustHex(baseColor, -34);

                  const clamped = Math.max(0, Math.min(resolvedMax, valObj.value));
                  const barH = Math.max(clamped > 0 ? 4 : 0, (clamped / resolvedMax) * plotH);
                  const bx = startX + sIdx * (singleBarW + 5);
                  const by = padTop + plotH - barH;
                  const isHov = hovered?.itemIdx === gIdx && hovered?.seriesIdx === sIdx;

                  return (
                    <g
                      key={valObj.seriesName}
                      onMouseEnter={() =>
                        setHovered({
                          itemIdx: gIdx,
                          seriesIdx: sIdx,
                          x: bx + singleBarW / 2,
                          y: by,
                        })
                      }
                      onMouseLeave={() => setHovered(null)}
                      style={{
                        transition: 'transform 180ms ease, opacity 180ms ease',
                        opacity: hovered && !isHov ? 0.78 : 1,
                      }}
                    >
                      {/* Base shadow */}
                      {barH > 0 && (
                        <ellipse
                          cx={bx + singleBarW / 2 + 2}
                          cy={padTop + plotH + 2}
                          rx={singleBarW * 0.55}
                          ry={3}
                          fill="rgba(15, 23, 42, 0.09)"
                        />
                      )}

                      {barH > 0 ? (
                        <>
                          {/* Front Face */}
                          <rect
                            x={bx}
                            y={by}
                            width={singleBarW}
                            height={barH}
                            rx={2}
                            fill={baseColor}
                          />
                          {/* Subtle vertical sheen on front face */}
                          <rect
                            x={bx}
                            y={by}
                            width={singleBarW * 0.35}
                            height={barH}
                            fill="rgba(255,255,255,0.18)"
                          />
                          {/* Right 3D Extruded Side Face */}
                          <polygon
                            points={`${bx + singleBarW},${by} ${bx + singleBarW + depthX},${by - depthY} ${bx + singleBarW + depthX},${padTop + plotH - depthY} ${bx + singleBarW},${padTop + plotH}`}
                            fill={sideColor}
                          />
                          {/* Top 3D Parallelogram Cap */}
                          <polygon
                            points={`${bx},${by} ${bx + depthX},${by - depthY} ${bx + singleBarW + depthX},${by - depthY} ${bx + singleBarW},${by}`}
                            fill={topColor}
                          />
                          {/* Crisp highlight rim */}
                          <line
                            x1={bx}
                            y1={by}
                            x2={bx + singleBarW}
                            y2={by}
                            stroke="rgba(255,255,255,0.7)"
                            strokeWidth={1}
                          />
                        </>
                      ) : (
                        <rect
                          x={bx}
                          y={padTop + plotH - 2}
                          width={singleBarW}
                          height={2}
                          fill="rgba(148, 163, 184, 0.45)"
                        />
                      )}

                      {/* Value readout above cap */}
                      <text
                        x={bx + singleBarW / 2 + depthX * 0.45}
                        y={by - depthY - 5}
                        textAnchor="middle"
                        className="fill-[#1E293B] font-mono text-[9.5px] font-semibold tabular-nums"
                      >
                        {valObj.formatted ?? `${Math.round(valObj.value * 10) / 10}${unitSuffix}`}
                      </text>
                    </g>
                  );
                })}

                {/* X-axis label */}
                <text
                  x={groupCenterX}
                  y={padTop + plotH + 17}
                  textAnchor="middle"
                  className={`font-sans text-[10.5px] font-medium ${
                    item.highlight ? 'fill-[#1A73E8] font-bold' : 'fill-[#334155]'
                  }`}
                >
                  {item.label.length > 13 ? `${item.label.slice(0, 12)}…` : item.label}
                </text>
                {item.subLabel && (
                  <text
                    x={groupCenterX}
                    y={padTop + plotH + 30}
                    textAnchor="middle"
                    className="fill-[#64748B] font-mono text-[9px] tabular-nums"
                  >
                    {item.subLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {hovered && data[hovered.itemIdx] && (
          <div
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-xl border border-black/[0.1] bg-white/95 px-3 py-2 text-[11px] text-[#0F172A] shadow-lg backdrop-blur-md"
            style={{
              left: `${(hovered.x / svgWidth) * 100}%`,
              top: `${Math.max(12, ((hovered.y - 14) / height) * 100)}%`,
            }}
          >
            <p className="font-semibold text-[#0F172A]">{data[hovered.itemIdx].label}</p>
            <p className="font-mono text-[#1A73E8] font-semibold tabular-nums">
              {data[hovered.itemIdx].values[hovered.seriesIdx].seriesName}:{' '}
              {data[hovered.itemIdx].values[hovered.seriesIdx].formatted ??
                `${data[hovered.itemIdx].values[hovered.seriesIdx].value}${unitSuffix}`}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. 3D Extruded Donut Chart (Elliptical Isometric Ring)
 * ========================================================================== */
export interface Donut3DSlice {
  label: string;
  value: number;
  color: string;
}

interface Chart3DDonutProps {
  slices: Donut3DSlice[];
  centerPrimary: string;
  centerSecondary: string;
  size?: number;
}

function describeDonutArc(
  cx: number,
  cy: number,
  rxOuter: number,
  ryOuter: number,
  rxInner: number,
  ryInner: number,
  startAngle: number,
  endAngle: number
): string {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const x1 = cx + rxOuter * Math.cos(rad(startAngle));
  const y1 = cy + ryOuter * Math.sin(rad(startAngle));
  const x2 = cx + rxOuter * Math.cos(rad(endAngle));
  const y2 = cy + ryOuter * Math.sin(rad(endAngle));

  const x3 = cx + rxInner * Math.cos(rad(endAngle));
  const y3 = cy + ryInner * Math.sin(rad(endAngle));
  const x4 = cx + rxInner * Math.cos(rad(startAngle));
  const y4 = cy + ryInner * Math.sin(rad(startAngle));

  const largeArc = endAngle - startAngle > 180 ? 1 : 0;

  return [
    `M ${x1} ${y1}`,
    `A ${rxOuter} ${ryOuter} 0 ${largeArc} 1 ${x2} ${y2}`,
    `L ${x3} ${y3}`,
    `A ${rxInner} ${ryInner} 0 ${largeArc} 0 ${x4} ${y4}`,
    'Z',
  ].join(' ');
}

export const Chart3DDonut: React.FC<Chart3DDonutProps> = ({
  slices,
  centerPrimary,
  centerSecondary,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const nonZero = slices.filter((s) => s.value > 0);
  const total = nonZero.reduce((sum, s) => sum + s.value, 0);

  if (total === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-[#64748B]">
        No submission data available yet.
      </div>
    );
  }

  const cx = 135;
  const cy = 92;
  const rxOut = 92;
  const ryOut = 62;
  const rxIn = 52;
  const ryIn = 34;
  const depth = 13;

  let cursorAngle = -90;
  const computed = nonZero.map((slice, idx) => {
    const sweep = (slice.value / total) * 359.6;
    const start = cursorAngle;
    const end = cursorAngle + sweep;
    cursorAngle = end + 0.4;
    return {
      ...slice,
      idx,
      start,
      end,
      pct: Math.round((slice.value / total) * 1000) / 10,
    };
  });

  const hoveredSlice = hoveredIdx !== null ? computed[hoveredIdx] : null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative shrink-0">
        <svg viewBox="0 0 270 196" className="h-[188px] w-[256px] select-none" role="img" aria-label="3D donut chart">
          {/* Soft elliptical ground shadow */}
          <ellipse cx={cx} cy={cy + depth + 10} rx={rxOut * 0.94} ry={ryOut * 0.85} fill="rgba(15, 23, 42, 0.08)" />

          {/* Lower 3D extrusion layers (stacked for smooth bevel wall) */}
          {[depth, depth * 0.66, depth * 0.33].map((offset, layerIdx) => (
            <g key={layerIdx}>
              {computed.map((s) => (
                <path
                  key={`ext-${layerIdx}-${s.label}`}
                  d={describeDonutArc(cx, cy + offset, rxOut, ryOut, rxIn, ryIn, s.start, s.end)}
                  fill={adjustHex(s.color, -38 - layerIdx * 6)}
                />
              ))}
            </g>
          ))}

          {/* Top polished luminous ring faces */}
          {computed.map((s, idx) => {
            const midAngleRad = (((s.start + s.end) / 2) * Math.PI) / 180;
            const popDist = hoveredIdx === idx ? 5 : 0;
            const dx = Math.cos(midAngleRad) * popDist;
            const dy = Math.sin(midAngleRad) * popDist * 0.7;
            return (
              <path
                key={s.label}
                d={describeDonutArc(cx, cy, rxOut, ryOut, rxIn, ryIn, s.start, s.end)}
                fill={s.color}
                stroke="rgba(255,255,255,0.85)"
                strokeWidth={1.2}
                transform={`translate(${dx}, ${dy})`}
                className="cursor-pointer transition-transform duration-150"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            );
          })}

          {/* Inner clean light disc highlight */}
          <ellipse
            cx={cx}
            cy={cy}
            rx={rxIn - 3}
            ry={ryIn - 2}
            fill="#FFFFFF"
            stroke="rgba(15, 23, 42, 0.08)"
            strokeWidth={1}
          />

          <text
            x={cx}
            y={cy - 2}
            textAnchor="middle"
            className="fill-[#0F172A] font-display text-[20px] font-bold tabular-nums"
          >
            {hoveredSlice ? `${hoveredSlice.pct}%` : centerPrimary}
          </text>
          <text
            x={cx}
            y={cy + 14}
            textAnchor="middle"
            className="fill-[#64748B] font-sans text-[10px] font-medium"
          >
            {hoveredSlice ? hoveredSlice.label : centerSecondary}
          </text>
        </svg>
      </div>

      {/* Clean Legend */}
      <div className="flex-1 w-full space-y-2">
        {slices.map((slice) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 1000) / 10 : 0;
          const active = hoveredSlice?.label === slice.label;
          return (
            <div
              key={slice.label}
              onMouseEnter={() => {
                const found = computed.findIndex((c) => c.label === slice.label);
                if (found >= 0) setHoveredIdx(found);
              }}
              onMouseLeave={() => setHoveredIdx(null)}
              className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition-colors ${
                active ? 'bg-[#4285F4]/10' : 'hover:bg-black/[0.03]'
              }`}
            >
              <span className="inline-flex items-center gap-2 font-medium text-[#1E293B]">
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: slice.color }} />
                {slice.label}
              </span>
              <span className="font-mono text-[11px] font-semibold text-[#475569] tabular-nums">
                {slice.value} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. Futuristic Serpentine Snake Chart (Session / Question Flow)
 * ========================================================================== */
export interface SnakeNode {
  id: string;
  label: string;
  subLabel?: string;
  scorePct: number;
  primaryMetric: string; // e.g., "84%" or "2/2"
  secondaryMetric?: string; // e.g., "Rank #3" or "38s"
  statusColor: string;
  delta?: number | null;
  detailLine?: string;
}

interface SnakeTrajectoryChartProps {
  nodes: SnakeNode[];
  onNodeClick?: (node: SnakeNode) => void;
  emptyText?: string;
}

export const SnakeTrajectoryChart: React.FC<SnakeTrajectoryChartProps> = ({
  nodes,
  onNodeClick,
  emptyText = 'Not enough chronological checkpoints yet.',
}) => {
  const uid = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (nodes.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-[#64748B]">{emptyText}</div>
    );
  }

  // Wrap in a crisp boustrophedon (left-to-right then right-to-left) snake layout: max 5 per row
  const perRow = nodes.length <= 4 ? nodes.length : 5;
  const rows: SnakeNode[][] = [];
  for (let i = 0; i < nodes.length; i += perRow) {
    rows.push(nodes.slice(i, i + perRow));
  }

  const svgWidth = 760;
  const marginX = 86;
  const rowHeight = 112;
  const topPad = 52;
  const bottomPad = 48;
  const svgHeight = topPad + (rows.length - 1) * rowHeight + bottomPad;

  interface Positioned {
    node: SnakeNode;
    globalIdx: number;
    x: number;
    y: number;
    rowIdx: number;
  }

  const positioned: Positioned[] = [];
  let gCounter = 0;

  rows.forEach((rowNodes, rowIdx) => {
    const isReversed = rowIdx % 2 === 1;
    const count = rowNodes.length;
    rowNodes.forEach((node, colIdx) => {
      const effectiveCol = isReversed ? perRow - 1 - colIdx : colIdx;
      const denom = Math.max(1, perRow - 1);
      const x =
        perRow === 1
          ? svgWidth / 2
          : marginX + (effectiveCol / denom) * (svgWidth - marginX * 2);
      // Slight vertical score wave inside row (+/- 10px) so performance height feels alive
      const waveOffset = ((50 - Math.min(100, Math.max(0, node.scorePct))) / 100) * 16;
      const y = topPad + rowIdx * rowHeight + waveOffset;
      positioned.push({
        node,
        globalIdx: gCounter++,
        x,
        y,
        rowIdx,
      });
      void count;
    });
  });

  // Build continuous smooth serpentine SVG path connecting every milestone
  const buildSnakePath = (): string => {
    if (positioned.length === 0) return '';
    let d = `M ${positioned[0].x} ${positioned[0].y}`;
    for (let i = 1; i < positioned.length; i++) {
      const prev = positioned[i - 1];
      const curr = positioned[i];
      if (prev.rowIdx === curr.rowIdx) {
        const midX = (prev.x + curr.x) / 2;
        d += ` C ${midX} ${prev.y}, ${midX} ${curr.y}, ${curr.x} ${curr.y}`;
      } else {
        // Smooth U-turn arc around the outer bend of the row
        const isRightTurn = prev.rowIdx % 2 === 0;
        const bendX = isRightTurn ? Math.max(prev.x, curr.x) + 56 : Math.min(prev.x, curr.x) - 56;
        d += ` C ${bendX} ${prev.y}, ${bendX} ${curr.y}, ${curr.x} ${curr.y}`;
      }
    }
    return d;
  };

  const snakePath = buildSnakePath();
  const activeHover = hoveredIdx !== null ? positioned[hoveredIdx] : null;

  return (
    <div className="relative w-full">
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full min-w-[560px] select-none"
          role="img"
          aria-label="Serpentine progression snake chart"
        >
          {/* Google 4-Color Gradient Definition */}
          <defs>
            <linearGradient id={`snakeGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={GOOGLE_PALETTE.blue} />
              <stop offset="35%" stopColor={GOOGLE_PALETTE.red} />
              <stop offset="68%" stopColor={GOOGLE_PALETTE.yellow} />
              <stop offset="100%" stopColor={GOOGLE_PALETTE.green} />
            </linearGradient>
            <filter id={`snakeGlow-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Soft ambient halo path */}
          {positioned.length > 1 && (
            <path
              d={snakePath}
              fill="none"
              stroke={`url(#snakeGrad-${uid})`}
              strokeWidth={14}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.14}
            />
          )}

          {/* Crisp main serpentine ribbon */}
          {positioned.length > 1 && (
            <path
              d={snakePath}
              fill="none"
              stroke={`url(#snakeGrad-${uid})`}
              strokeWidth={4.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              filter={`url(#snakeGlow-${uid})`}
            />
          )}

          {/* Dashed inner track highlight */}
          {positioned.length > 1 && (
            <path
              d={snakePath}
              fill="none"
              stroke="rgba(255,255,255,0.72)"
              strokeWidth={1.2}
              strokeDasharray="5 8"
              strokeLinecap="round"
            />
          )}

          {/* Milestone Nodes */}
          {positioned.map((pos, idx) => {
            const isHov = hoveredIdx === idx;
            const radius = isHov ? 19 : 16;
            const deltaText =
              pos.node.delta !== undefined && pos.node.delta !== null && pos.node.delta !== 0
                ? `${pos.node.delta > 0 ? '+' : ''}${pos.node.delta}%`
                : null;

            return (
              <g
                key={pos.node.id}
                className={onNodeClick ? 'cursor-pointer' : 'cursor-default'}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => onNodeClick?.(pos.node)}
              >
                {/* Outer ring */}
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={radius + 5}
                  fill={pos.node.statusColor}
                  opacity={isHov ? 0.22 : 0.12}
                />
                {/* Main node circle */}
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={radius}
                  fill="#FFFFFF"
                  stroke={pos.node.statusColor}
                  strokeWidth={3.2}
                />
                {/* Score percentage inside node */}
                <text
                  x={pos.x}
                  y={pos.y + 3.5}
                  textAnchor="middle"
                  className="fill-[#0F172A] font-mono text-[10px] font-bold tabular-nums"
                >
                  {pos.node.primaryMetric}
                </text>

                {/* Step badge above-left (Google Blue) */}
                <circle cx={pos.x - 14} cy={pos.y - 14} r={7.5} fill={GOOGLE_PALETTE.blue} />
                <text
                  x={pos.x - 14}
                  y={pos.y - 11}
                  textAnchor="middle"
                  className="fill-white font-mono text-[8px] font-bold tabular-nums"
                >
                  {idx + 1}
                </text>

                {/* Improvement / decline delta tag above-right */}
                {deltaText && (
                  <text
                    x={pos.x + 15}
                    y={pos.y - 14}
                    textAnchor="start"
                    className={`font-mono text-[9px] font-bold tabular-nums ${
                      (pos.node.delta ?? 0) > 0 ? 'fill-[#137333]' : 'fill-[#C5221F]'
                    }`}
                  >
                    {deltaText}
                  </text>
                )}

                {/* Label & secondary metric below node */}
                <text
                  x={pos.x}
                  y={pos.y + 30}
                  textAnchor="middle"
                  className="fill-[#0F172A] font-sans text-[10.5px] font-semibold"
                >
                  {pos.node.label.length > 16 ? `${pos.node.label.slice(0, 15)}…` : pos.node.label}
                </text>
                {(pos.node.secondaryMetric || pos.node.subLabel) && (
                  <text
                    x={pos.x}
                    y={pos.y + 42}
                    textAnchor="middle"
                    className="fill-[#64748B] font-mono text-[9px] tabular-nums"
                  >
                    {pos.node.secondaryMetric || pos.node.subLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {activeHover && (
          <div
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-xl border border-black/[0.1] bg-white/95 px-3 py-2 text-[11px] text-[#0F172A] shadow-lg backdrop-blur-md"
            style={{
              left: `${(activeHover.x / svgWidth) * 100}%`,
              top: `${Math.max(12, ((activeHover.y - 18) / svgHeight) * 100)}%`,
            }}
          >
            <p className="font-semibold text-[#0F172A]">{activeHover.node.label}</p>
            <p className="font-mono text-[#1A73E8] font-semibold tabular-nums">
              {activeHover.node.primaryMetric}
              {activeHover.node.secondaryMetric ? ` · ${activeHover.node.secondaryMetric}` : ''}
            </p>
            {activeHover.node.detailLine && (
              <p className="text-[10px] text-[#64748B] mt-0.5">{activeHover.node.detailLine}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. Topic / Subject Strengths Radar Chart
 * ========================================================================== */
export interface RadarAxisPoint {
  axis: string;
  studentValue: number; // 0..100
  benchmarkValue?: number; // 0..100 (e.g. class avg)
}

interface RadarStrengthChartProps {
  axes: RadarAxisPoint[];
  primaryLabel?: string;
  benchmarkLabel?: string;
}

export const RadarStrengthChart: React.FC<RadarStrengthChartProps> = ({
  axes,
  primaryLabel = 'Performance %',
  benchmarkLabel = 'Class Avg %',
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (axes.length < 3) {
    // Fallback cleanly into crisp horizontal bars when < 3 axes exist
    return (
      <div className="space-y-3 py-2">
        {axes.length === 0 ? (
          <p className="text-xs text-[#64748B] py-6 text-center">
            Topic-level data is not available for this selection yet.
          </p>
        ) : (
          axes.map((ax) => (
            <div key={ax.axis} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#1E293B]">{ax.axis}</span>
                <span className="font-mono text-[11px] text-[#475569] tabular-nums">
                  {ax.studentValue}%
                  {ax.benchmarkValue !== undefined ? ` (Avg ${ax.benchmarkValue}%)` : ''}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden relative">
                <div
                  className="h-full rounded-full bg-[#4285F4]"
                  style={{ width: `${Math.min(100, Math.max(0, ax.studentValue))}%` }}
                />
                {ax.benchmarkValue !== undefined && (
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#34A853]"
                    style={{ left: `${Math.min(100, Math.max(0, ax.benchmarkValue))}%` }}
                    title={`${benchmarkLabel}: ${ax.benchmarkValue}%`}
                  />
                )}
              </div>
            </div>
          ))
        )}
      </div>
    );
  }

  const cx = 175;
  const cy = 128;
  const maxR = 84;
  const count = axes.length;
  const rings = [25, 50, 75, 100];

  const getPoint = (idx: number, val: number) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / count;
    const r = (Math.min(100, Math.max(0, val)) / 100) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const studentPoly = axes
    .map((a, i) => {
      const p = getPoint(i, a.studentValue);
      return `${p.x},${p.y}`;
    })
    .join(' ');

  const hasBenchmark = axes.some((a) => a.benchmarkValue !== undefined);
  const benchmarkPoly = hasBenchmark
    ? axes
        .map((a, i) => {
          const p = getPoint(i, a.benchmarkValue ?? 0);
          return `${p.x},${p.y}`;
        })
        .join(' ')
    : '';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-[#475569]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#4285F4]" />
          {primaryLabel}
        </span>
        {hasBenchmark && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#34A853]" />
            {benchmarkLabel}
          </span>
        )}
      </div>

      <svg viewBox="0 0 350 260" className="w-full max-w-[360px] mx-auto select-none" role="img" aria-label="Topic radar chart">
        {/* Concentric grid polygons */}
        {rings.map((ring) => {
          const poly = axes
            .map((_, i) => {
              const p = getPoint(i, ring);
              return `${p.x},${p.y}`;
            })
            .join(' ');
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

        {/* Axis spokes & labels */}
        {axes.map((ax, i) => {
          const edge = getPoint(i, 100);
          const lbl = getPoint(i, 118);
          return (
            <g key={ax.axis}>
              <line x1={cx} y1={cy} x2={edge.x} y2={edge.y} stroke="rgba(15, 23, 42, 0.08)" />
              <text
                x={lbl.x}
                y={lbl.y + 3}
                textAnchor={lbl.x < cx - 8 ? 'end' : lbl.x > cx + 8 ? 'start' : 'middle'}
                className={`font-sans text-[10px] font-semibold ${
                  hoveredIdx === i ? 'fill-[#1A73E8]' : 'fill-[#334155]'
                }`}
              >
                {ax.axis.length > 14 ? `${ax.axis.slice(0, 13)}…` : ax.axis}
              </text>
            </g>
          );
        })}

        {/* Benchmark polygon */}
        {hasBenchmark && (
          <polygon
            points={benchmarkPoly}
            fill="rgba(52, 168, 83, 0.14)"
            stroke={GOOGLE_PALETTE.green}
            strokeWidth={2}
            strokeDasharray="4 3"
          />
        )}

        {/* Primary polygon */}
        <polygon
          points={studentPoly}
          fill="rgba(66, 133, 244, 0.22)"
          stroke={GOOGLE_PALETTE.blue}
          strokeWidth={2.4}
        />

        {/* Interactive vertices */}
        {axes.map((ax, i) => {
          const p = getPoint(i, ax.studentValue);
          return (
            <g
              key={`pt-${ax.axis}`}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <circle cx={p.x} cy={p.y} r={hoveredIdx === i ? 6 : 4} fill={GOOGLE_PALETTE.blue} stroke="#FFFFFF" strokeWidth={1.5} />
            </g>
          );
        })}
      </svg>

      {hoveredIdx !== null && axes[hoveredIdx] && (
        <div className="rounded-xl border border-black/[0.08] bg-[#F8FAFC] px-3 py-1.5 text-center text-[11px] font-mono text-[#0F172A] tabular-nums">
          {axes[hoveredIdx].axis}: <strong>{axes[hoveredIdx].studentValue}%</strong>
          {axes[hoveredIdx].benchmarkValue !== undefined &&
            ` · ${benchmarkLabel}: ${axes[hoveredIdx].benchmarkValue}%`}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 5. Scatter Plot (Time Spent vs Score %)
 * ========================================================================== */
export interface ScatterPoint {
  id: string;
  label: string;
  xMinutes: number;
  yPct: number;
  passed: boolean;
}

export const ScatterPlotChart: React.FC<{
  points: ScatterPoint[];
  passThresholdPct?: number;
}> = ({ points, passThresholdPct = 40 }) => {
  const [hovered, setHovered] = useState<ScatterPoint | null>(null);

  if (points.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-[#64748B]">
        No timed attempt data available yet.
      </div>
    );
  }

  const w = 520;
  const h = 230;
  const padL = 42;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxMin = Math.max(10, Math.ceil(Math.max(...points.map((p) => p.xMinutes), 10) / 10) * 10);

  const mapX = (m: number) => padL + (Math.min(maxMin, Math.max(0, m)) / maxMin) * plotW;
  const mapY = (pct: number) => padT + plotH - (Math.min(100, Math.max(0, pct)) / 100) * plotH;
  const passY = mapY(passThresholdPct);

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full select-none" role="img" aria-label="Time versus score scatter plot">
        {[0, 25, 50, 75, 100].map((v) => {
          const y = mapY(v);
          return (
            <g key={v}>
              <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="rgba(15,23,42,0.07)" />
              <text x={padL - 6} y={y + 3} textAnchor="end" className="fill-[#64748B] font-mono text-[9.5px] tabular-nums">
                {v}%
              </text>
            </g>
          );
        })}

        {/* Pass Threshold reference line */}
        <line
          x1={padL}
          y1={passY}
          x2={padL + plotW}
          y2={passY}
          stroke={GOOGLE_PALETTE.yellow}
          strokeDasharray="4 4"
          strokeWidth={1.5}
        />
        <text x={padL + plotW - 4} y={passY - 5} textAnchor="end" className="fill-[#B06000] font-mono text-[9px] font-semibold">
          Pass {passThresholdPct}%
        </text>

        {/* X axis labels */}
        {[0, Math.round(maxMin / 2), maxMin].map((m) => (
          <text
            key={m}
            x={mapX(m)}
            y={padT + plotH + 18}
            textAnchor="middle"
            className="fill-[#64748B] font-mono text-[9.5px] tabular-nums"
          >
            {m}m
          </text>
        ))}

        {/* Points */}
        {points.map((pt) => {
          const cx = mapX(pt.xMinutes);
          const cy = mapY(pt.yPct);
          const color = pt.passed ? GOOGLE_PALETTE.green : GOOGLE_PALETTE.red;
          const isHov = hovered?.id === pt.id;
          return (
            <circle
              key={pt.id}
              cx={cx}
              cy={cy}
              r={isHov ? 7 : 4.8}
              fill={color}
              fillOpacity={0.85}
              stroke="#FFFFFF"
              strokeWidth={1.2}
              className="cursor-pointer transition-all"
              onMouseEnter={() => setHovered(pt)}
              onMouseLeave={() => setHovered(null)}
            />
          );
        })}
      </svg>

      {hovered && (
        <div className="mt-1 rounded-xl border border-black/[0.08] bg-[#F8FAFC] px-3 py-1.5 text-[11px] font-mono text-[#0F172A] tabular-nums flex items-center justify-between">
          <span className="font-sans font-semibold">{hovered.label}</span>
          <span>
            Score: <strong>{hovered.yPct}%</strong> · Duration: <strong>{hovered.xMinutes} min</strong>
          </span>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 6. Bullet Gauge (Marks vs Max & Class Avg)
 * ========================================================================== */
export const BulletGaugeBar: React.FC<{
  label: string;
  value: number;
  maxValue: number;
  classAvgValue?: number;
  color?: string;
}> = ({ label, value, maxValue, classAvgValue, color = GOOGLE_PALETTE.blue }) => {
  const safeMax = Math.max(1, maxValue);
  const valPct = Math.min(100, Math.max(0, (value / safeMax) * 100));
  const avgPct =
    classAvgValue !== undefined ? Math.min(100, Math.max(0, (classAvgValue / safeMax) * 100)) : null;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-[#1E293B]">{label}</span>
        <span className="font-mono text-[11px] font-semibold text-[#0F172A] tabular-nums">
          {value} / {maxValue}
          {classAvgValue !== undefined ? ` · Class Avg ${classAvgValue}` : ''}
        </span>
      </div>
      <div className="relative h-4 w-full rounded-full bg-slate-100 overflow-hidden border border-black/[0.06]">
        {/* Band shading */}
        <div className="absolute inset-y-0 left-0 bg-slate-200/50" style={{ width: '60%' }} />
        <div className="absolute inset-y-0 left-0 bg-slate-100" style={{ width: '40%' }} />
        {/* Actual obtained bar */}
        <div
          className="relative h-full rounded-full transition-all duration-500"
          style={{
            width: `${valPct}%`,
            background: `linear-gradient(90deg, ${color}, ${adjustHex(color, 22)})`,
          }}
        />
        {/* Class Avg target marker */}
        {avgPct !== null && (
          <div
            className="absolute top-0.5 bottom-0.5 w-1 rounded-full bg-[#0F172A]"
            style={{ left: `calc(${avgPct}% - 2px)` }}
            title={`Class Avg: ${classAvgValue}`}
          />
        )}
      </div>
    </div>
  );
};
