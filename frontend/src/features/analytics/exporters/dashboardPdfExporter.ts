import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AdminExamSummary } from '../../../services/api';
import type { Submission } from '../../../types';
import {
  GRADE_ORDER,
  round1,
  type CohortStressSummary,
  type DashboardStudentProfile,
  type GradeLetter,
  type IntelligenceInsightItem,
  type QuestionIntelligenceItem,
  type SessionMovementSummary,
  type SessionQuestionBreakdownResult,
  type StudentIntelligenceReport,
} from '../engines/studentIntelligenceEngine';
import type {
  CalendarEntry,
  WaterfallStep,
} from '../visuals/StudentIntelVisuals';
import { getIncludedChartKeysForLevel } from './pdfSectionCatalog';

/* ============================================================================
 * Google Brand RGB Palette (Light Theme — Crisp Print Contrast)
 * ========================================================================== */
type RGB = [number, number, number];

const G = {
  blue: [66, 133, 244] as RGB,
  blueBg: [232, 240, 254] as RGB,
  blueInk: [25, 103, 210] as RGB,
  red: [234, 67, 53] as RGB,
  redBg: [252, 232, 230] as RGB,
  redInk: [197, 34, 31] as RGB,
  yellow: [251, 188, 5] as RGB,
  yellowBg: [254, 247, 224] as RGB,
  yellowInk: [176, 96, 0] as RGB,
  green: [52, 168, 83] as RGB,
  greenBg: [230, 244, 234] as RGB,
  greenInk: [19, 115, 51] as RGB,
  ink: [15, 23, 42] as RGB,
  body: [51, 65, 85] as RGB,
  muted: [100, 116, 139] as RGB,
  border: [220, 226, 234] as RGB,
  surface: [248, 250, 252] as RGB,
  white: [255, 255, 255] as RGB,
};

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 13;
const CONTENT_W = PAGE_W - MARGIN * 2; // 184mm
const BOTTOM_LIMIT = PAGE_H - 16;

export interface CapturedChart {
  dataUrl: string;
  aspectRatio: number; // width / height
}

type DocWithTable = jsPDF & {
  lastAutoTable?: {
    finalY?: number;
  };
};

/* ============================================================================
 * High-DPI DOM SVG Serializer (Preserves Exact Computed Tailwind Colors & Fonts)
 * ========================================================================== */
const SVG_STYLE_PROPS = [
  'fill',
  'fillOpacity',
  'stroke',
  'strokeWidth',
  'strokeOpacity',
  'strokeDasharray',
  'strokeLinecap',
  'strokeLinejoin',
  'opacity',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'letterSpacing',
  'textAnchor',
  'dominantBaseline',
] as const;

let colorProbeCtx: CanvasRenderingContext2D | null = null;
function normalizeCssColor(val: string): string {
  if (!val || val === 'none' || val === 'transparent' || val.startsWith('url(')) {
    return val;
  }
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(val) || /^rgba?\(/i.test(val)) {
    return val;
  }
  try {
    if (!colorProbeCtx) {
      const c = document.createElement('canvas');
      c.width = 1;
      c.height = 1;
      colorProbeCtx = c.getContext('2d');
    }
    if (colorProbeCtx) {
      colorProbeCtx.fillStyle = '#000000';
      colorProbeCtx.fillStyle = val;
      return colorProbeCtx.fillStyle;
    }
  } catch {
    // ignore fallback
  }
  return val;
}

function findPrimaryChartSvg(container: HTMLElement): SVGSVGElement | null {
  const svgs = Array.from(container.querySelectorAll('svg'));
  if (svgs.length === 0) return null;
  const nonIcon = svgs.filter((el) => {
    const vb = el.getAttribute('viewBox') || '';
    if (vb.trim() === '0 0 24 24') return false;
    const rect = el.getBoundingClientRect();
    return rect.width >= 60 || Boolean(vb);
  });
  const pool = nonIcon.length > 0 ? nonIcon : svgs;
  return pool.reduce((best, cur) => {
    const br = best.getBoundingClientRect();
    const cr = cur.getBoundingClientRect();
    return cr.width * cr.height > br.width * br.height ? cur : best;
  }, pool[0]);
}

export async function captureChartPng(chartKey: string): Promise<CapturedChart | null> {
  const container = document.querySelector(`[data-pdf-chart="${chartKey}"]`) as HTMLElement | null;
  if (!container) return null;
  const svg = findPrimaryChartSvg(container);
  if (!svg) return null;

  const vbAttr = svg.getAttribute('viewBox');
  let vw = 0;
  let vh = 0;
  if (vbAttr) {
    const parts = vbAttr.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      vw = parts[2];
      vh = parts[3];
    }
  }
  const rect = svg.getBoundingClientRect();
  if (!vw || !vh) {
    vw = Math.max(160, Math.round(rect.width || 480));
    vh = Math.max(100, Math.round(rect.height || 240));
  }

  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  clone.setAttribute('width', String(vw));
  clone.setAttribute('height', String(vh));
  if (!clone.getAttribute('viewBox')) {
    clone.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
  }

  // Copy computed styles inline so Tailwind classes render faithfully outside the document
  const srcAll = [svg, ...Array.from(svg.querySelectorAll('*'))];
  const dstAll = [clone, ...Array.from(clone.querySelectorAll('*'))];

  for (let i = 0; i < srcAll.length && i < dstAll.length; i++) {
    const srcEl = srcAll[i] as Element;
    const dstEl = dstAll[i] as SVGElement;
    const cs = window.getComputedStyle(srcEl);
    for (const prop of SVG_STYLE_PROPS) {
      let val = cs[prop];
      if (!val) continue;
      if (prop === 'fill' || prop === 'stroke') {
        val = normalizeCssColor(val);
      }
      if (prop === 'fontFamily') {
        val = 'Helvetica, Arial, sans-serif';
      }
      dstEl.style[prop] = val;
    }
    dstEl.removeAttribute('class');
  }

  // Paint crisp white canvas backing inside SVG
  const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bgRect.setAttribute('x', '0');
  bgRect.setAttribute('y', '0');
  bgRect.setAttribute('width', String(vw));
  bgRect.setAttribute('height', String(vh));
  bgRect.setAttribute('fill', '#FFFFFF');
  clone.insertBefore(bgRect, clone.firstChild);

  const xml = new XMLSerializer().serializeToString(clone);
  const svgBase64 = btoa(unescape(encodeURIComponent(xml)));
  const svgUrl = `data:image/svg+xml;base64,${svgBase64}`;

  const scale = 3;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vw * scale);
  canvas.height = Math.round(vh * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  return new Promise<CapturedChart | null>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          aspectRatio: vw / vh,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = svgUrl;
  });
}

export async function captureChartMap(keys: string[]): Promise<Record<string, CapturedChart | null>> {
  const root = document.documentElement;
  const prevTheme = root.dataset.theme;
  if (prevTheme === 'dark') {
    root.dataset.theme = 'light';
  }
  let pending: Promise<Array<readonly [string, CapturedChart | null]>>;
  try {
    pending = Promise.all(
      keys.map(async (k) => [k, await captureChartPng(k)] as const)
    );
  } finally {
    if (prevTheme === 'dark') {
      root.dataset.theme = 'dark';
    }
  }
  const entries = await pending;
  return Object.fromEntries(entries);
}

async function resolveCharts(
  chartKeys: string[],
  preCaptured?: Record<string, CapturedChart | null>
): Promise<Record<string, CapturedChart | null>> {
  if (chartKeys.length === 0) return {};
  if (!preCaptured) return captureChartMap(chartKeys);
  const missingKeys = chartKeys.filter((k) => !(k in preCaptured));
  if (missingKeys.length === 0) return preCaptured;
  const extra = await captureChartMap(missingKeys);
  return { ...preCaptured, ...extra };
}

/* ============================================================================
 * Vector PDF Drawing Helpers (Clean Light Google Report Grammar)
 * ========================================================================== */
function sanitizePdfText(text: unknown): string {
  return String(text ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013/g, '-')
    .replace(/\u2014/g, '--')
    .replace(/\u2026/g, '...')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\u00B1/g, '+/-')
    .replace(/\u2191/g, '^')
    .replace(/\u2193/g, 'v')
    .replace(/\u203A/g, '>')
    .replace(/\u2022/g, '*');
}

function createPdfContext(title: string, subtitle: string, filters: string[]) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as DocWithTable;
  let y = 14;

  const drawGoogleAccentBar = (barY: number, height = 1.4) => {
    const seg = PAGE_W / 4;
    const colors: RGB[] = [G.blue, G.red, G.yellow, G.green];
    colors.forEach((c, idx) => {
      doc.setFillColor(c[0], c[1], c[2]);
      doc.rect(idx * seg, barY, seg + 0.2, height, 'F');
    });
  };

  // Page 1 Cover Header Banner
  drawGoogleAccentBar(0, 2.2);

  // Subtle top banner card
  doc.setFillColor(G.surface[0], G.surface[1], G.surface[2]);
  doc.setDrawColor(G.border[0], G.border[1], G.border[2]);
  doc.roundedRect(MARGIN, 8, CONTENT_W, 30, 3, 3, 'FD');

  // 4 Google Dots + Brand Tag
  const dots: RGB[] = [G.blue, G.red, G.yellow, G.green];
  dots.forEach((c, i) => {
    doc.setFillColor(c[0], c[1], c[2]);
    doc.circle(MARGIN + 6 + i * 3.4, 14, 1.15, 'F');
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(G.blueInk[0], G.blueInk[1], G.blueInk[2]);
  doc.text('TALENT-IQ  |  ACADEMIC INTELLIGENCE REPORT', MARGIN + 22, 15);

  const generatedStr = new Date().toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(G.muted[0], G.muted[1], G.muted[2]);
  doc.text(`Generated ${sanitizePdfText(generatedStr)}`, MARGIN + CONTENT_W - 4, 15, {
    align: 'right',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(G.ink[0], G.ink[1], G.ink[2]);
  doc.text(sanitizePdfText(title), MARGIN + 4.5, 23);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(G.body[0], G.body[1], G.body[2]);
  doc.text(sanitizePdfText(subtitle), MARGIN + 4.5, 29, { maxWidth: CONTENT_W - 9 });

  // Active Filter Line
  const filterLine =
    filters.length > 0 ? `Scope: ${filters.join('  |  ')}` : 'Scope: All Departments, Subjects & Sessions';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(G.blueInk[0], G.blueInk[1], G.blueInk[2]);
  doc.text(sanitizePdfText(filterLine), MARGIN + 4.5, 34.8, { maxWidth: CONTENT_W - 9 });

  y = 43;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > BOTTOM_LIMIT) {
      doc.addPage();
      drawGoogleAccentBar(0, 1.2);
      y = 14;
    }
  };

  const drawSectionHeading = (heading: string, caption?: string, dotColor: RGB = G.blue) => {
    ensureSpace(caption ? 16 : 11);
    doc.setFillColor(dotColor[0], dotColor[1], dotColor[2]);
    doc.circle(MARGIN + 2, y + 2.4, 1.4, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(G.ink[0], G.ink[1], G.ink[2]);
    doc.text(sanitizePdfText(heading), MARGIN + 5.5, y + 3.5);
    if (caption) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(G.muted[0], G.muted[1], G.muted[2]);
      doc.text(sanitizePdfText(caption), MARGIN + 5.5, y + 7.8, { maxWidth: CONTENT_W - 6 });
      y += 10.5;
    } else {
      y += 6.5;
    }
    doc.setDrawColor(G.border[0], G.border[1], G.border[2]);
    doc.setLineWidth(0.25);
    doc.line(MARGIN, y, MARGIN + CONTENT_W, y);
    y += 3.5;
  };

  const drawKpiRow = (
    items: Array<{ label: string; value: string; sub: string; accent: RGB; valueColor?: RGB }>,
    cols = 3
  ) => {
    const gap = 3.5;
    const cardW = (CONTENT_W - gap * (cols - 1)) / cols;
    const cardH = 19.5;
    const rows = Math.ceil(items.length / cols);
    ensureSpace(rows * (cardH + gap) + 2);

    items.forEach((item, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const cx = MARGIN + c * (cardW + gap);
      const cy = y + r * (cardH + gap);

      doc.setFillColor(G.white[0], G.white[1], G.white[2]);
      doc.setDrawColor(G.border[0], G.border[1], G.border[2]);
      doc.setLineWidth(0.25);
      doc.roundedRect(cx, cy, cardW, cardH, 2.2, 2.2, 'FD');

      // Colored Google top bar
      doc.setFillColor(item.accent[0], item.accent[1], item.accent[2]);
      doc.rect(cx + 0.3, cy + 0.3, cardW - 0.6, 1.3, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(G.muted[0], G.muted[1], G.muted[2]);
      doc.text(sanitizePdfText(item.label), cx + 3.2, cy + 5.5);

      const vc = item.valueColor || G.ink;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(vc[0], vc[1], vc[2]);
      doc.text(sanitizePdfText(item.value), cx + 3.2, cy + 12.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(G.muted[0], G.muted[1], G.muted[2]);
      doc.text(sanitizePdfText(item.sub), cx + 3.2, cy + 16.8, { maxWidth: cardW - 6.4 });
    });

    y += rows * (cardH + gap) + 2;
  };

  const drawHeroBlock = (params: {
    gaugeChart: CapturedChart | null;
    title: string;
    subtitle: string;
    accuracy: number;
    speed: number;
    consistency: number;
    improvementDelta: number;
  }) => {
    const blockH = 50;
    ensureSpace(blockH + 4);

    doc.setFillColor(G.white[0], G.white[1], G.white[2]);
    doc.setDrawColor(G.border[0], G.border[1], G.border[2]);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN, y, CONTENT_W, blockH, 2.8, 2.8, 'FD');

    const gaugeBoxW = 46;
    if (params.gaugeChart) {
      const imgSize = 42;
      doc.addImage(params.gaugeChart.dataUrl, 'PNG', MARGIN + 4, y + 4, imgSize, imgSize);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(G.muted[0], G.muted[1], G.muted[2]);
      doc.text('Score Gauge', MARGIN + 12, y + 25);
    }

    const rx = MARGIN + gaugeBoxW + 8;
    const rw = CONTENT_W - gaugeBoxW - 14;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(G.blueInk[0], G.blueInk[1], G.blueInk[2]);
    doc.text(sanitizePdfText(params.title), rx, y + 8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(G.muted[0], G.muted[1], G.muted[2]);
    doc.text(sanitizePdfText(params.subtitle), rx, y + 12.5, { maxWidth: rw });

    const bars = [
      { label: 'Accuracy', pct: params.accuracy, display: `${Math.round(params.accuracy)}%`, color: G.green },
      { label: 'Speed', pct: params.speed, display: `${Math.round(params.speed)}%`, color: G.blue },
      { label: 'Consistency', pct: params.consistency, display: `${Math.round(params.consistency)}%`, color: G.yellow },
      {
        label: 'Improvement',
        pct: Math.max(4, Math.min(100, 50 + params.improvementDelta * 2)),
        display: `${params.improvementDelta > 0 ? '+' : ''}${params.improvementDelta}%`,
        color: params.improvementDelta >= 0 ? G.green : G.red,
      },
    ];

    bars.forEach((b, idx) => {
      const by = y + 17.5 + idx * 7.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(G.body[0], G.body[1], G.body[2]);
      doc.text(b.label, rx, by);

      doc.setTextColor(G.ink[0], G.ink[1], G.ink[2]);
      doc.text(b.display, rx + rw, by, { align: 'right' });

      // track
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(rx, by + 1.5, rw, 2.2, 1, 1, 'F');

      // fill
      const fillW = Math.max(2, (Math.min(100, Math.max(0, b.pct)) / 100) * rw);
      doc.setFillColor(b.color[0], b.color[1], b.color[2]);
      doc.roundedRect(rx, by + 1.5, fillW, 2.2, 1, 1, 'F');
    });

    y += blockH + 5;
  };

  const drawChartCardsRow = (
    cards: Array<{
      title: string;
      caption?: string;
      chart: CapturedChart | null;
      accent?: RGB;
      maxImgH?: number;
    }>
  ) => {
    const cols = cards.length;
    const gap = 4;
    const cardW = (CONTENT_W - gap * (cols - 1)) / cols;
    const innerPad = 4;
    const imgMaxW = cardW - innerPad * 2;
    const headerH = 12.5;

    const heights = cards.map((c) => {
      if (!c.chart) return headerH + 22;
      const rawH = imgMaxW / Math.max(0.4, c.chart.aspectRatio);
      const maxCap = c.maxImgH ?? (cols === 1 ? 76 : cols === 2 ? 58 : 48);
      return headerH + Math.min(maxCap, Math.max(28, rawH)) + 4;
    });
    const rowH = Math.max(...heights);

    ensureSpace(rowH + 4);

    cards.forEach((c, idx) => {
      const cx = MARGIN + idx * (cardW + gap);
      doc.setFillColor(G.white[0], G.white[1], G.white[2]);
      doc.setDrawColor(G.border[0], G.border[1], G.border[2]);
      doc.setLineWidth(0.28);
      doc.roundedRect(cx, y, cardW, rowH, 2.5, 2.5, 'FD');

      const accent = c.accent || G.blue;
      doc.setFillColor(accent[0], accent[1], accent[2]);
      doc.circle(cx + 4.5, y + 5.2, 1.1, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(G.ink[0], G.ink[1], G.ink[2]);
      doc.text(sanitizePdfText(c.title), cx + 7.5, y + 6, { maxWidth: cardW - 11 });

      if (c.caption) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.8);
        doc.setTextColor(G.muted[0], G.muted[1], G.muted[2]);
        doc.text(sanitizePdfText(c.caption), cx + 4, y + 10.2, { maxWidth: cardW - 8 });
      }

      if (c.chart) {
        const availH = rowH - headerH - 3.5;
        let drawW = imgMaxW;
        let drawH = drawW / Math.max(0.4, c.chart.aspectRatio);
        if (drawH > availH) {
          drawH = availH;
          drawW = drawH * c.chart.aspectRatio;
        }
        const imgX = cx + (cardW - drawW) / 2;
        const imgY = y + headerH + (availH - drawH) / 2;
        doc.addImage(c.chart.dataUrl, 'PNG', imgX, imgY, drawW, drawH);
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(G.muted[0], G.muted[1], G.muted[2]);
        doc.text('No recorded visual data for current filter selection.', cx + cardW / 2, y + headerH + 10, {
          align: 'center',
          maxWidth: cardW - 10,
        });
      }
    });

    y += rowH + 4.5;
  };

  const drawInsightsFeed = (heading: string, insights: IntelligenceInsightItem[]) => {
    if (insights.length === 0) return;
    drawSectionHeading(heading, 'Automated analytical observations derived from live records', G.blue);
    const toneStyle: Record<IntelligenceInsightItem['tone'], { bg: RGB; border: RGB; text: RGB }> = {
      positive: { bg: G.greenBg, border: G.green, text: G.greenInk },
      warning: { bg: G.yellowBg, border: G.yellow, text: G.yellowInk },
      critical: { bg: G.redBg, border: G.red, text: G.redInk },
      info: { bg: G.blueBg, border: G.blue, text: G.blueInk },
    };

    for (const ins of insights) {
      const style = toneStyle[ins.tone];
      const detailLines = doc.splitTextToSize(sanitizePdfText(ins.detail), CONTENT_W - 12);
      const boxH = 10 + detailLines.length * 3.8;
      ensureSpace(boxH + 3);

      doc.setFillColor(style.bg[0], style.bg[1], style.bg[2]);
      doc.setDrawColor(style.border[0], style.border[1], style.border[2]);
      doc.setLineWidth(0.3);
      doc.roundedRect(MARGIN, y, CONTENT_W, boxH, 2, 2, 'FD');

      // Left accent stripe
      doc.setFillColor(style.border[0], style.border[1], style.border[2]);
      doc.rect(MARGIN + 0.2, y + 0.4, 1.4, boxH - 0.8, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(style.text[0], style.text[1], style.text[2]);
      doc.text(sanitizePdfText(ins.headline), MARGIN + 4.5, y + 5.2, { maxWidth: CONTENT_W - 35 });

      if (ins.metric) {
        doc.text(sanitizePdfText(ins.metric), MARGIN + CONTENT_W - 4, y + 5.2, { align: 'right' });
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(G.ink[0], G.ink[1], G.ink[2]);
      doc.text(detailLines, MARGIN + 4.5, y + 9.6);

      y += boxH + 2.8;
    }
    y += 2;
  };

  const drawCalendarTiles = (heading: string, entries: CalendarEntry[]) => {
    drawSectionHeading(
      heading,
      'Color key: Green >= 80%  |  Blue >= 60%  |  Yellow >= 40%  |  Red < 40%',
      G.green
    );
    if (entries.length === 0) {
      ensureSpace(12);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(G.muted[0], G.muted[1], G.muted[2]);
      doc.text('No dated examination activity recorded yet.', MARGIN + 2, y + 4);
      y += 10;
      return;
    }

    const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
    const tileW = 29;
    const tileH = 12;
    const gap = 2;
    const perRow = Math.floor((CONTENT_W + gap) / (tileW + gap));
    const rows = Math.ceil(sorted.length / perRow);
    ensureSpace(rows * (tileH + gap) + 4);

    sorted.forEach((en, idx) => {
      const r = Math.floor(idx / perRow);
      const c = idx % perRow;
      const tx = MARGIN + c * (tileW + gap);
      const ty = y + r * (tileH + gap);

      const fill: RGB =
        en.avgPct >= 80 ? G.green : en.avgPct >= 60 ? G.blue : en.avgPct >= 40 ? G.yellow : G.red;
      const txt: RGB = en.avgPct >= 40 && en.avgPct < 60 ? G.ink : G.white;

      doc.setFillColor(fill[0], fill[1], fill[2]);
      doc.roundedRect(tx, ty, tileW, tileH, 1.6, 1.6, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(txt[0], txt[1], txt[2]);
      doc.text(sanitizePdfText(en.date.slice(5)), tx + 2.2, ty + 4.6);
      doc.text(`${en.avgPct}%`, tx + tileW - 2.2, ty + 4.6, { align: 'right' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      const lbl = en.label.length > 16 ? `${en.label.slice(0, 15)}...` : en.label;
      doc.text(sanitizePdfText(lbl), tx + 2.2, ty + 9.4);
    });

    y += rows * (tileH + gap) + 4;
  };

  const drawBulletGauges = (
    items: Array<{ label: string; value: number; maxValue: number; benchmark: number; color: RGB }>
  ) => {
    const hPer = 14;
    ensureSpace(items.length * hPer + 6);
    doc.setFillColor(G.white[0], G.white[1], G.white[2]);
    doc.setDrawColor(G.border[0], G.border[1], G.border[2]);
    doc.roundedRect(MARGIN, y, CONTENT_W, items.length * hPer + 5, 2.5, 2.5, 'FD');

    items.forEach((b, idx) => {
      const by = y + 6 + idx * hPer;
      const bx = MARGIN + 5;
      const bw = CONTENT_W - 10;
      const pct = b.maxValue > 0 ? Math.min(1, Math.max(0, b.value / b.maxValue)) : 0;
      const benchPct = b.maxValue > 0 ? Math.min(1, Math.max(0, b.benchmark / b.maxValue)) : 0;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(G.ink[0], G.ink[1], G.ink[2]);
      doc.text(sanitizePdfText(b.label), bx, by);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(G.body[0], G.body[1], G.body[2]);
      doc.text(`${b.value} / ${b.maxValue} marks (Benchmark: ${b.benchmark})`, bx + bw, by, {
        align: 'right',
      });

      // Track
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(bx, by + 2.2, bw, 3.6, 1.2, 1.2, 'F');
      // Value fill
      doc.setFillColor(b.color[0], b.color[1], b.color[2]);
      doc.roundedRect(bx, by + 2.2, Math.max(2, bw * pct), 3.6, 1.2, 1.2, 'F');
      // Benchmark tick
      const tickX = bx + bw * benchPct;
      doc.setDrawColor(G.red[0], G.red[1], G.red[2]);
      doc.setLineWidth(0.7);
      doc.line(tickX, by + 1.4, tickX, by + 6.6);
    });

    y += items.length * hPer + 9;
  };

  const addTable = (options: Parameters<typeof autoTable>[1]) => {
    ensureSpace(22);
    autoTable(doc, {
      startY: y,
      margin: { left: MARGIN, right: MARGIN, top: 14, bottom: 16 },
      theme: 'grid',
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      styles: {
        font: 'helvetica',
        fontSize: 7.5,
        textColor: G.ink,
        lineColor: G.border,
        lineWidth: 0.2,
        cellPadding: { top: 2.2, right: 2.4, bottom: 2.2, left: 2.4 },
      },
      headStyles: {
        fillColor: G.blueBg,
        textColor: G.blueInk,
        fontStyle: 'bold',
        lineColor: [180, 206, 248],
        lineWidth: 0.25,
      },
      alternateRowStyles: {
        fillColor: G.surface,
      },
      ...options,
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 6;
  };

  const finalizeAndSave = (filename: string) => {
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      drawGoogleAccentBar(0, i === 1 ? 2.2 : 1.2);
      doc.setDrawColor(G.border[0], G.border[1], G.border[2]);
      doc.setLineWidth(0.25);
      doc.line(MARGIN, PAGE_H - 12, PAGE_W - MARGIN, PAGE_H - 12);

      dots.forEach((c, idx) => {
        doc.setFillColor(c[0], c[1], c[2]);
        doc.circle(MARGIN + 1.5 + idx * 2.6, PAGE_H - 7.5, 0.85, 'F');
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(G.muted[0], G.muted[1], G.muted[2]);
      doc.text(
        sanitizePdfText(`Talent-IQ Academic Intelligence  |  ${title}`),
        MARGIN + 13,
        PAGE_H - 6.7
      );
      doc.setFont('helvetica', 'bold');
      doc.text(`Page ${i} of ${totalPages}`, PAGE_W - MARGIN, PAGE_H - 6.7, { align: 'right' });
    }
    doc.save(filename);
  };

  return {
    doc,
    getY: () => y,
    setY: (next: number) => {
      y = next;
    },
    ensureSpace,
    drawSectionHeading,
    drawKpiRow,
    drawHeroBlock,
    drawChartCardsRow,
    drawInsightsFeed,
    drawCalendarTiles,
    drawBulletGauges,
    addTable,
    finalizeAndSave,
  };
}

/* ============================================================================
 * 1. OVERALL INSTITUTION ANALYTICS PDF REPORT
 * ========================================================================== */
export interface OverallPdfPayload {
  filters: string[];
  questionTypeFilter: string;
  subjectsCount: number;
  questionTypesCount: number;
  computePctForSub: (sub: Submission, ex: AdminExamSummary | undefined) => number;
  overallMetrics: {
    totalCandidates: number;
    totalExams: number;
    totalAttempts: number;
    logbookAttendedOnly: number;
    passCount: number;
    failCount: number;
    passRate: number;
    avgPct: number;
    highestPct: number;
    atRiskCount: number;
    gradeCounts: Record<GradeLetter, number>;
    overallToppers: Array<{
      name: string;
      registerNumber: string;
      department: string;
      bestExamTitle: string;
      bestTestCode: string;
      count: number;
      bestPct: number;
      avgPct: number;
    }>;
    lowPerformers: Array<{
      name: string;
      registerNumber: string;
      count: number;
      avgPct: number;
    }>;
    subjectStats: Array<{
      subject: string;
      avgPct: number;
      passRate: number;
      attempts: number;
    }>;
    activeExamsWithData: AdminExamSummary[];
    heatmapSubjects: string[];
    calendarEntries: CalendarEntry[];
    cohortIntel: {
      dna: { accuracy: number; speed: number; consistency: number };
    };
    cohortIndex: number;
    overallDelta: number;
    latestDelta: number;
    cohortInsights: IntelligenceInsightItem[];
    cohortStress: CohortStressSummary;
  };
  filteredSubmissions: Submission[];
  excludedIds?: string[];
  preCapturedCharts?: Record<string, CapturedChart | null>;
}

export async function exportOverallAnalyticsPdf(payload: OverallPdfPayload): Promise<void> {
  const excluded = new Set(payload.excludedIds ?? []);
  const has = (sectionId: string, portionId?: string) =>
    !excluded.has(sectionId) && (!portionId || !excluded.has(portionId));

  const chartKeys = getIncludedChartKeysForLevel('overall', payload.excludedIds);
  const charts = await resolveCharts(chartKeys, payload.preCapturedCharts);

  const { overallMetrics: m } = payload;
  const pdf = createPdfContext(
    'Overall Institutional Analytics Report',
    `Comprehensive cross-examination summary across ${m.totalCandidates} candidate(s) and ${m.totalExams} examination(s).`,
    payload.filters
  );

  // Hero & KPIs
  if (has('overall_hero')) {
    pdf.drawHeroBlock({
      gaugeChart: charts['overall-hero-gauge'] ?? null,
      title: 'Institutional Academic Intelligence Index',
      subtitle: `Composite index ${m.cohortIndex}/100 (latest shift ${m.latestDelta > 0 ? '+' : ''}${m.latestDelta} pts)`,
      accuracy: m.cohortIntel.dna.accuracy,
      speed: m.cohortIntel.dna.speed,
      consistency: m.cohortIntel.dna.consistency,
      improvementDelta: m.overallDelta,
    });
  }

  if (has('overall_kpis')) {
    pdf.drawKpiRow(
      [
        {
          label: 'Candidates',
          value: String(m.totalCandidates),
          sub: `${m.totalAttempts + m.logbookAttendedOnly} recorded attempts`,
          accent: G.blue,
        },
        {
          label: 'Examinations',
          value: String(m.totalExams),
          sub: `${payload.subjectsCount} subject(s) | ${payload.questionTypesCount} topic(s)`,
          accent: G.yellow,
        },
        {
          label: 'Overall Pass Rate',
          value: `${m.passRate}%`,
          sub: `${m.passCount} passed | ${m.failCount} failed`,
          accent: G.green,
          valueColor: G.greenInk,
        },
        {
          label: 'Cohort Mean Score',
          value: `${m.avgPct}%`,
          sub:
            payload.questionTypeFilter === 'all'
              ? 'Across all graded scripts'
              : `${payload.questionTypeFilter} subset`,
          accent: G.blue,
          valueColor: G.blueInk,
        },
        {
          label: 'Peak Performance',
          value: `${m.highestPct}%`,
          sub: 'Highest filtered score',
          accent: G.yellow,
          valueColor: G.yellowInk,
        },
        {
          label: 'Needs Academic Support',
          value: String(m.atRiskCount),
          sub: 'Below 50% or declining trend',
          accent: G.red,
          valueColor: G.redInk,
        },
      ],
      3
    );
  }

  // Insights Feed
  if (has('overall_insights')) {
    pdf.drawInsightsFeed('Cohort Intelligence Insights', m.cohortInsights);
  }

  // Outcome & Distribution Trio
  const distCards = [
    has('overall_distribution', 'overall-pass-donut')
      ? { title: '3D Pass / Fail Outcome', caption: `${m.passRate}% pass rate`, chart: charts['overall-pass-donut'] ?? null, accent: G.green }
      : null,
    has('overall_distribution', 'overall-grade-3d')
      ? { title: '3D Grade Distribution', caption: 'A+ down to F', chart: charts['overall-grade-3d'] ?? null, accent: G.blue }
      : null,
    has('overall_distribution', 'overall-histogram-3d')
      ? { title: '3D Marks Histogram', caption: 'Score bracket spread', chart: charts['overall-histogram-3d'] ?? null, accent: G.yellow }
      : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  if (distCards.length > 0) {
    pdf.drawSectionHeading('Distribution & Outcome Overview', 'Pass/fail split, grade spread, and marks concentration', G.green);
    pdf.drawChartCardsRow(distCards);
  }

  // Trends & Forecast
  const hasTrendSnake = has('overall_trends', 'overall-snake');
  const trendBottomCards = [
    has('overall_trends', 'overall-forecast')
      ? { title: 'Cohort Trajectory & Forecast', caption: 'Linear forecast confidence interval', chart: charts['overall-forecast'] ?? null, accent: G.green, maxImgH: 58 }
      : null,
    has('overall_trends', 'overall-subject-3d')
      ? { title: 'Subject Mastery & Pass Rate (3D)', caption: 'Subject comparison under filters', chart: charts['overall-subject-3d'] ?? null, accent: G.blue, maxImgH: 58 }
      : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  if (hasTrendSnake || trendBottomCards.length > 0) {
    pdf.drawSectionHeading('Chronological Trend & Forecast', 'Session-to-session score trajectory and next-exam projection', G.blue);
    if (hasTrendSnake) {
      pdf.drawChartCardsRow([
        { title: 'Serpentine Examination Trend', caption: 'Chronological class averages', chart: charts['overall-snake'] ?? null, accent: G.blue, maxImgH: 64 },
      ]);
    }
    if (trendBottomCards.length > 0) {
      pdf.drawChartCardsRow(trendBottomCards);
    }
  }

  // Question & Behaviour Diagnostics
  const diagRow1 = [
    has('overall_diagnostics', 'overall-bubble')
      ? { title: 'Cohort Question Intelligence Map', caption: 'Marks weight vs accuracy tier', chart: charts['overall-bubble'] ?? null, accent: G.blue, maxImgH: 58 }
      : null,
    has('overall_diagnostics', 'overall-sankey')
      ? { title: 'Answer Behaviour Flow', caption: 'Attempted vs skipped to accuracy states', chart: charts['overall-sankey'] ?? null, accent: G.green, maxImgH: 58 }
      : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null);
  const hasDiagQuad = has('overall_diagnostics', 'overall-quadrant');

  if (diagRow1.length > 0 || hasDiagQuad) {
    pdf.drawSectionHeading('Question & Response Diagnostics', 'Question difficulty distribution, Sankey flow, and pace vs precision', G.yellow);
    if (diagRow1.length > 0) {
      pdf.drawChartCardsRow(diagRow1);
    }
    if (hasDiagQuad) {
      pdf.drawChartCardsRow([
        { title: 'Speed vs. Accuracy Quadrant', caption: 'Pace and precision across timed scripts', chart: charts['overall-quadrant'] ?? null, accent: G.yellow, maxImgH: 60 },
      ]);
    }
  }

  // Subject x Session Heatmap Table
  if (has('overall_heatmap') && m.activeExamsWithData.length > 0 && m.heatmapSubjects.length > 0) {
    pdf.drawSectionHeading('Subject x Session Heatmap Matrix', 'Color-coded cohort averages across recent examinations', G.blue);
    const head = ['Subject', ...m.activeExamsWithData.map((ex) => sanitizePdfText(ex.testCode || ex.title.slice(0, 12)))];
    const body = m.heatmapSubjects.map((subj) => {
      const cells = m.activeExamsWithData.map((ex) => {
        if ((ex.subject || 'General').trim() !== subj) return '—';
        const exSubs = payload.filteredSubmissions.filter((s) => s.examId === ex.id);
        if (exSubs.length === 0) return '—';
        const avg = round1(
          exSubs.reduce((acc, s) => acc + payload.computePctForSub(s, ex), 0) / exSubs.length
        );
        return `${avg}%`;
      });
      return [sanitizePdfText(subj), ...cells];
    });

    pdf.addTable({
      head: [head],
      body,
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index > 0) {
          const raw = String(data.cell.raw || '');
          if (raw.endsWith('%')) {
            const pct = parseFloat(raw);
            if (pct >= 80) {
              data.cell.styles.fillColor = G.greenBg;
              data.cell.styles.textColor = G.greenInk;
            } else if (pct >= 65) {
              data.cell.styles.fillColor = G.blueBg;
              data.cell.styles.textColor = G.blueInk;
            } else if (pct >= 45) {
              data.cell.styles.fillColor = G.yellowBg;
              data.cell.styles.textColor = G.yellowInk;
            } else {
              data.cell.styles.fillColor = G.redBg;
              data.cell.styles.textColor = G.redInk;
            }
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.halign = 'center';
          }
        }
      },
    });
  }

  // Activity Calendar
  if (has('overall_calendar')) {
    pdf.drawCalendarTiles('Examination Activity Calendar', m.calendarEntries);
  }

  // Full Toppers Leaderboard
  if (has('overall_toppers') && m.overallToppers.length > 0) {
    pdf.drawSectionHeading('Overall Toppers Profiles Leaderboard', 'Top-performing students ranked by cumulative average under active filters', G.yellow);
    pdf.addTable({
      head: [['Rank', 'Student Name', 'Register No.', 'Department', 'Peak Session', 'Tests', 'Best %', 'Avg %']],
      body: m.overallToppers.map((stu, idx) => [
        `#${idx + 1}`,
        sanitizePdfText(stu.name),
        sanitizePdfText(stu.registerNumber),
        sanitizePdfText(stu.department),
        sanitizePdfText(
          `${stu.bestTestCode !== 'TEST' ? `${stu.bestTestCode} · ` : ''}${stu.bestExamTitle}`
        ),
        String(stu.count),
        `${stu.bestPct}%`,
        `${stu.avgPct}%`,
      ]),
      columnStyles: {
        0: { halign: 'center', fontStyle: 'bold', cellWidth: 12 },
        5: { halign: 'right', cellWidth: 12 },
        6: { halign: 'right', fontStyle: 'bold', textColor: G.greenInk, cellWidth: 16 },
        7: { halign: 'right', fontStyle: 'bold', textColor: G.blueInk, cellWidth: 16 },
      },
    });
  }

  // Academic Support Watchlist
  if (has('overall_watchlist') && m.lowPerformers.length > 0) {
    pdf.drawSectionHeading('Academic Support Watchlist', 'Students scoring below 60% or showing significant decline', G.red);
    pdf.addTable({
      head: [['Student Name', 'Register No.', 'Completed Tests', 'Cumulative Avg %']],
      body: m.lowPerformers.map((stu) => [
        sanitizePdfText(stu.name),
        sanitizePdfText(stu.registerNumber),
        String(stu.count),
        `${stu.avgPct}%`,
      ]),
      headStyles: { fillColor: G.redBg, textColor: G.redInk, fontStyle: 'bold' },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'right', fontStyle: 'bold', textColor: G.redInk },
      },
    });
  }

  // Subject Breakdown Table
  if (has('overall_subject_summary') && m.subjectStats.length > 0) {
    pdf.drawSectionHeading('Subject Performance Summary', 'Mean score and pass rate breakdown per subject', G.blue);
    pdf.addTable({
      head: [['Subject', 'Attempts', 'Mean Score %', 'Pass Rate %']],
      body: m.subjectStats.map((s) => [
        sanitizePdfText(s.subject),
        String(s.attempts),
        `${s.avgPct}%`,
        `${s.passRate}%`,
      ]),
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right', fontStyle: 'bold', textColor: G.blueInk },
        3: { halign: 'right', fontStyle: 'bold', textColor: G.greenInk },
      },
    });
  }

  // Cohort Stress Level & Management Summary
  if (has('overall_stress') && m.cohortStress && m.cohortStress.evaluatedStudents > 0) {
    pdf.drawSectionHeading(
      'Cohort Stress Level & Management Analysis',
      `Mean Stress ${m.cohortStress.avgStressScore}/100 (${m.cohortStress.avgStressBand}) | Mean Composure ${m.cohortStress.avgManagementScore}/100 (${m.cohortStress.avgManagementTier})`,
      G.blue
    );
    pdf.addTable({
      head: [['Student', 'Register No.', 'Stress Level', 'Management Tier', 'Composure %', 'Recovery %']],
      body: m.cohortStress.studentRows.slice(0, 15).map((r) => [
        sanitizePdfText(r.name),
        sanitizePdfText(r.registerNumber),
        `${r.stressLevelScore} (${r.stressBand})`,
        r.managementTier,
        `${r.managementAbilityScore}%`,
        `${r.errorRecoveryRate}%`,
      ]),
      columnStyles: {
        4: { halign: 'right', fontStyle: 'bold', textColor: G.greenInk },
        5: { halign: 'right' },
      },
    });
  }

  const stamp = new Date().toISOString().slice(0, 10);
  pdf.finalizeAndSave(`Talent-IQ-Overall-Analytics-${stamp}.pdf`);
}

/* ============================================================================
 * 2. STUDENT WISE INTELLIGENCE PDF REPORT
 * ========================================================================== */
export interface StudentPdfPayload {
  filters: string[];
  student: DashboardStudentProfile;
  report: StudentIntelligenceReport;
  calendarEntries: CalendarEntry[];
  examClassAvgMap: Map<string, number>;
  gradeCounts: Record<GradeLetter, number>;
  excludedIds?: string[];
  preCapturedCharts?: Record<string, CapturedChart | null>;
}

export async function exportStudentWisePdf(payload: StudentPdfPayload): Promise<void> {
  const excluded = new Set(payload.excludedIds ?? []);
  const has = (sectionId: string, portionId?: string) =>
    !excluded.has(sectionId) && (!portionId || !excluded.has(portionId));

  const chartKeys = getIncludedChartKeysForLevel('student', payload.excludedIds);
  const charts = await resolveCharts(chartKeys, payload.preCapturedCharts);

  const { student, report } = payload;
  const pdf = createPdfContext(
    `Student Performance Intelligence: ${student.name}`,
    `Reg. No: ${student.registerNumber}  |  ${student.department}${student.email ? `  |  ${student.email}` : ''}`,
    payload.filters
  );

  // Student Persona & Profile Strip
  if (has('student_profile_kpis')) {
    pdf.drawSectionHeading(
      `Candidate Profile — ${report.personalityTitle}`,
      report.personalitySummary,
      G.blue
    );

    pdf.drawKpiRow(
      [
        {
          label: 'Attendance',
          value: `${student.attendedCount}/${student.eligibleCount}`,
          sub: `${student.notAppearedCount} examination(s) missed`,
          accent: G.blue,
        },
        {
          label: 'Cumulative Mean',
          value: `${report.meanPct}%`,
          sub: 'Across graded assessments',
          accent: G.blue,
          valueColor: G.blueInk,
        },
        {
          label: 'Best Performance',
          value: `${report.bestPct}%`,
          sub: report.bestExamTitle,
          accent: G.green,
          valueColor: G.greenInk,
        },
        {
          label: 'Consistency & Streak',
          value: `${report.consistencyLabel} (±${report.stdDev}%)`,
          sub: `Pass Streak: ${report.passStreak}  |  Awards: ${report.awards.length}`,
          accent: G.yellow,
          valueColor: G.yellowInk,
        },
        {
          label: 'Stress Level',
          value: `${report.stressProfile.stressLevelScore}/100 (${report.stressProfile.stressBand})`,
          sub: `Avg Pace Swing: ${report.stressProfile.avgTransitionSwingSec > 0 ? `+/-${report.stressProfile.avgTransitionSwingSec}s` : 'N/A'} | Panic Rushes: ${report.stressProfile.panicRushErrorCount}`,
          accent: G.red,
          valueColor: report.stressProfile.stressTone === 'positive' ? G.greenInk : report.stressProfile.stressTone === 'critical' ? G.redInk : G.blueInk,
        },
        {
          label: 'Stress Management Ability',
          value: `${report.stressProfile.managementAbilityScore}/100 (${report.stressProfile.managementTier})`,
          sub: `Error Recovery: ${report.stressProfile.errorRecoveryRate}% | Stalls: ${report.stressProfile.overtimeStallCount}`,
          accent: G.green,
          valueColor: G.greenInk,
        },
      ],
      2
    );
  }

  // Hero Score Gauge
  if (has('student_hero')) {
    pdf.drawHeroBlock({
      gaugeChart: charts['student-hero-gauge'] ?? null,
      title: 'Personal Performance Intelligence Score',
      subtitle: `Composite index ${report.performanceIndex}/100 (${report.indexDelta > 0 ? '+' : ''}${report.indexDelta} pts recent delta)`,
      accuracy: report.dna.accuracy,
      speed: report.dna.speed,
      consistency: report.dna.consistency,
      improvementDelta: report.improvementDelta,
    });
  }

  // DNA Radar + Performance Constellation
  const dnaCards = [
    has('student_dna_constellation', 'student-dna-radar')
      ? { title: 'Signature Student Performance DNA', caption: 'Compared against cohort average', chart: charts['student-dna-radar'] ?? null, accent: G.blue, maxImgH: 64 }
      : null,
    has('student_dna_constellation', 'student-constellation')
      ? { title: 'Topic Performance Constellation', caption: 'Node size & color reflect mastery %', chart: charts['student-constellation'] ?? null, accent: G.green, maxImgH: 64 }
      : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  if (dnaCards.length > 0) {
    pdf.drawSectionHeading('Cognitive Skill DNA & Topic Constellation', '6-axis profile vs cohort benchmark and subject/topic mastery nodes', G.blue);
    pdf.drawChartCardsRow(dnaCards);
  }

  // Calendar Heatmap
  if (has('student_calendar')) {
    pdf.drawCalendarTiles('Personal Examination Activity Calendar', payload.calendarEntries);
  }

  // Strengths, Learning Behaviour, Action Plan
  if (has('student_action_plan')) {
    pdf.drawSectionHeading('Strengths, Learning Behaviour & Personalized Action Plan', 'Actionable guidance tailored from attempt history', G.green);
    pdf.addTable({
      head: [['Core Strengths & Learning Behaviour', 'Personalized Action Plan']],
      body: [
        [
          [
            ...report.strengths.map((s) => `* ${s}`),
            ...report.learningBehaviour.map((l) => `> ${l}`),
          ].join('\n'),
          report.actionPlan.map((step, i) => `${i + 1}. ${step}`).join('\n'),
        ],
      ].map((row) => row.map((c) => sanitizePdfText(c))),
    });
  }

  // Gap Identification Table
  if (has('student_gaps') && report.gaps.length > 0) {
    pdf.drawSectionHeading('Automated Gap Identification', 'Targeted concepts or pacing metrics below benchmark', G.red);
    pdf.addTable({
      head: [['Priority Area', 'Severity', 'Observed', 'Benchmark', 'Recommendation']],
      body: report.gaps.map((g) => [
        sanitizePdfText(g.title),
        g.severity.toUpperCase(),
        sanitizePdfText(g.actualLabel),
        sanitizePdfText(g.referenceLabel),
        sanitizePdfText(g.recommendation),
      ]),
      headStyles: { fillColor: G.yellowBg, textColor: G.yellowInk, fontStyle: 'bold' },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 1) {
          const val = String(data.cell.raw || '');
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = val === 'HIGH' ? G.redInk : G.yellowInk;
        }
      },
    });
  }

  // Personal Insights Feed
  if (has('student_insights')) {
    pdf.drawInsightsFeed('Personal Intelligence Insights Feed', report.insights);
  }

  // Achievement Universe
  if (has('student_awards') && report.awards.length > 0) {
    pdf.drawSectionHeading('Achievement Universe', `${report.awards.length} verified academic distinction(s) unlocked`, G.yellow);
    pdf.addTable({
      head: [['Tier', 'Scope', 'Distinction Title', 'Metric', 'Evidence']],
      body: report.awards.map((aw) => [
        aw.tier,
        aw.scope,
        sanitizePdfText(aw.title),
        sanitizePdfText(aw.metricBadge),
        sanitizePdfText(aw.reason),
      ]),
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 0) {
          const t = String(data.cell.raw || '');
          if (t === 'Gold') {
            data.cell.styles.fillColor = G.yellowBg;
            data.cell.styles.textColor = G.yellowInk;
          } else if (t === 'Silver') {
            data.cell.styles.fillColor = G.blueBg;
            data.cell.styles.textColor = G.blueInk;
          } else {
            data.cell.styles.fillColor = G.greenBg;
            data.cell.styles.textColor = G.greenInk;
          }
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });
  }

  // Serpentine Progression Snake (directly after Achievement Universe)
  if (has('student_snake')) {
    pdf.drawChartCardsRow([
      { title: 'Cross-Session Serpentine Progression Snake', caption: 'Chronological session milestones', chart: charts['student-snake'] ?? null, accent: G.blue, maxImgH: 62 },
    ]);
  }

  // Academic Journey, Forecast & 3D Peers
  const trajRow1 = [
    has('student_trajectory', 'student-journey')
      ? { title: 'Academic Journey Timeline', caption: 'Personal scores vs class average', chart: charts['student-journey'] ?? null, accent: G.blue, maxImgH: 56 }
      : null,
    has('student_trajectory', 'student-forecast')
      ? { title: 'Score Trajectory & Forecast', caption: 'Cautious linear projection', chart: charts['student-forecast'] ?? null, accent: G.green, maxImgH: 56 }
      : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  const trajRow2 = [
    has('student_trajectory', 'student-compare-3d')
      ? { title: '3D Score vs. Class Average', caption: 'Session-by-session peer comparison', chart: charts['student-compare-3d'] ?? null, accent: G.blue, maxImgH: 56 }
      : null,
    has('student_trajectory', 'student-grade-3d')
      ? { title: '3D Personal Grade Spread', caption: `Mean ${report.meanPct}% across tests`, chart: charts['student-grade-3d'] ?? null, accent: G.green, maxImgH: 56 }
      : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  if (trajRow1.length > 0 || trajRow2.length > 0) {
    pdf.drawSectionHeading('Chronological Trajectory & Forecast', 'Score timeline vs class average and projected next exam band', G.blue);
    if (trajRow1.length > 0) pdf.drawChartCardsRow(trajRow1);
    if (trajRow2.length > 0) pdf.drawChartCardsRow(trajRow2);
  }

  // Question & Behaviour Diagnostics
  const stuDiagRow1 = [
    has('student_diagnostics', 'student-bubble')
      ? { title: 'Question Intelligence Bubble Map', caption: 'Marks weight vs accuracy', chart: charts['student-bubble'] ?? null, accent: G.blue, maxImgH: 56 }
      : null,
    has('student_diagnostics', 'student-sankey')
      ? { title: 'Answer Behaviour Flow', caption: 'Attempted to outcome distribution', chart: charts['student-sankey'] ?? null, accent: G.green, maxImgH: 56 }
      : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  const stuDiagRow2 = [
    has('student_diagnostics', 'student-waterfall')
      ? { title: 'Marks Contribution Waterfall', caption: 'Cumulative marks by topic', chart: charts['student-waterfall'] ?? null, accent: G.blue, maxImgH: 56 }
      : null,
    has('student_diagnostics', 'student-quadrant')
      ? { title: 'Speed vs. Accuracy Matrix', caption: 'Question response time vs correctness', chart: charts['student-quadrant'] ?? null, accent: G.yellow, maxImgH: 56 }
      : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  if (stuDiagRow1.length > 0 || stuDiagRow2.length > 0) {
    pdf.drawSectionHeading('Question-Level Behaviour & Pace Diagnostics', 'Bubble map, response Sankey, topic marks waterfall, and quadrant', G.yellow);
    if (stuDiagRow1.length > 0) pdf.drawChartCardsRow(stuDiagRow1);
    if (stuDiagRow2.length > 0) pdf.drawChartCardsRow(stuDiagRow2);
  }

  // Stress Management Ability & Problem Transition Waveform
  const stuStressCards = [
    has('student_stress', 'student-stress-card')
      ? { title: 'Stress Management Ability', caption: `${report.stressProfile.managementTier} (${report.stressProfile.managementAbilityScore}/100)`, chart: charts['student-stress-card'] ?? null, accent: G.green, maxImgH: 60 }
      : null,
    has('student_stress', 'student-stress-wave')
      ? { title: 'Inter-Problem Stress Waveform & Answer Outcomes', caption: 'Solve-time transitions between problems', chart: charts['student-stress-wave'] ?? null, accent: G.blue, maxImgH: 60 }
      : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  if (stuStressCards.length > 0) {
    pdf.drawSectionHeading(
      'Stress Level & Stress Management Analysis',
      sanitizePdfText(report.stressProfile.managementSummary),
      G.red
    );
    pdf.drawChartCardsRow(stuStressCards);
  }

  // Full Examination Transcript Table
  if (has('student_transcript') && student.testRecords.length > 0) {
    pdf.drawSectionHeading('Complete Examination Transcript', 'Chronological record across all eligible and completed tests', G.blue);
    pdf.addTable({
      head: [['Session / Test', 'Date', 'Status', 'Marks', 'Score %', 'Class Avg', 'Rank']],
      body: student.testRecords.map((rec) => {
        const cAvg = payload.examClassAvgMap.get(rec.examId);
        return [
          sanitizePdfText(`${rec.testCode !== '—' ? `${rec.testCode} · ` : ''}${rec.examTitle}`),
          sanitizePdfText(rec.examDate),
          sanitizePdfText(rec.status),
          rec.marksObtained !== null ? `${rec.marksObtained}/${rec.maxMarks}` : '—',
          rec.percentage !== null ? `${rec.percentage}%` : '—',
          cAvg !== undefined ? `${cAvg}%` : '—',
          rec.rank ? `#${rec.rank}/${rec.totalCandidates}` : '—',
        ];
      }),
      columnStyles: {
        3: { halign: 'right' },
        4: { halign: 'right', fontStyle: 'bold', textColor: G.blueInk },
        5: { halign: 'right' },
        6: { halign: 'right', fontStyle: 'bold', textColor: G.yellowInk },
      },
    });
  }

  const safeReg = student.registerNumber.replace(/[^a-z0-9-_]/gi, '_');
  const safeName = student.name.replace(/[^a-z0-9-_]/gi, '_');
  pdf.finalizeAndSave(`Talent-IQ-Student-${safeName}-${safeReg}.pdf`);
}

/* ============================================================================
 * 3. SESSION / PARTICULAR TEST COHORT PDF REPORT
 * ========================================================================== */
export interface SessionPdfPayload {
  filters: string[];
  defaultDepartment: string;
  questionTypeFilter: string;
  session: {
    ex: AdminExamSummary;
    rankedCandidates: Array<{
      sub: Submission;
      rank: number;
      marks: number;
      maxMarks: number;
      pct: number;
      passed: boolean;
      grade: GradeLetter;
      durationMin: number;
    }>;
    top3Ranks: Array<{
      sub: Submission;
      rank: number;
      marks: number;
      maxMarks: number;
      pct: number;
      grade: GradeLetter;
      durationMin: number;
    }>;
    lowestRankHolders: Array<{
      sub: Submission;
      rank: number;
      marks: number;
      maxMarks: number;
      pct: number;
    }>;
    eligibleCount: number;
    totalSubCount: number;
    passCount: number;
    failCount: number;
    passRate: number;
    classAvgPct: number;
    classAvgMarks: number;
    highestMarks: number;
    highestPct: number;
    lowestPct: number;
    classAvgDurationMin: number;
    cohortSessionIndex: number;
    maxMarks: number;
    cohortIntel: {
      dna: { accuracy: number; speed: number; consistency: number };
      questionItems: QuestionIntelligenceItem[];
      waterfallSteps: WaterfallStep[];
    };
    sessionInsights: IntelligenceInsightItem[];
    movementSummary?: SessionMovementSummary;
    sessionStress?: CohortStressSummary;
    questionBreakdown?: SessionQuestionBreakdownResult;
  };
  excludedIds?: string[];
  preCapturedCharts?: Record<string, CapturedChart | null>;
}

export async function exportSessionCohortPdf(payload: SessionPdfPayload): Promise<void> {
  const excluded = new Set(payload.excludedIds ?? []);
  const has = (sectionId: string, portionId?: string) =>
    !excluded.has(sectionId) && (!portionId || !excluded.has(portionId));

  const chartKeys = getIncludedChartKeysForLevel('session', payload.excludedIds);
  const charts = await resolveCharts(chartKeys, payload.preCapturedCharts);

  const { session: s } = payload;
  const ex = s.ex;
  const passThresh = ex.passingPercentage ?? 40;
  const deptLabel = ex.department || payload.defaultDepartment || 'General';

  const pdf = createPdfContext(
    `Session Cohort Report: ${ex.title}`,
    `Test Code: ${ex.testCode || 'EXAM'}  |  Subject: ${ex.subject}  |  Department: ${deptLabel}  |  Pass Threshold: >= ${passThresh}%`,
    payload.filters
  );

  // Hero & Session KPIs
  if (has('session_hero')) {
    pdf.drawHeroBlock({
      gaugeChart: charts['session-hero-gauge'] ?? null,
      title: 'Entire Test Cohort Intelligence Index',
      subtitle: `${s.totalSubCount} submitted out of ${s.eligibleCount} eligible candidates`,
      accuracy: s.cohortIntel.dna.accuracy,
      speed: s.cohortIntel.dna.speed,
      consistency: s.cohortIntel.dna.consistency,
      improvementDelta: round1(s.classAvgPct - passThresh),
    });
  }

  if (has('session_kpis')) {
    pdf.drawKpiRow(
      [
        {
          label: 'Attendance',
          value: `${s.totalSubCount}/${s.eligibleCount}`,
          sub: 'Candidates submitted',
          accent: G.blue,
        },
        {
          label: 'Cohort Pass Rate',
          value: `${s.passRate}%`,
          sub: `${s.passCount} passed | ${s.failCount} failed`,
          accent: G.green,
          valueColor: G.greenInk,
        },
        {
          label: 'Class Average',
          value: `${s.classAvgPct}%`,
          sub: `${s.classAvgMarks} / ${s.maxMarks} marks`,
          accent: G.blue,
          valueColor: G.blueInk,
        },
        {
          label: 'Highest Score',
          value: `${s.highestPct}%`,
          sub: `${s.highestMarks} / ${s.maxMarks} marks`,
          accent: G.yellow,
          valueColor: G.yellowInk,
        },
        {
          label: 'Lowest Score',
          value: `${s.lowestPct}%`,
          sub: 'Cohort spread floor',
          accent: G.red,
          valueColor: G.redInk,
        },
        {
          label: 'Avg Duration',
          value: `${s.classAvgDurationMin}m`,
          sub: `Time limit: ${ex.durationMinutes}m`,
          accent: G.green,
          valueColor: G.blueInk,
        },
      ],
      3
    );
  }

  // Top 3 Rank Holders Podium
  if (has('session_top3') && s.top3Ranks.length > 0) {
    pdf.drawSectionHeading(
      `Top 3 Rank Holders — ${ex.testCode || ex.title}`,
      'Highest achieving candidates ranked by marks obtained and completion speed',
      G.yellow
    );
    pdf.drawKpiRow(
      s.top3Ranks.map((entry, idx) => ({
        label: `${idx === 0 ? '1st Rank' : idx === 1 ? '2nd Rank' : '3rd Rank'} · Grade ${entry.grade}`,
        value: `${entry.sub.studentName} (${entry.pct}%)`,
        sub: `${entry.sub.registerNumber} | ${entry.marks}/${entry.maxMarks} marks | ${entry.durationMin}m`,
        accent: idx === 0 ? G.yellow : idx === 1 ? G.blue : G.green,
        valueColor: idx === 0 ? G.yellowInk : idx === 1 ? G.blueInk : G.greenInk,
      })),
      s.top3Ranks.length === 1 ? 1 : s.top3Ranks.length === 2 ? 2 : 3
    );
  }

  // Session Movement Research Brief
  if (has('session_movement') && s.movementSummary) {
    pdf.drawSectionHeading(
      'Session Performance Movement & Cohort Dynamics',
      sanitizePdfText(s.movementSummary.headline),
      G.blue
    );
    pdf.drawInsightsFeed('Analytical Movement Brief', [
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
    ]);
  }

  // Benchmarks & Scatter Plot
  const hasBenchmarks = has('session_benchmarks_scatter', 'session_benchmarks');
  const hasScatter = has('session_benchmarks_scatter', 'session-scatter');
  if (hasBenchmarks || hasScatter) {
    pdf.drawSectionHeading('Class Marks Benchmarks & Completion Scatter', 'Class average & topper marks vs maximum score and duration spread', G.blue);
    if (hasBenchmarks) {
      pdf.drawBulletGauges([
        {
          label: 'Class Mean Marks',
          value: s.classAvgMarks,
          maxValue: s.maxMarks,
          benchmark: round1((s.maxMarks * passThresh) / 100),
          color: G.blue,
        },
        {
          label: 'Top Ranker Marks',
          value: s.highestMarks,
          maxValue: s.maxMarks,
          benchmark: s.classAvgMarks,
          color: G.green,
        },
      ]);
    }
    if (hasScatter) {
      pdf.drawChartCardsRow([
        { title: 'Time Spent vs. Score % Scatter', caption: `Pass threshold at ${passThresh}%`, chart: charts['session-scatter'] ?? null, accent: G.blue, maxImgH: 58 },
      ]);
    }
  }

  // Insights Feed
  if (has('session_insights')) {
    pdf.drawInsightsFeed('Session Cohort Intelligence Feed', s.sessionInsights);
  }

  // 3D Cohort Trio
  const sessDistCards = [
    has('session_distribution', 'session-pass-donut')
      ? { title: '3D Session Pass / Fail Split', caption: `${s.passRate}% pass rate`, chart: charts['session-pass-donut'] ?? null, accent: G.green }
      : null,
    has('session_distribution', 'session-grade-3d')
      ? { title: '3D Session Grade Columns', caption: 'A+ through F distribution', chart: charts['session-grade-3d'] ?? null, accent: G.blue }
      : null,
    has('session_distribution', 'session-buckets-3d')
      ? { title: '3D Session Score Brackets', caption: 'Candidate percentage ranges', chart: charts['session-buckets-3d'] ?? null, accent: G.yellow }
      : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  if (sessDistCards.length > 0) {
    pdf.drawSectionHeading('3D Session Outcome & Grade Distribution', 'Cohort pass split, letter grades, and marks brackets', G.green);
    pdf.drawChartCardsRow(sessDistCards);
  }

  // Question-Level Cohort Diagnostics (Snake placed directly above Bubble Map)
  const sessDiagRow1 = [
    has('session_diagnostics', 'session-snake')
      ? { title: 'Cohort Q1–Qn Serpentine Difficulty Flow', caption: 'Class accuracy across sequential questions', chart: charts['session-snake'] ?? null, accent: G.blue, maxImgH: 58 }
      : null,
    has('session_diagnostics', 'session-topic-radar')
      ? { title: 'Topic Skill Radar (Class Mean vs 75% Target)', caption: 'Cohort topic balance', chart: charts['session-topic-radar'] ?? null, accent: G.green, maxImgH: 58 }
      : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  const sessDiagRow2 = [
    has('session_diagnostics', 'session-bubble')
      ? { title: 'Cohort Question Intelligence Bubble Map (Q1–Qn)', caption: 'Size = marks, Color = accuracy', chart: charts['session-bubble'] ?? null, accent: G.blue, maxImgH: 56 }
      : null,
    has('session_diagnostics', 'session-sankey')
      ? { title: 'Entire Test Answer Behaviour Flow', caption: 'Attempted vs skipped states', chart: charts['session-sankey'] ?? null, accent: G.green, maxImgH: 56 }
      : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  const sessDiagRow3 = [
    has('session_diagnostics', 'session-waterfall')
      ? { title: 'Topic / Question Type Contribution to Class Mean', caption: 'Marks waterfall across topics', chart: charts['session-waterfall'] ?? null, accent: G.blue, maxImgH: 56 }
      : null,
    has('session_diagnostics', 'session-quadrant')
      ? { title: 'Candidate Speed vs. Accuracy Matrix', caption: 'Response pace vs accuracy quadrants', chart: charts['session-quadrant'] ?? null, accent: G.yellow, maxImgH: 56 }
      : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  if (sessDiagRow1.length > 0 || sessDiagRow2.length > 0 || sessDiagRow3.length > 0) {
    pdf.drawSectionHeading('Question-Level Cohort Diagnostics', 'Serpentine item progression, topic radar, bubble map, Sankey, waterfall & speed matrix', G.blue);
    if (sessDiagRow1.length > 0) pdf.drawChartCardsRow(sessDiagRow1);
    if (sessDiagRow2.length > 0) pdf.drawChartCardsRow(sessDiagRow2);
    if (sessDiagRow3.length > 0) pdf.drawChartCardsRow(sessDiagRow3);
  }

  // Always include Lowest Rank Holders summary in PDF for faculty review
  if (has('session_lowest') && s.lowestRankHolders.length > 0) {
    pdf.drawSectionHeading('Lowest Rank Holders (Academic Support Priority)', 'Candidates at the bottom of the rank distribution needing follow-up', G.red);
    pdf.addTable({
      head: [['Rank', 'Student Name', 'Register No.', 'Marks', 'Score %']],
      body: s.lowestRankHolders.map((entry) => [
        `#${entry.rank}`,
        sanitizePdfText(entry.sub.studentName),
        sanitizePdfText(entry.sub.registerNumber),
        `${entry.marks}/${entry.maxMarks}`,
        `${entry.pct}%`,
      ]),
      headStyles: { fillColor: G.redBg, textColor: G.redInk, fontStyle: 'bold' },
      columnStyles: {
        0: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
        3: { halign: 'right' },
        4: { halign: 'right', fontStyle: 'bold', textColor: G.redInk },
      },
    });
  }

  // Question Item Analysis Table (with Correct / Wrong / Skipped & Avg Time when available)
  if (has('session_question_table')) {
    if (s.questionBreakdown && s.questionBreakdown.items.length > 0) {
      pdf.drawSectionHeading(
        'Question-by-Question Cohort Performance',
        'Average time spent, marks, accuracy %, and Correct / Wrong / Skipped counts',
        G.blue
      );
      pdf.addTable({
        head: [['Q#', 'Topic / Type', 'Question Prompt', 'Avg Marks', 'Acc %', 'Avg Time', 'Correct', 'Wrong', 'Skipped']],
        body: s.questionBreakdown.items.map((qi) => [
          `Q${qi.qNum}`,
          sanitizePdfText(qi.typeLabel),
          sanitizePdfText(
            qi.prompt.length > 72 ? `${qi.prompt.slice(0, 70)}...` : qi.prompt || 'Stored in Drive'
          ),
          `${qi.avgMarks}/${qi.maxMarks}`,
          `${qi.accuracyPct}%`,
          qi.avgTimeSec > 0 ? `${qi.avgTimeSec}s` : '—',
          String(qi.correctCount),
          String(qi.wrongCount),
          String(qi.skippedCount),
        ]),
        columnStyles: {
          0: { halign: 'center', fontStyle: 'bold', cellWidth: 10 },
          1: { cellWidth: 22 },
          3: { halign: 'right', cellWidth: 17 },
          4: { halign: 'right', fontStyle: 'bold', cellWidth: 13 },
          5: { halign: 'right', cellWidth: 15 },
          6: { halign: 'center', fontStyle: 'bold', textColor: G.greenInk, cellWidth: 14 },
          7: { halign: 'center', fontStyle: 'bold', textColor: G.redInk, cellWidth: 13 },
          8: { halign: 'center', cellWidth: 14 },
        },
        didParseCell: (data) => {
          if (data.section === 'body' && data.column.index === 4) {
            const pct = parseFloat(String(data.cell.raw || '0'));
            data.cell.styles.textColor =
              pct >= 75 ? G.greenInk : pct >= 45 ? G.yellowInk : G.redInk;
          }
        },
      });
    } else if (s.cohortIntel.questionItems.length > 0) {
      pdf.drawSectionHeading('Question-by-Question Cohort Performance', 'Average marks, cohort accuracy %, and prompt breakdown', G.blue);
      pdf.addTable({
        head: [['Q#', 'Type', 'Question Prompt', 'Max', 'Avg Marks', 'Accuracy', 'Avg Time']],
        body: s.cohortIntel.questionItems.map((qi) => [
          `Q${qi.qNum}`,
          sanitizePdfText(qi.typeLabel),
          sanitizePdfText(
            qi.prompt.length > 90 ? `${qi.prompt.slice(0, 88)}...` : qi.prompt || 'Stored in Drive'
          ),
          String(qi.maxMarks),
          String(qi.marksObtained),
          `${qi.accuracyPct}%`,
          qi.timeSec > 0 ? `${qi.timeSec}s` : '—',
        ]),
        columnStyles: {
          0: { halign: 'center', fontStyle: 'bold', cellWidth: 11 },
          1: { cellWidth: 24 },
          3: { halign: 'right', cellWidth: 12 },
          4: { halign: 'right', cellWidth: 18 },
          5: { halign: 'right', fontStyle: 'bold', cellWidth: 18 },
          6: { halign: 'right', cellWidth: 16 },
        },
        didParseCell: (data) => {
          if (data.section === 'body' && data.column.index === 5) {
            const pct = parseFloat(String(data.cell.raw || '0'));
            data.cell.styles.textColor =
              pct >= 75 ? G.greenInk : pct >= 45 ? G.yellowInk : G.redInk;
          }
        },
      });
    }
  }

  // Complete Unclipped Session Cohort Leaderboard
  if (has('session_leaderboard') && s.rankedCandidates.length > 0) {
    pdf.drawSectionHeading(
      `Complete Session Cohort Leaderboard (${s.rankedCandidates.length} Candidates)`,
      'Full unclipped rank sheet sorted by marks, percentage, and time taken',
      G.green
    );
    pdf.addTable({
      head: [['Rank', 'Student Name', 'Register No.', 'Marks', 'Score %', 'Duration', 'Grade', 'Result']],
      body: s.rankedCandidates.map((row) => [
        `#${row.rank}`,
        sanitizePdfText(row.sub.studentName),
        sanitizePdfText(row.sub.registerNumber),
        `${row.marks}/${row.maxMarks}`,
        `${row.pct}%`,
        `${row.durationMin}m`,
        row.grade,
        row.passed ? 'Passed' : 'Needs Support',
      ]),
      columnStyles: {
        0: { halign: 'center', fontStyle: 'bold', cellWidth: 13 },
        3: { halign: 'right', cellWidth: 20 },
        4: { halign: 'right', fontStyle: 'bold', textColor: G.blueInk, cellWidth: 17 },
        5: { halign: 'right', cellWidth: 16 },
        6: { halign: 'center', fontStyle: 'bold', cellWidth: 14 },
        7: { halign: 'right', fontStyle: 'bold', cellWidth: 25 },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 7) {
          const passed = String(data.cell.raw) === 'Passed';
          data.cell.styles.textColor = passed ? G.greenInk : G.redInk;
        }
      },
    });
  }

  // Separate Passed Students & Failed Students Lists at bottom of Session PDF
  const passedCandidates = s.rankedCandidates.filter((row) => row.passed);
  const failedCandidates = s.rankedCandidates.filter((row) => !row.passed);

  if (has('session_passed_list') && passedCandidates.length > 0) {
    pdf.drawSectionHeading(
      `Passed Students List (${passedCandidates.length})`,
      `Candidates meeting or exceeding the >= ${passThresh}% pass benchmark`,
      G.green
    );
    pdf.addTable({
      head: [['Rank', 'Student Name', 'Register No.', 'Marks', 'Score %', 'Duration', 'Grade']],
      body: passedCandidates.map((row) => [
        `#${row.rank}`,
        sanitizePdfText(row.sub.studentName),
        sanitizePdfText(row.sub.registerNumber),
        `${row.marks}/${row.maxMarks}`,
        `${row.pct}%`,
        `${row.durationMin}m`,
        row.grade,
      ]),
      headStyles: { fillColor: G.greenBg, textColor: G.greenInk, fontStyle: 'bold' },
      columnStyles: {
        0: { halign: 'center', fontStyle: 'bold', cellWidth: 14 },
        3: { halign: 'right', cellWidth: 22 },
        4: { halign: 'right', fontStyle: 'bold', textColor: G.greenInk, cellWidth: 18 },
        5: { halign: 'right', cellWidth: 18 },
        6: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
      },
    });
  }

  if (has('session_failed_list') && failedCandidates.length > 0) {
    pdf.drawSectionHeading(
      `Failed Students List (${failedCandidates.length})`,
      `Candidates below the ${passThresh}% pass threshold requiring academic support`,
      G.red
    );
    pdf.addTable({
      head: [['Rank', 'Student Name', 'Register No.', 'Marks', 'Score %', 'Gap to Pass', 'Duration']],
      body: failedCandidates.map((row) => [
        `#${row.rank}`,
        sanitizePdfText(row.sub.studentName),
        sanitizePdfText(row.sub.registerNumber),
        `${row.marks}/${row.maxMarks}`,
        `${row.pct}%`,
        `-${round1(Math.max(0, passThresh - row.pct))}%`,
        `${row.durationMin}m`,
      ]),
      headStyles: { fillColor: G.redBg, textColor: G.redInk, fontStyle: 'bold' },
      columnStyles: {
        0: { halign: 'center', fontStyle: 'bold', cellWidth: 14 },
        3: { halign: 'right', cellWidth: 22 },
        4: { halign: 'right', fontStyle: 'bold', textColor: G.redInk, cellWidth: 18 },
        5: { halign: 'right', fontStyle: 'bold', textColor: G.redInk, cellWidth: 22 },
        6: { halign: 'right', cellWidth: 18 },
      },
    });
  }

  if (has('session_stress') && s.sessionStress && s.sessionStress.studentRows.length > 0) {
    pdf.drawSectionHeading(
      'Session Stress Level & Management Analysis',
      `Avg Stress ${s.sessionStress.avgStressScore}/100 (${s.sessionStress.avgStressBand}) | Mean Composure ${s.sessionStress.avgManagementScore}/100`,
      G.blue
    );
    pdf.addTable({
      head: [['Student Name', 'Register No.', 'Stress Level', 'Management Tier', 'Composure %', 'Recovery %']],
      body: s.sessionStress.studentRows.map((r) => [
        sanitizePdfText(r.name),
        sanitizePdfText(r.registerNumber),
        `${r.stressLevelScore} (${r.stressBand})`,
        r.managementTier,
        `${r.managementAbilityScore}%`,
        `${r.errorRecoveryRate}%`,
      ]),
      columnStyles: {
        4: { halign: 'right', fontStyle: 'bold', textColor: G.greenInk },
        5: { halign: 'right' },
      },
    });
  }

  const safeCode = (ex.testCode || ex.title).replace(/[^a-z0-9-_]/gi, '_');
  pdf.finalizeAndSave(`Talent-IQ-Session-${safeCode}.pdf`);
}
