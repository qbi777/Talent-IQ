import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import * as XLSX from 'xlsx';
import type { Question, QuestionOption, QuestionType } from '../../../types';

try {
  if (typeof window !== 'undefined' && typeof pdfWorkerUrl === 'string' && pdfWorkerUrl) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  }
} catch {
  // Ignore in non-browser/test environments where Vite ?url asset transforms are stubbed
}

export interface DocumentImportRuleItem {
  tag: string;
  label: string;
  syntax: string;
  example: string;
  required?: boolean;
}

export const EXCEL_CSV_TEMPLATE_HEADERS = [
  'Question No',
  'Question Prompt',
  'Format',
  'Type / Topic',
  'Marks',
  'Negative Marks',
  'Option A',
  'Option B',
  'Option C',
  'Option D',
  'Correct Answer',
  'Text Answer',
  'Grading Rubric',
  'Explanation',
] as const;

export const EXCEL_CSV_IMPORT_RULES: DocumentImportRuleItem[] = [
  {
    tag: 'Question Prompt',
    label: 'Question Text (Required)',
    syntax: 'One question per row under the "Question Prompt" (or "Question") column.',
    example: 'Which port is used for encrypted HTTPS traffic to the App Server?',
    required: true,
  },
  {
    tag: 'Format',
    label: 'Question Format (5 Types)',
    syntax: 'Single Choice | Multiple Choice | True/False | Short Answer | Descriptive',
    example: 'Multiple Choice  (auto-detected from options/answer if blank)',
  },
  {
    tag: 'Type / Topic',
    label: 'Topic or Skill Category',
    syntax: 'Subject, unit, or skill category used for topic-wise performance analytics.',
    example: 'Computer Networks  (defaults to "General" if left empty)',
  },
  {
    tag: 'Marks & Negative Marks',
    label: 'Positive Marks & Penalty',
    syntax: 'Positive score in "Marks" and deduction for wrong objective answer in "Negative Marks".',
    example: 'Marks: 2   |   Negative Marks: 0.5',
  },
  {
    tag: 'Option A – Option D',
    label: 'Objective Answer Choices',
    syntax: 'Fill Option A, Option B, Option C, Option D (also supports Option E, F or inline [CORRECT]).',
    example: 'Option A: Port 21 | Option B: Port 80 | Option C: Port 443 | Option D: Port 25',
  },
  {
    tag: 'Correct Answer',
    label: 'Objective Answer Key',
    syntax: 'Option letter(s) A, B, C, D (comma-separated for Multiple Choice), True/False, or exact text.',
    example: 'C  (Single Choice)   |   A, C  (Multiple Choice)   |   True  (True/False)',
    required: true,
  },
  {
    tag: 'Text Answer & Grading Rubric',
    label: 'Short Answer & Descriptive Keys',
    syntax: 'Use "Text Answer" for Short Answer questions and "Grading Rubric" for Descriptive essays.',
    example: 'Text Answer: O(n log n)   |   Grading Rubric: Define 1NF, 2NF, 3NF with example',
  },
  {
    tag: 'Explanation',
    label: 'Answer Rationale (Optional)',
    syntax: 'Detailed solution note displayed to faculty and students during post-exam review.',
    example: 'HTTPS secures HTTP over TLS and listens on TCP Port 443 by default.',
  },
];

export const DOCUMENT_IMPORT_RULES: DocumentImportRuleItem[] = [
  {
    tag: 'Question Start',
    label: 'Numbered Question Header',
    syntax: 'Start every question with Q1., Q2., or 1., 2.',
    example: 'Q1. What is the time complexity of binary search?',
    required: true,
  },
  {
    tag: 'Format',
    label: 'All 5 Question Formats',
    syntax: 'Format: Single Choice | Multiple Choice | True/False | Short Answer | Descriptive',
    example: 'Format: Multiple Choice',
  },
  {
    tag: 'Type / Topic',
    label: 'Question Type (Analytics Category)',
    syntax: 'Type: <Topic or Skill Name> (also accepts Topic:)',
    example: 'Type: Algorithms',
  },
  {
    tag: 'Marks & Negative',
    label: 'Marks & Penalty per Question',
    syntax: 'Marks: <number> and Negative: <number>',
    example: 'Marks: 3 | Negative: 0.5',
  },
  {
    tag: 'Options & Correct',
    label: 'Choices & Correct Answer Keys',
    syntax: 'A) ... B) ... with [CORRECT] inline OR Answer: A, C below',
    example: 'A) Merge Sort [CORRECT]   or   Answer: A, C',
    required: true,
  },
  {
    tag: 'Text / Rubric',
    label: 'Short Answer & Descriptive Keys',
    syntax: 'Text Answer: <expected response> or Rubric: <grading points>',
    example: 'Text Answer: O(log n)   |   Rubric: Mention base case & recursion',
  },
  {
    tag: 'Explanation',
    label: 'Answer Explanation',
    syntax: 'Explanation: <rationale shown in review / solution key>',
    example: 'Explanation: Each step halves the sorted search interval.',
  },
  {
    tag: 'Images / Diagrams',
    label: 'Embedded Figures (PDF / DOCX)',
    syntax: 'Place each image or diagram directly beneath its question text',
    example: 'Embedded PNG/JPG images auto-attach to the enclosing question.',
  },
];

export interface ParsedDocumentSummary {
  totalQuestions: number;
  totalMarks: number;
  imagesAttached: number;
  byType: Record<QuestionType, number>;
}

export interface DocumentQuestionParseResult {
  fileName: string;
  fileFormat: 'pdf' | 'docx' | 'doc' | 'xlsx' | 'xls' | 'csv' | 'text';
  questions: Question[];
  warnings: string[];
  summary: ParsedDocumentSummary;
}

interface ExtractedImageAsset {
  dataUrl: string;
  imageName: string;
}

interface PositionedPdfLine {
  y: number;
  items: Array<{ x: number; text: string }>;
}

interface PositionedPdfImage {
  yTop: number;
  yMid: number;
  asset: ExtractedImageAsset;
}

const IMAGE_MARKER_REGEX = /\[\[TIQ_IMG:(\d+)\]\]/g;

function createEmptyTypeCounts(): Record<QuestionType, number> {
  return {
    single_choice: 0,
    multiple_choice: 0,
    true_false: 0,
    short_answer: 0,
    descriptive: 0,
  };
}

function summarizeQuestions(questions: Question[]): ParsedDocumentSummary {
  const byType = createEmptyTypeCounts();
  let totalMarks = 0;
  let imagesAttached = 0;
  for (const q of questions) {
    byType[q.type] = (byType[q.type] || 0) + 1;
    totalMarks += Number(q.marks) || 0;
    if (q.imageUrl) imagesAttached += 1;
  }
  return {
    totalQuestions: questions.length,
    totalMarks: Number(totalMarks.toFixed(2)),
    imagesAttached,
    byType,
  };
}

async function normalizeImageBlobToDataUrl(
  blob: Blob,
  imageName: string
): Promise<ExtractedImageAsset | null> {
  try {
    const rawUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Invalid image'));
      reader.onerror = () => reject(new Error('Failed reading image'));
      reader.readAsDataURL(blob);
    });
    return await normalizeDataUrlImage(rawUrl, imageName);
  } catch {
    return null;
  }
}

async function normalizeDataUrlImage(
  rawDataUrl: string,
  imageName: string
): Promise<ExtractedImageAsset | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return /^data:image\//i.test(rawDataUrl) ? { dataUrl: rawDataUrl, imageName } : null;
  }
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = rawDataUrl;
    });
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    if (w < 24 || h < 24) {
      return null;
    }
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { dataUrl: rawDataUrl, imageName };
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const jpegUrl = canvas.toDataURL('image/jpeg', 0.88);
    return {
      dataUrl: /^data:image\//i.test(jpegUrl) ? jpegUrl : rawDataUrl,
      imageName,
    };
  } catch {
    return /^data:image\/(png|jpeg|jpg|gif);base64,/i.test(rawDataUrl)
      ? { dataUrl: rawDataUrl, imageName }
      : null;
  }
}

function pdfImageObjToDataUrl(
  imgObj: {
    width?: number;
    height?: number;
    kind?: number;
    data?: Uint8Array | Uint8ClampedArray;
    bitmap?: ImageBitmap;
  },
  imageName: string
): ExtractedImageAsset | null {
  if (typeof document === 'undefined' || !imgObj) return null;
  const w = Number(imgObj.width || imgObj.bitmap?.width || 0);
  const h = Number(imgObj.height || imgObj.bitmap?.height || 0);
  if (w < 24 || h < 24) return null;

  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const outW = Math.max(1, Math.round(w * scale));
  const outH = Math.max(1, Math.round(h * scale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) return null;

  if (imgObj.bitmap) {
    srcCtx.drawImage(imgObj.bitmap, 0, 0, w, h);
  } else if (imgObj.data && imgObj.data.length > 0) {
    const rgba = new Uint8ClampedArray(w * h * 4);
    const raw = imgObj.data;
    if (imgObj.kind === pdfjsLib.ImageKind.GRAYSCALE_1BPP) {
      let bitIdx = 0;
      const rowBytes = Math.ceil(w / 8);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const byteVal = raw[y * rowBytes + (x >> 3)] ?? 0;
          const isSet = (byteVal >> (7 - (x & 7))) & 1;
          const c = isSet ? 255 : 0;
          const dst = (y * w + x) * 4;
          rgba[dst] = c;
          rgba[dst + 1] = c;
          rgba[dst + 2] = c;
          rgba[dst + 3] = 255;
          bitIdx++;
        }
      }
      void bitIdx;
    } else if (imgObj.kind === pdfjsLib.ImageKind.RGB_24BPP || raw.length === w * h * 3) {
      for (let i = 0, j = 0; i < w * h; i++, j += 3) {
        const dst = i * 4;
        rgba[dst] = raw[j] ?? 255;
        rgba[dst + 1] = raw[j + 1] ?? 255;
        rgba[dst + 2] = raw[j + 2] ?? 255;
        rgba[dst + 3] = 255;
      }
    } else if (raw.length >= w * h * 4) {
      rgba.set(raw.subarray(0, w * h * 4));
    } else {
      return null;
    }
    const imageData = new ImageData(rgba, w, h);
    srcCtx.putImageData(imageData, 0, 0);
  } else {
    return null;
  }

  // Skip completely uniform blank helper rectangles
  try {
    const sample = srcCtx.getImageData(0, 0, Math.min(w, 32), Math.min(h, 32)).data;
    let firstR = sample[0];
    let firstG = sample[1];
    let firstB = sample[2];
    let hasVariance = false;
    for (let i = 4; i < sample.length; i += 4) {
      if (
        Math.abs(sample[i] - firstR) > 6 ||
        Math.abs(sample[i + 1] - firstG) > 6 ||
        Math.abs(sample[i + 2] - firstB) > 6
      ) {
        hasVariance = true;
        break;
      }
    }
    if (!hasVariance) return null;
  } catch {
    // ignore readback issues
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return null;
  outCtx.fillStyle = '#ffffff';
  outCtx.fillRect(0, 0, outW, outH);
  outCtx.drawImage(srcCanvas, 0, 0, outW, outH);
  const dataUrl = outCanvas.toDataURL('image/png');
  return /^data:image\//i.test(dataUrl) ? { dataUrl, imageName } : null;
}

function resolvePdfObjWithTimeout(
  pool: { has(id: string): boolean; get(id: string, cb?: (v: unknown) => void): unknown },
  objId: string
): Promise<unknown> {
  return new Promise((resolve) => {
    try {
      if (pool.has(objId)) {
        resolve(pool.get(objId));
        return;
      }
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, 400);
      pool.get(objId, (val) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(val);
        }
      });
    } catch {
      resolve(null);
    }
  });
}

async function extractPdfLinesAndImages(
  buffer: ArrayBuffer
): Promise<{ lines: string[]; images: ExtractedImageAsset[] }> {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const allLines: string[] = [];
  const extractedImages: ExtractedImageAsset[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1 });

    // Render page silently onto a tiny canvas so pdfjs decodes all image objects cleanly
    if (typeof document !== 'undefined') {
      try {
        const scratch = document.createElement('canvas');
        scratch.width = Math.max(1, Math.round(viewport.width));
        scratch.height = Math.max(1, Math.round(viewport.height));
        const scratchCtx = scratch.getContext('2d');
        if (scratchCtx) {
          await page.render({ canvas: scratch, canvasContext: scratchCtx, viewport }).promise;
        }
      } catch {
        // Fallback: operatorList still exposes objects if cached
      }
    }

    const textContent = await page.getTextContent();
    const linesByY: PositionedPdfLine[] = [];

    for (const rawItem of textContent.items) {
      if (!('str' in rawItem)) continue;
      const text = rawItem.str;
      if (!text) continue;
      const tx = rawItem.transform;
      const x = Array.isArray(tx) ? Number(tx[4] || 0) : 0;
      const y = Array.isArray(tx) ? Number(tx[5] || 0) : 0;
      if (!text.trim()) continue;

      const existing = linesByY.find((ln) => Math.abs(ln.y - y) <= 3.5);
      if (existing) {
        existing.items.push({ x, text });
      } else {
        linesByY.push({ y, items: [{ x, text }] });
      }
    }

    linesByY.sort((a, b) => b.y - a.y);

    // Extract images with CTM vertical coordinates on the page
    const pageImages: PositionedPdfImage[] = [];
    try {
      const opList = await page.getOperatorList();
      let ctm: number[] = [1, 0, 0, 1, 0, 0];
      const stack: number[][] = [];
      let imgSeq = 0;

      for (let i = 0; i < opList.fnArray.length; i++) {
        const fn = opList.fnArray[i];
        const args = opList.argsArray[i];

        if (fn === pdfjsLib.OPS.save) {
          stack.push(ctm.slice());
        } else if (fn === pdfjsLib.OPS.restore) {
          ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
        } else if (fn === pdfjsLib.OPS.transform && Array.isArray(args) && args.length >= 6) {
          ctm = pdfjsLib.Util.transform(ctm, args) as number[];
        } else if (
          (fn === pdfjsLib.OPS.paintImageXObject || fn === pdfjsLib.OPS.paintImageMaskXObject) &&
          Array.isArray(args) &&
          args[0]
        ) {
          const boxW = Math.hypot(ctm[0], ctm[1]);
          const boxH = Math.hypot(ctm[2], ctm[3]);
          if (boxW < 24 || boxH < 24) continue;

          const objId = String(args[0]);
          const objPool = objId.startsWith('g_') ? page.commonObjs : page.objs;
          const imgObj = (await resolvePdfObjWithTimeout(objPool, objId)) as {
            width?: number;
            height?: number;
            kind?: number;
            data?: Uint8Array | Uint8ClampedArray;
            bitmap?: ImageBitmap;
          } | null;

          if (imgObj) {
            imgSeq += 1;
            const asset = pdfImageObjToDataUrl(imgObj, `page${pageNum}-figure${imgSeq}.png`);
            if (asset) {
              const ys = [ctm[5], ctm[1] + ctm[5], ctm[3] + ctm[5], ctm[1] + ctm[3] + ctm[5]];
              const yTop = Math.max(...ys);
              const yBottom = Math.min(...ys);
              pageImages.push({ yTop, yMid: (yTop + yBottom) / 2, asset });
            }
          }
        } else if (fn === pdfjsLib.OPS.paintInlineImageXObject && Array.isArray(args) && args[0]) {
          const boxW = Math.hypot(ctm[0], ctm[1]);
          const boxH = Math.hypot(ctm[2], ctm[3]);
          if (boxW < 24 || boxH < 24) continue;
          imgSeq += 1;
          const asset = pdfImageObjToDataUrl(
            args[0] as {
              width?: number;
              height?: number;
              kind?: number;
              data?: Uint8Array | Uint8ClampedArray;
              bitmap?: ImageBitmap;
            },
            `page${pageNum}-inline${imgSeq}.png`
          );
          if (asset) {
            const ys = [ctm[5], ctm[1] + ctm[5], ctm[3] + ctm[5], ctm[1] + ctm[3] + ctm[5]];
            const yTop = Math.max(...ys);
            const yBottom = Math.min(...ys);
            pageImages.push({ yTop, yMid: (yTop + yBottom) / 2, asset });
          }
        }
      }
    } catch {
      // Text extraction still continues cleanly even if an encrypted/vector page blocks XObjects
    }

    // Interleave lines and positioned images top-to-bottom by Y coordinate
    type PageElement =
      | { sortY: number; kind: 'line'; text: string }
      | { sortY: number; kind: 'image'; asset: ExtractedImageAsset };

    const elements: PageElement[] = [];
    for (const ln of linesByY) {
      ln.items.sort((a, b) => a.x - b.x);
      const joined = ln.items
        .map((it) => it.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (joined) {
        elements.push({ sortY: ln.y, kind: 'line', text: joined });
      }
    }
    for (const img of pageImages) {
      elements.push({ sortY: img.yTop, kind: 'image', asset: img.asset });
    }
    elements.sort((a, b) => b.sortY - a.sortY);

    for (const el of elements) {
      if (el.kind === 'line') {
        allLines.push(el.text);
      } else {
        const idx = extractedImages.length;
        extractedImages.push(el.asset);
        allLines.push(`[[TIQ_IMG:${idx}]]`);
      }
    }
  }

  return { lines: allLines, images: extractedImages };
}

function getMimeFromFilename(pathStr: string): string {
  const lower = pathStr.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  return 'image/png';
}

function extractParagraphTextAndRelIds(pNode: Element): { text: string; relIds: string[] } {
  const parts: string[] = [];
  const relIds: string[] = [];

  const walk = (node: Node) => {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const local = (el.localName || el.nodeName.split(':').pop() || '').toLowerCase();

    if (local === 't' || local === 'deltext') {
      parts.push(el.textContent || '');
      return;
    }
    if (local === 'tab') {
      parts.push(' ');
      return;
    }
    if (local === 'br' || local === 'cr') {
      parts.push('\n');
      return;
    }
    if (local === 'blip') {
      const embedId =
        el.getAttribute('r:embed') ||
        el.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') ||
        el.getAttribute('embed');
      if (embedId && !relIds.includes(embedId)) {
        relIds.push(embedId);
      }
      return;
    }
    if (local === 'imagedata') {
      const rId =
        el.getAttribute('r:id') ||
        el.getAttribute('o:relid') ||
        el.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ||
        el.getAttribute('id');
      if (rId && !relIds.includes(rId)) {
        relIds.push(rId);
      }
      return;
    }

    for (let i = 0; i < el.childNodes.length; i++) {
      walk(el.childNodes[i]);
    }
  };

  walk(pNode);
  return {
    text: parts.join('').replace(/\u00a0/g, ' '),
    relIds,
  };
}

async function extractDocxLinesAndImages(
  buffer: ArrayBuffer
): Promise<{ lines: string[]; images: ExtractedImageAsset[]; warnings: string[] }> {
  const zip = await JSZip.loadAsync(buffer);
  const warnings: string[] = [];
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('This file does not appear to be a valid Word (.docx) document.');
  }

  const relsFile = zip.file('word/_rels/document.xml.rels');
  const relTargets = new Map<string, string>();
  if (relsFile) {
    const relsXml = await relsFile.async('string');
    const relsDoc = new DOMParser().parseFromString(relsXml, 'application/xml');
    const relEls = Array.from(relsDoc.getElementsByTagName('*')).filter(
      (n) => (n.localName || '').toLowerCase() === 'relationship'
    );
    for (const rel of relEls) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target');
      if (id && target) {
        const cleaned = target.replace(/^\.?\//, '');
        relTargets.set(id, cleaned.startsWith('word/') ? cleaned : `word/${cleaned}`);
      }
    }
  }

  const docXml = await docFile.async('string');
  const xmlDoc = new DOMParser().parseFromString(docXml, 'application/xml');
  const allParagraphs = Array.from(xmlDoc.getElementsByTagName('*')).filter(
    (n) => (n.localName || '').toLowerCase() === 'p'
  );

  // Deduplicate nested paragraphs inside drawing fallback shapes (mc:Fallback duplicates mc:Choice)
  const visibleParagraphs = allParagraphs.filter((p) => {
    let parent = p.parentElement;
    while (parent) {
      const name = (parent.localName || '').toLowerCase();
      if (name === 'fallback') return false;
      parent = parent.parentElement;
    }
    return true;
  });

  const lines: string[] = [];
  const extractedImages: ExtractedImageAsset[] = [];
  const cachedByTarget = new Map<string, number>();

  for (const p of visibleParagraphs) {
    const { text, relIds } = extractParagraphTextAndRelIds(p);
    const splitLines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const ln of splitLines) {
      lines.push(ln);
    }

    for (const rId of relIds) {
      const target = relTargets.get(rId);
      if (!target) continue;
      if (cachedByTarget.has(target)) {
        lines.push(`[[TIQ_IMG:${cachedByTarget.get(target)}]]`);
        continue;
      }
      const mediaFile = zip.file(target);
      if (!mediaFile) continue;
      const mime = getMimeFromFilename(target);
      if (mime === 'image/x-emf' || mime === 'image/x-wmf' || target.endsWith('.emf') || target.endsWith('.wmf')) {
        warnings.push(`Skipped vector WMF/EMF clip "${target}" — save diagrams as PNG or JPEG inside DOCX.`);
        continue;
      }
      const bytes = await mediaFile.async('uint8array');
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy.buffer], { type: mime });
      const fileName = target.split('/').pop() || `figure-${extractedImages.length + 1}.png`;
      const asset = await normalizeImageBlobToDataUrl(blob, fileName);
      if (asset) {
        const idx = extractedImages.length;
        extractedImages.push(asset);
        cachedByTarget.set(target, idx);
        lines.push(`[[TIQ_IMG:${idx}]]`);
      }
    }
  }

  return { lines, images: extractedImages, warnings };
}

function decodeRtfToLinesAndImages(rawText: string): {
  lines: string[];
  images: ExtractedImageAsset[];
} {
  const images: ExtractedImageAsset[] = [];
  // Extract hex-encoded \pngblip or \jpegblip blocks inside {\pict ...}
  const withImageTokens = rawText.replace(
    /\{\\\*?\\pict([^{}]*?\\(?:pngblip|jpegblip)[^{}]*?)\s+([0-9a-fA-F\s]+)\}/g,
    (_m, meta: string, hexStr: string) => {
      const cleanHex = hexStr.replace(/\s+/g, '');
      if (cleanHex.length < 32) return '';
      const bytes = new Uint8Array(Math.floor(cleanHex.length / 2));
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = parseInt(cleanHex.slice(i * 2, i * 2 + 2), 16) || 0;
      }
      const mime = /jpegblip/i.test(meta) ? 'image/jpeg' : 'image/png';
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const dataUrl = `data:${mime};base64,${btoa(bin)}`;
      const idx = images.length;
      images.push({ dataUrl, imageName: `doc-figure-${idx + 1}.${mime === 'image/jpeg' ? 'jpg' : 'png'}` });
      return `\n[[TIQ_IMG:${idx}]]\n`;
    }
  );

  // Strip destination control groups cleanly then unescape RTF sequences
  const stripped = withImageTokens
    .replace(/\{\\\*\\[^}]*\}/g, '')
    .replace(/\\par\b/g, '\n')
    .replace(/\\line\b/g, '\n')
    .replace(/\\tab\b/g, ' ')
    .replace(/\\u(-?\d+)\??/g, (_m, code) => {
      const n = Number(code);
      return String.fromCharCode(n < 0 ? n + 65536 : n);
    })
    .replace(/\\'([0-9a-fA-F]{2})/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\[a-zA-Z]+-?\d*\s?/g, '')
    .replace(/[{}]/g, '');

  const lines = stripped
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  return { lines, images };
}

function decodeHtmlOrMhtmlDoc(rawText: string): {
  lines: string[];
  images: ExtractedImageAsset[];
} {
  const images: ExtractedImageAsset[] = [];
  const doc = new DOMParser().parseFromString(rawText, 'text/html');
  doc.querySelectorAll('script, style, xml, head').forEach((el) => el.remove());

  doc.querySelectorAll('img').forEach((imgEl) => {
    const src = imgEl.getAttribute('src') || '';
    if (/^data:image\//i.test(src)) {
      const idx = images.length;
      images.push({ dataUrl: src, imageName: `doc-figure-${idx + 1}.png` });
      const marker = doc.createTextNode(`\n[[TIQ_IMG:${idx}]]\n`);
      imgEl.replaceWith(marker);
    }
  });

  const blockTags = new Set(['P', 'DIV', 'LI', 'TR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BR']);
  const out: string[] = [];
  let buf = '';

  const flush = () => {
    const clean = buf.replace(/\s+/g, ' ').trim();
    if (clean) out.push(clean);
    buf = '';
  };

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      buf += node.textContent || '';
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const isBlock = blockTags.has(el.tagName);
    if (isBlock) flush();
    for (let i = 0; i < el.childNodes.length; i++) {
      walk(el.childNodes[i]);
    }
    if (isBlock) flush();
  };

  walk(doc.body || doc.documentElement);
  flush();
  return { lines: out, images };
}

function extractLegacyBinaryDocLines(bytes: Uint8Array): string[] {
  // Decode clean UTF-16LE runs & ASCII runs from legacy Word .doc container
  const utf16Runs: string[] = [];
  let current = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const code = bytes[i] | (bytes[i + 1] << 8);
    if (code === 13 || code === 10 || code === 7) {
      if (current.trim().length >= 3) utf16Runs.push(current);
      current = '';
    } else if ((code >= 32 && code <= 126) || (code >= 0x00a0 && code <= 0x26ff)) {
      current += String.fromCharCode(code);
    } else {
      if (current.trim().length >= 6) utf16Runs.push(current);
      current = '';
    }
  }
  if (current.trim().length >= 3) utf16Runs.push(current);

  const latinText = new TextDecoder('latin1').decode(bytes);
  const asciiRuns = latinText
    .replace(/\r/g, '\n')
    .split(/\n+/)
    .map((s) => s.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 4 && /[a-zA-Z0-9]{2,}/.test(s));

  const chosen = utf16Runs.join('\n').match(/(?:^|\n)(?:Q?\d+[.)])/gm)
    ? utf16Runs
    : asciiRuns.length > utf16Runs.length
      ? asciiRuns
      : utf16Runs;

  return chosen
    .flatMap((chunk) => chunk.split(/\r?\n/))
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length >= 2 && !/^(Microsoft|Normal\.dotm|Root Entry|WordDocument)/i.test(l));
}

function normalizeFormatValue(raw: string): QuestionType | null {
  const s = raw.trim().toLowerCase().replace(/[_-]+/g, ' ');
  if (!s) return null;
  if (/(multiple\s*choice|multi\s*choice|multi\s*select|msq|checkbox|multiple\s*correct)/.test(s)) {
    return 'multiple_choice';
  }
  if (/(true\s*\/?\s*false|t\s*\/\s*f|boolean)/.test(s)) {
    return 'true_false';
  }
  if (/(short\s*answer|one\s*word|fill\s*in|brief\s*answer)/.test(s)) {
    return 'short_answer';
  }
  if (/(descriptive|essay|long\s*answer|subjective|paragraph)/.test(s)) {
    return 'descriptive';
  }
  if (/(single\s*choice|single\s*correct|mcq|objective|scq)/.test(s)) {
    return 'single_choice';
  }
  return null;
}

interface RawOptionEntry {
  letter: string;
  text: string;
  markedCorrect: boolean;
}

function splitHorizontalOptionsLine(line: string): string[] {
  // Split lines like "A) Cash Book   B) Journal   C) Ledger   D) Trial Balance"
  if (!/(?:^|\s)[A-F][).]\s+/i.test(line)) return [line];
  const parts = line
    .split(/\s{2,}(?=\(?[A-F][).:\]]\s+)/i)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 1 ? parts : [line];
}

function stripInlineCorrectMarkers(rawText: string): { text: string; isCorrect: boolean } {
  let text = rawText.trim();
  let isCorrect = false;

  const patterns = [
    /\[CORRECT\]/gi,
    /\(CORRECT\)/gi,
    /\[ANS(?:WER)?\]/gi,
    /\(ANS(?:WER)?\)/gi,
    /[✓✔☑✅]+/g,
  ];
  for (const pat of patterns) {
    if (pat.test(text)) {
      isCorrect = true;
      text = text.replace(pat, '').trim();
    }
  }

  if (/^\*\s+/.test(text) || /\s+\*$/.test(text) || /\*$/.test(text)) {
    isCorrect = true;
    text = text.replace(/^\*\s*/, '').replace(/\s*\*$/, '').trim();
  }

  return { text: text.replace(/\s+/g, ' ').trim(), isCorrect };
}

function extractInlineMarksAndTags(promptText: string): {
  prompt: string;
  marks?: number;
  negativeMarks?: number;
  explicitFormat?: QuestionType;
  topic?: string;
} {
  let prompt = promptText.trim();
  let marks: number | undefined;
  let negativeMarks: number | undefined;
  let explicitFormat: QuestionType | undefined;
  let topic: string | undefined;

  // Check leading or trailing [Multiple Choice] / (2 Marks) / [2 Marks, -0.5]
  const tagRegex = /[\[(]([^\]()]{2,60})[\])]/g;
  const toRemove: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(prompt)) !== null) {
    const inner = match[1].trim();
    const fmt = normalizeFormatValue(inner);
    if (fmt && !/correct|ans/i.test(inner)) {
      explicitFormat = fmt;
      toRemove.push(match[0]);
      continue;
    }
    const markMatch = inner.match(/^(\d+(?:\.\d+)?)\s*(?:marks?|pts?|points?)$/i);
    if (markMatch) {
      marks = Number(markMatch[1]);
      toRemove.push(match[0]);
      continue;
    }
    const topicMatch = inner.match(/^(?:topic|type|category)\s*[:\-]\s*(.+)$/i);
    if (topicMatch) {
      topic = topicMatch[1].trim();
      toRemove.push(match[0]);
    }
  }

  for (const seg of toRemove) {
    prompt = prompt.replace(seg, '').trim();
  }

  // Handle "Marks: 2" at end of prompt line
  const trailingMarks = prompt.match(/(?:\s*\|\s*|\s+)Marks?\s*[:=]\s*(\d+(?:\.\d+)?)$/i);
  if (trailingMarks) {
    marks = Number(trailingMarks[1]);
    prompt = prompt.slice(0, trailingMarks.index).trim();
  }

  return { prompt, marks, negativeMarks, explicitFormat, topic };
}

function parseAnswerTokens(
  answerStr: string,
  options: QuestionOption[]
): string[] {
  const trimmed = answerStr.trim();
  if (!trimmed) return [];

  // Match explicit True / False
  if (/^(true|false)$/i.test(trimmed)) {
    const matchOpt = options.find((o) => o.text.trim().toLowerCase() === trimmed.toLowerCase());
    if (matchOpt) return [matchOpt.id];
  }

  // Extract option letters if structured like "A", "A, C", "B; D", "(A) & (C)", "Options A and B"
  const cleanedForLetters = trimmed
    .replace(/\b(?:options?|answers?|and)\b/gi, ',')
    .replace(/[()]/g, '');

  const letterListMatch = cleanedForLetters.match(
    /^\s*([A-F])(?:\s*[,;/&+\s]\s*([A-F]))*\s*$/i
  );
  if (letterListMatch) {
    const letters = cleanedForLetters
      .split(/[,;/&+\s]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s) => /^[A-F]$/.test(s));
    const matchedIds: string[] = [];
    for (const l of letters) {
      const idx = l.charCodeAt(0) - 65;
      if (options[idx] && !matchedIds.includes(options[idx].id)) {
        matchedIds.push(options[idx].id);
      }
    }
    if (matchedIds.length > 0) return matchedIds;
  }

  // Try matching leading "A) Option text"
  const leadLetter = trimmed.match(/^([A-F])\s*[).:\]]\s*(.+)$/i);
  if (leadLetter) {
    const idx = leadLetter[1].toUpperCase().charCodeAt(0) - 65;
    if (options[idx]) return [options[idx].id];
  }

  // Fall back to exact option text matching (supporting ';' or '|' separated multi-text)
  const textCandidates = trimmed
    .split(/[;|]/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const byText = options
    .filter((o) => textCandidates.includes(o.text.trim().toLowerCase()))
    .map((o) => o.id);
  if (byText.length > 0) return byText;

  return [];
}

function parseStructuredQuestionsFromLines(
  rawLines: string[],
  images: ExtractedImageAsset[]
): { questions: Question[]; warnings: string[] } {
  const warnings: string[] = [];

  // Expand horizontal option lines cleanly while preserving image markers
  const expandedLines: string[] = [];
  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    // Split inline image markers cleanly onto their own lines if stuck to text
    const segs = trimmed.split(/(\[\[TIQ_IMG:\d+\]\])/g).map((s) => s.trim()).filter(Boolean);
    for (const seg of segs) {
      if (/^\[\[TIQ_IMG:\d+\]\]$/.test(seg)) {
        expandedLines.push(seg);
      } else {
        expandedLines.push(...splitHorizontalOptionsLine(seg));
      }
    }
  }

  interface BlockBuffer {
    numLabel: string;
    firstLineText: string;
    lines: string[];
  }

  const blocks: BlockBuffer[] = [];
  let currentBlock: BlockBuffer | null = null;
  let expectedNextNum = 1;
  let insideTrailingSection = false;

  const isMetadataLine = (ln: string) =>
    /^(?:Format|Question\s*Format|Type|Question\s*Type|Topic|Category|Subject|Marks?|Points?|Score|Negative(?:\s*Marks?)?|Options?|Correct(?:\s*Answer|\s*Options?)?|Answer|Ans|Key|Text\s*Answer|Expected\s*Answer|Short\s*Answer|Model\s*Answer|Rubric|Grading\s*Rubric|Marking\s*Scheme|Explanation|Answer\s*Explanation|Rationale|Solution)\s*:/i.test(
      ln
    );

  const isOptionLine = (ln: string) =>
    /^(?:\*?\(?[A-Fa-f]\)?\s*[).:\]]\s+|\[[xX✓✔\s]\]\s+)/.test(ln);

  for (const line of expandedLines) {
    // Check explicit Q1. / Question 1:
    const qPrefixMatch = line.match(/^Q(?:uestion)?\s*#?\s*(\d{1,3})\s*[:.)\-–]\s*(.*)$/i);
    // Check plain numeric 1. / 1)
    const numPrefixMatch = !qPrefixMatch
      ? line.match(/^(\d{1,3})\s*[.)]\s+(.+)$/)
      : null;

    let startsQuestion = false;
    let numVal = 0;
    let firstText = '';

    if (qPrefixMatch) {
      startsQuestion = true;
      numVal = Number(qPrefixMatch[1]);
      firstText = qPrefixMatch[2] || '';
    } else if (numPrefixMatch) {
      const candidateNum = Number(numPrefixMatch[1]);
      const candidateBody = numPrefixMatch[2].trim();
      // Only treat bare "1. ..." as a new question if it's sequential (or first question)
      // and we aren't reading numbered steps inside Explanation/Rubric
      const looksReasonableQuestion =
        candidateNum === expectedNextNum ||
        (blocks.length === 0 && candidateNum === 1) ||
        (!insideTrailingSection && candidateNum > expectedNextNum - 1 && candidateNum <= expectedNextNum + 2);
      if (looksReasonableQuestion && candidateBody.length > 1) {
        startsQuestion = true;
        numVal = candidateNum;
        firstText = candidateBody;
      }
    }

    if (startsQuestion) {
      if (currentBlock) blocks.push(currentBlock);
      currentBlock = {
        numLabel: `Q${numVal || blocks.length + 1}`,
        firstLineText: firstText,
        lines: [],
      };
      expectedNextNum = (numVal || blocks.length) + 1;
      insideTrailingSection = false;
      continue;
    }

    if (!currentBlock) {
      // Ignore preamble instructions/header before Q1
      continue;
    }

    if (/^(?:Explanation|Answer\s*Explanation|Rationale|Solution|Rubric|Grading\s*Rubric|Marking\s*Scheme)\s*:/i.test(line)) {
      insideTrailingSection = true;
    } else if (isOptionLine(line) || isMetadataLine(line)) {
      insideTrailingSection = false;
    }

    currentBlock.lines.push(line);
  }

  if (currentBlock) blocks.push(currentBlock);

  const questions: Question[] = [];

  for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
    const block = blocks[bIdx];
    const qLabel = block.numLabel || `Q${bIdx + 1}`;
    const promptLines: string[] = [];
    if (block.firstLineText.trim()) promptLines.push(block.firstLineText.trim());

    let explicitFormat: QuestionType | undefined;
    let topic = '';
    let marks: number | undefined;
    let negativeMarks: number | undefined;
    let rawAnswerString = '';
    let textAnswer = '';
    const rubricLines: string[] = [];
    const explanationLines: string[] = [];
    const rawOptions: RawOptionEntry[] = [];
    let attachedImage: ExtractedImageAsset | null = null;

    type ActiveSection = 'prompt' | 'options' | 'rubric' | 'explanation' | 'textAnswer';
    let activeSection: ActiveSection = 'prompt';

    const parseCombinedMetaChunk = (
      metaLine: string,
      currentSection: ActiveSection
    ): ActiveSection => {
      let nextSection = currentSection;
      // Supports single or pipe-separated metadata like "Marks: 2 | Negative: 0.5 | Type: Networks"
      const parts = metaLine.split(/\s*\|\s*/);
      for (const part of parts) {
        const kv = part.match(/^([A-Za-z\s/]+?)\s*:\s*(.+)$/);
        if (!kv) continue;
        const key = kv[1].trim().toLowerCase();
        const val = kv[2].trim();

        if (key === 'format' || key === 'question format') {
          const parsedFmt = normalizeFormatValue(val);
          if (parsedFmt) explicitFormat = parsedFmt;
        } else if (
          key === 'type' ||
          key === 'question type' ||
          key === 'topic' ||
          key === 'category' ||
          key === 'subject' ||
          key === 'section'
        ) {
          topic = val;
        } else if (key === 'marks' || key === 'mark' || key === 'points' || key === 'score') {
          const n = parseFloat(val);
          if (Number.isFinite(n) && n >= 0) marks = n;
        } else if (key === 'negative' || key === 'negative marks' || key === 'penalty') {
          const n = Math.abs(parseFloat(val));
          if (Number.isFinite(n) && n >= 0) negativeMarks = n;
        } else if (
          key === 'correct' ||
          key === 'correct answer' ||
          key === 'correct option' ||
          key === 'correct options' ||
          key === 'answer' ||
          key === 'ans' ||
          key === 'key'
        ) {
          rawAnswerString = val;
        } else if (
          key === 'text answer' ||
          key === 'expected answer' ||
          key === 'short answer' ||
          key === 'model answer'
        ) {
          textAnswer = val;
          nextSection = 'textAnswer';
        } else if (
          key === 'rubric' ||
          key === 'grading rubric' ||
          key === 'marking scheme' ||
          key === 'evaluation criteria'
        ) {
          rubricLines.push(val);
          nextSection = 'rubric';
        } else if (
          key === 'explanation' ||
          key === 'answer explanation' ||
          key === 'rationale' ||
          key === 'solution'
        ) {
          explanationLines.push(val);
          nextSection = 'explanation';
        }
      }
      return nextSection;
    };

    for (const line of block.lines) {
      // Check image marker
      let lineWithoutImg = line;
      IMAGE_MARKER_REGEX.lastIndex = 0;
      const imgMatch = IMAGE_MARKER_REGEX.exec(line);
      if (imgMatch) {
        const imgIdx = Number(imgMatch[1]);
        if (!attachedImage && images[imgIdx]) {
          attachedImage = images[imgIdx];
        }
        lineWithoutImg = line.replace(IMAGE_MARKER_REGEX, '').trim();
        if (!lineWithoutImg) continue;
      }

      if (/^Options?\s*:?\s*$/i.test(lineWithoutImg)) {
        activeSection = 'options';
        continue;
      }

      if (/^Options?\s*:\s*\S+/i.test(lineWithoutImg)) {
        activeSection = 'options';
        const after = lineWithoutImg.replace(/^Options?\s*:\s*/i, '').trim();
        for (const sub of splitHorizontalOptionsLine(after)) {
          const optM = sub.match(/^(?:\*?)\(?([A-Fa-f])\)?\s*[).:\]]\s+(.+)$/);
          if (optM) {
            const { text, isCorrect } = stripInlineCorrectMarkers(optM[2]);
            rawOptions.push({ letter: optM[1].toUpperCase(), text, markedCorrect: isCorrect });
          }
        }
        continue;
      }

      if (isMetadataLine(lineWithoutImg)) {
        // Multi-key line separated by | or standalone Key: Value
        activeSection = parseCombinedMetaChunk(lineWithoutImg, activeSection);
        continue;
      }

      // Check option line
      const optLetterMatch = lineWithoutImg.match(/^(\*?)\(?([A-Fa-f])\)?\s*[).:\]]\s+(.+)$/);
      const optCheckMatch = !optLetterMatch
        ? lineWithoutImg.match(/^(?:[-•*]?\s*)\[([xX✓✔\s])\]\s+(.+)$/)
        : null;

      if (optLetterMatch) {
        activeSection = 'options';
        const leadStar = optLetterMatch[1] === '*';
        const letter = optLetterMatch[2].toUpperCase();
        const { text, isCorrect } = stripInlineCorrectMarkers(optLetterMatch[3]);
        rawOptions.push({
          letter,
          text,
          markedCorrect: leadStar || isCorrect,
        });
        continue;
      }

      if (optCheckMatch) {
        activeSection = 'options';
        const checked = /[xX✓✔]/.test(optCheckMatch[1]);
        const { text, isCorrect } = stripInlineCorrectMarkers(optCheckMatch[2]);
        const letter = String.fromCharCode(65 + rawOptions.length);
        rawOptions.push({
          letter,
          text,
          markedCorrect: checked || isCorrect,
        });
        continue;
      }

      // Continuation line within active section
      if (activeSection === 'explanation') {
        explanationLines.push(lineWithoutImg);
      } else if (activeSection === 'rubric') {
        rubricLines.push(lineWithoutImg);
      } else if (activeSection === 'textAnswer') {
        textAnswer = textAnswer ? `${textAnswer} ${lineWithoutImg}` : lineWithoutImg;
      } else if (activeSection === 'options' && rawOptions.length > 0) {
        const last = rawOptions[rawOptions.length - 1];
        const { text, isCorrect } = stripInlineCorrectMarkers(lineWithoutImg);
        last.text = `${last.text} ${text}`.trim();
        if (isCorrect) last.markedCorrect = true;
      } else {
        promptLines.push(lineWithoutImg);
      }
    }

    const joinedPrompt = promptLines.join('\n').trim();
    const inlineExtracted = extractInlineMarksAndTags(joinedPrompt);
    const finalPrompt = inlineExtracted.prompt;
    if (!explicitFormat && inlineExtracted.explicitFormat) {
      explicitFormat = inlineExtracted.explicitFormat;
    }
    if (marks === undefined && inlineExtracted.marks !== undefined) {
      marks = inlineExtracted.marks;
    }
    if (!topic && inlineExtracted.topic) {
      topic = inlineExtracted.topic;
    }

    // Build QuestionOptions
    let options: QuestionOption[] = rawOptions.map((o) => ({
      id: crypto.randomUUID(),
      text: o.text || `Option ${o.letter}`,
    }));

    // Handle inline [CORRECT] markers on options
    let correctOptionIds: string[] = [];
    rawOptions.forEach((ro, idx) => {
      if (ro.markedCorrect && options[idx]) {
        correctOptionIds.push(options[idx].id);
      }
    });

    // If Answer: line was provided on an objective question, resolve option IDs
    if (rawAnswerString) {
      if (options.length === 0 && /^(true|false)$/i.test(rawAnswerString.trim())) {
        const tOpt = { id: crypto.randomUUID(), text: 'True' };
        const fOpt = { id: crypto.randomUUID(), text: 'False' };
        options = [tOpt, fOpt];
        if (!explicitFormat) explicitFormat = 'true_false';
      }

      if (options.length > 0) {
        const resolved = parseAnswerTokens(rawAnswerString, options);
        if (resolved.length > 0) {
          correctOptionIds = resolved;
        }
      } else if (!textAnswer) {
        textAnswer = rawAnswerString.trim();
      }
    }

    // Determine QuestionType
    let finalType: QuestionType;
    if (explicitFormat) {
      finalType = explicitFormat;
    } else if (rubricLines.length > 0 && options.length === 0) {
      finalType = 'descriptive';
    } else if (options.length === 0 && textAnswer) {
      finalType = 'short_answer';
    } else if (options.length === 0) {
      finalType = (marks ?? 0) >= 4 ? 'descriptive' : 'short_answer';
    } else if (
      options.length === 2 &&
      options[0].text.toLowerCase() === 'true' &&
      options[1].text.toLowerCase() === 'false'
    ) {
      finalType = 'true_false';
    } else if (correctOptionIds.length > 1) {
      finalType = 'multiple_choice';
    } else {
      finalType = 'single_choice';
    }

    // Normalize structure for chosen format
    if (finalType === 'true_false' && options.length === 0) {
      const tOpt = { id: crypto.randomUUID(), text: 'True' };
      const fOpt = { id: crypto.randomUUID(), text: 'False' };
      options = [tOpt, fOpt];
      if (rawAnswerString) {
        correctOptionIds = parseAnswerTokens(rawAnswerString, options);
      }
    }

    if (finalType === 'short_answer' || finalType === 'descriptive') {
      options = [];
      correctOptionIds = [];
      negativeMarks = 0;
    } else if (finalType === 'single_choice' || finalType === 'true_false') {
      if (options.length === 0) {
        warnings.push(`${qLabel}: No options found for ${finalType}; added placeholder options A–B.`);
        options =
          finalType === 'true_false'
            ? [
                { id: crypto.randomUUID(), text: 'True' },
                { id: crypto.randomUUID(), text: 'False' },
              ]
            : [
                { id: crypto.randomUUID(), text: 'Option A' },
                { id: crypto.randomUUID(), text: 'Option B' },
              ];
      }
      if (correctOptionIds.length === 0) {
        correctOptionIds = [options[0].id];
        warnings.push(`${qLabel}: No correct answer marker found — defaulted to Option A; please review.`);
      } else if (correctOptionIds.length > 1) {
        correctOptionIds = [correctOptionIds[0]];
      }
    } else if (finalType === 'multiple_choice') {
      if (options.length === 0) {
        warnings.push(`${qLabel}: No options found for multiple choice; added placeholders.`);
        options = [
          { id: crypto.randomUUID(), text: 'Option A' },
          { id: crypto.randomUUID(), text: 'Option B' },
          { id: crypto.randomUUID(), text: 'Option C' },
          { id: crypto.randomUUID(), text: 'Option D' },
        ];
      }
      if (correctOptionIds.length === 0) {
        correctOptionIds = [options[0].id];
        warnings.push(`${qLabel}: No correct option marker found — defaulted to Option A; please review.`);
      }
    }

    if (!finalPrompt) {
      warnings.push(`${qLabel}: Question prompt was empty — added placeholder prompt.`);
    }

    const finalMarks =
      marks !== undefined && Number.isFinite(marks)
        ? marks
        : finalType === 'descriptive'
          ? 5
          : 2;
    const finalNegative =
      finalType === 'short_answer' || finalType === 'descriptive'
        ? 0
        : negativeMarks !== undefined && Number.isFinite(negativeMarks)
          ? negativeMarks
          : 0;

    questions.push({
      id: crypto.randomUUID(),
      type: finalType,
      topic: topic.trim() || 'General',
      prompt: finalPrompt || `${qLabel} Prompt`,
      ...(attachedImage
        ? { imageUrl: attachedImage.dataUrl, imageName: attachedImage.imageName }
        : {}),
      options,
      correctOptionIds,
      correctTextAnswer: textAnswer.trim(),
      gradingRubric: rubricLines.join('\n').trim(),
      marks: finalMarks,
      negativeMarks: finalNegative,
      explanation: explanationLines.join('\n').trim(),
      order: questions.length + 1,
    });
  }

  return { questions, warnings };
}

interface SpreadsheetColumnMap {
  questionNo?: number;
  prompt: number;
  format?: number;
  topic?: number;
  marks?: number;
  negativeMarks?: number;
  optionsByLetter: Map<string, number>;
  combinedOptions?: number;
  correctAnswer?: number;
  textAnswer?: number;
  gradingRubric?: number;
  explanation?: number;
  imageUrl?: number;
}

function normalizeHeaderCell(cell: unknown): string {
  return String(cell ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^a-z0-9/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectSpreadsheetHeaderMap(row: unknown[]): SpreadsheetColumnMap | null {
  let questionNo: number | undefined;
  let prompt: number | undefined;
  let format: number | undefined;
  let topic: number | undefined;
  let marks: number | undefined;
  let negativeMarks: number | undefined;
  const optionsByLetter = new Map<string, number>();
  let combinedOptions: number | undefined;
  let correctAnswer: number | undefined;
  let textAnswer: number | undefined;
  let gradingRubric: number | undefined;
  let explanation: number | undefined;
  let imageUrl: number | undefined;

  for (let colIdx = 0; colIdx < row.length; colIdx++) {
    const h = normalizeHeaderCell(row[colIdx]);
    if (!h) continue;

    if (
      questionNo === undefined &&
      /^(?:question\s*no|q\s*no|qno|question\s*number|q\s*number|s\s*no|sno|sl\s*no|sr\s*no|no|number|q\s*id)$/.test(
        h
      )
    ) {
      questionNo = colIdx;
      continue;
    }

    if (
      prompt === undefined &&
      /^(?:question\s*prompt|question\s*text|question\s*statement|question\s*stem|question|questions|prompt|statement|stem|problem)$/.test(
        h
      )
    ) {
      prompt = colIdx;
      continue;
    }

    if (
      format === undefined &&
      /^(?:format|question\s*format|format\s*type|q\s*format|question\s*mode)$/.test(h)
    ) {
      format = colIdx;
      continue;
    }

    if (
      topic === undefined &&
      /^(?:type\s*\/\s*topic|type\s*topic|topic\s*\/\s*type|topic|type|question\s*type|category|subject|section|skill|domain|module|unit)$/.test(
        h
      )
    ) {
      topic = colIdx;
      continue;
    }

    if (
      negativeMarks === undefined &&
      /^(?:negative\s*marks?|negative|neg\s*marks?|penalty|minus\s*marks?|wrong\s*marks?|deduction)$/.test(
        h
      )
    ) {
      negativeMarks = colIdx;
      continue;
    }

    if (
      marks === undefined &&
      /^(?:marks?|points?|score|max\s*marks?|positive\s*marks?|weight|weightage)$/.test(h)
    ) {
      marks = colIdx;
      continue;
    }

    const optMatch = h.match(/^(?:option|choice|opt|ans\s*option)\s*([a-f1-6])$/);
    if (optMatch) {
      const token = optMatch[1].toUpperCase();
      const letter =
        token >= '1' && token <= '6'
          ? String.fromCharCode(64 + Number(token))
          : token;
      if (!optionsByLetter.has(letter)) {
        optionsByLetter.set(letter, colIdx);
      }
      continue;
    }

    if (/^[a-f]$/.test(h)) {
      const letter = h.toUpperCase();
      if (!optionsByLetter.has(letter)) {
        optionsByLetter.set(letter, colIdx);
      }
      continue;
    }

    if (combinedOptions === undefined && /^(?:options|choices|answer\s*choices)$/.test(h)) {
      combinedOptions = colIdx;
      continue;
    }

    if (
      textAnswer === undefined &&
      /^(?:text\s*answer|expected\s*answer|short\s*answer|model\s*answer|exact\s*answer|fill\s*answer)$/.test(
        h
      )
    ) {
      textAnswer = colIdx;
      continue;
    }

    if (
      correctAnswer === undefined &&
      /^(?:correct\s*answers?|correct\s*options?|correct\s*choice|correct|answers?|answer\s*key|key|ans|right\s*answer)$/.test(
        h
      )
    ) {
      correctAnswer = colIdx;
      continue;
    }

    if (
      gradingRubric === undefined &&
      /^(?:grading\s*rubric|rubric|marking\s*scheme|evaluation\s*criteria|grading\s*criteria|rubric\s*notes?)$/.test(
        h
      )
    ) {
      gradingRubric = colIdx;
      continue;
    }

    if (
      explanation === undefined &&
      /^(?:explanation|answer\s*explanation|rationale|solution|solution\s*note|feedback|reason)$/.test(
        h
      )
    ) {
      explanation = colIdx;
      continue;
    }

    if (
      imageUrl === undefined &&
      /^(?:image\s*url|image|diagram|figure|image\s*link|diagram\s*url)$/.test(h)
    ) {
      imageUrl = colIdx;
      continue;
    }
  }

  // Require at least a prompt column AND at least one other recognized question metadata/option column
  const supportingColsCount =
    (format !== undefined ? 1 : 0) +
    (topic !== undefined ? 1 : 0) +
    (marks !== undefined ? 1 : 0) +
    optionsByLetter.size +
    (combinedOptions !== undefined ? 1 : 0) +
    (correctAnswer !== undefined ? 1 : 0) +
    (textAnswer !== undefined ? 1 : 0) +
    (gradingRubric !== undefined ? 1 : 0);

  if (prompt === undefined || supportingColsCount === 0) {
    return null;
  }

  return {
    questionNo,
    prompt,
    format,
    topic,
    marks,
    negativeMarks,
    optionsByLetter,
    combinedOptions,
    correctAnswer,
    textAnswer,
    gradingRubric,
    explanation,
    imageUrl,
  };
}

async function extractXlsxRowImages(
  buffer: ArrayBuffer
): Promise<Map<number, ExtractedImageAsset>> {
  const rowImages = new Map<number, ExtractedImageAsset>();
  try {
    const zip = await JSZip.loadAsync(buffer);
    const drawingFiles = Object.keys(zip.files).filter((p) =>
      /^xl\/drawings\/drawing\d+\.xml$/i.test(p)
    );
    for (const drawingPath of drawingFiles) {
      const drawingName = drawingPath.split('/').pop() || '';
      const relsPath = `xl/drawings/_rels/${drawingName}.rels`;
      const relsFile = zip.file(relsPath);
      const relTargets = new Map<string, string>();
      if (relsFile) {
        const relsXml = await relsFile.async('string');
        const relsDoc = new DOMParser().parseFromString(relsXml, 'application/xml');
        const relEls = Array.from(relsDoc.getElementsByTagName('*')).filter(
          (n) => (n.localName || '').toLowerCase() === 'relationship'
        );
        for (const rel of relEls) {
          const id = rel.getAttribute('Id');
          const target = rel.getAttribute('Target');
          if (id && target) {
            const normalizedTarget = target
              .replace(/^\.\.\//, 'xl/')
              .replace(/^\.?\//, '');
            relTargets.set(
              id,
              normalizedTarget.startsWith('xl/') ? normalizedTarget : `xl/${normalizedTarget}`
            );
          }
        }
      }

      const drawingXml = await zip.file(drawingPath)!.async('string');
      const xmlDoc = new DOMParser().parseFromString(drawingXml, 'application/xml');
      const anchors = Array.from(xmlDoc.getElementsByTagName('*')).filter((n) => {
        const ln = (n.localName || '').toLowerCase();
        return ln === 'twocellanchor' || ln === 'onecellanchor';
      });

      for (const anchor of anchors) {
        const fromEl = Array.from(anchor.getElementsByTagName('*')).find(
          (n) => (n.localName || '').toLowerCase() === 'from'
        );
        const rowEl = fromEl
          ? Array.from(fromEl.getElementsByTagName('*')).find(
              (n) => (n.localName || '').toLowerCase() === 'row'
            )
          : null;
        const blipEl = Array.from(anchor.getElementsByTagName('*')).find(
          (n) => (n.localName || '').toLowerCase() === 'blip'
        );
        if (!rowEl || !blipEl) continue;
        const rowIdx = parseInt(rowEl.textContent || '', 10);
        const embedId =
          blipEl.getAttribute('r:embed') ||
          blipEl.getAttributeNS(
            'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
            'embed'
          ) ||
          blipEl.getAttribute('embed');
        if (!Number.isFinite(rowIdx) || !embedId) continue;
        const mediaTarget = relTargets.get(embedId);
        if (!mediaTarget) continue;
        const mediaFile = zip.file(mediaTarget);
        if (!mediaFile) continue;
        const mime = getMimeFromFilename(mediaTarget);
        const bytes = await mediaFile.async('uint8array');
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        const blob = new Blob([copy.buffer], { type: mime });
        const imgName = mediaTarget.split('/').pop() || `row-${rowIdx + 1}.png`;
        const asset = await normalizeImageBlobToDataUrl(blob, imgName);
        if (asset && !rowImages.has(rowIdx)) {
          rowImages.set(rowIdx, asset);
        }
      }
    }
  } catch {
    // Non-fatal: spreadsheet parsing still proceeds even without embedded drawings
  }
  return rowImages;
}

async function parseQuestionsFromSpreadsheet(
  buffer: ArrayBuffer,
  fileFormat: 'xlsx' | 'xls' | 'csv'
): Promise<{ questions: Question[]; warnings: string[] }> {
  const warnings: string[] = [];
  let workbook: XLSX.WorkBook;
  try {
    if (fileFormat === 'csv') {
      const csvText = new TextDecoder('utf-8', { fatal: false })
        .decode(buffer)
        .replace(/^\uFEFF/, '');
      workbook = XLSX.read(csvText, { type: 'string', raw: false });
    } else {
      workbook = XLSX.read(buffer, { type: 'array', raw: false });
    }
  } catch {
    throw new Error(
      'Could not read the uploaded spreadsheet. Please verify that it is a valid Excel (.xlsx, .xls) or CSV (.csv) file.'
    );
  }

  const rowImages =
    fileFormat === 'xlsx' ? await extractXlsxRowImages(buffer) : new Map<number, ExtractedImageAsset>();

  const questions: Question[] = [];
  let foundTabularSheet = false;

  const candidateSheetNames = workbook.SheetNames.filter(
    (name) => !/^(?:formatting[\s_-]*rules|rules|instructions|readme|guide)$/i.test(name.trim())
  );
  const sheetsToScan =
    candidateSheetNames.length > 0 ? candidateSheetNames : workbook.SheetNames;

  for (const sheetName of sheetsToScan) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: true,
    });

    let headerRowIndex = -1;
    let colMap: SpreadsheetColumnMap | null = null;

    const maxHeaderScan = Math.min(rows.length, 30);
    for (let r = 0; r < maxHeaderScan; r++) {
      const candidate = detectSpreadsheetHeaderMap(rows[r] || []);
      if (candidate) {
        headerRowIndex = r;
        colMap = candidate;
        break;
      }
    }

    if (!colMap || headerRowIndex === -1) {
      continue;
    }

    foundTabularSheet = true;
    const orderedOptionLetters = Array.from(colMap.optionsByLetter.keys()).sort();

    for (let r = headerRowIndex + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const readCell = (colIdx: number | undefined): string =>
        colIdx !== undefined && colIdx < row.length ? String(row[colIdx] ?? '').trim() : '';

      const rawPrompt = readCell(colMap.prompt);
      const rawFormat = readCell(colMap.format);
      const rawTopic = readCell(colMap.topic);
      const rawMarks = readCell(colMap.marks);
      const rawNegative = readCell(colMap.negativeMarks);
      const rawCorrect = readCell(colMap.correctAnswer);
      const rawTextAnswer = readCell(colMap.textAnswer);
      const rawRubric = readCell(colMap.gradingRubric);
      const rawExplanation = readCell(colMap.explanation);
      const rawImageUrl = readCell(colMap.imageUrl);
      const rawQNo = readCell(colMap.questionNo);

      // Check if entire row is empty
      const hasAnyOptionCell = orderedOptionLetters.some((letter) =>
        Boolean(readCell(colMap!.optionsByLetter.get(letter)))
      );
      if (
        !rawPrompt &&
        !hasAnyOptionCell &&
        !rawCorrect &&
        !rawTextAnswer &&
        !rawRubric &&
        !rowImages.has(r)
      ) {
        continue;
      }

      // Skip accidental duplicate header rows or comment rows starting with # or *
      if (
        /^question\s*(?:prompt|text)$/i.test(rawPrompt) &&
        /^format$/i.test(rawFormat || 'format')
      ) {
        continue;
      }
      if (/^(?:#|\*\s*rule|\*\s*note)/i.test(rawPrompt)) {
        continue;
      }

      const qLabel = rawQNo
        ? /^q/i.test(rawQNo)
          ? rawQNo.toUpperCase()
          : `Q${rawQNo}`
        : `Q${questions.length + 1}`;

      // Strip leading "Q1." or "1." if faculty included it inside the Question Prompt cell
      const cleanedPrompt = rawPrompt.replace(/^(?:Q(?:uestion)?\s*#?\s*\d+\s*[:.)\-–]\s*)/i, '').trim();
      const inlineExtracted = extractInlineMarksAndTags(cleanedPrompt);
      const finalPrompt = inlineExtracted.prompt;

      let explicitFormat = normalizeFormatValue(rawFormat) ?? inlineExtracted.explicitFormat;
      const topic = rawTopic || inlineExtracted.topic || 'General';

      const parsedMarks = rawMarks !== '' ? parseFloat(rawMarks) : NaN;
      const marks = Number.isFinite(parsedMarks) && parsedMarks >= 0 ? parsedMarks : inlineExtracted.marks;

      const parsedNeg = rawNegative !== '' ? Math.abs(parseFloat(rawNegative)) : NaN;
      let negativeMarks =
        Number.isFinite(parsedNeg) && parsedNeg >= 0 ? parsedNeg : inlineExtracted.negativeMarks;

      // Collect options from Option A..F columns or combined Options column
      const rawOptions: RawOptionEntry[] = [];
      for (const letter of orderedOptionLetters) {
        const cellVal = readCell(colMap.optionsByLetter.get(letter));
        if (!cellVal) continue;
        // Strip leading "A)" if faculty also typed "A) ..." inside the Option A cell
        const withoutPrefix = cellVal
          .replace(new RegExp(`^\\(?${letter}\\)?\\s*[).:\\]]\\s+`, 'i'), '')
          .trim();
        const { text, isCorrect } = stripInlineCorrectMarkers(withoutPrefix);
        if (text) {
          rawOptions.push({ letter, text, markedCorrect: isCorrect });
        }
      }

      if (rawOptions.length === 0 && colMap.combinedOptions !== undefined) {
        const combinedVal = readCell(colMap.combinedOptions);
        if (combinedVal) {
          const splitParts = combinedVal
            .split(/\r?\n|\s*\|\s*|\s*;\s*/)
            .map((s) => s.trim())
            .filter(Boolean);
          splitParts.forEach((part, idx) => {
            const m = part.match(/^(\*?)\(?([A-Fa-f])\)?\s*[).:\]]\s+(.+)$/);
            const letter = m ? m[2].toUpperCase() : String.fromCharCode(65 + idx);
            const rawBody = m ? m[3] : part;
            const { text, isCorrect } = stripInlineCorrectMarkers(rawBody);
            rawOptions.push({
              letter,
              text,
              markedCorrect: (m ? m[1] === '*' : false) || isCorrect,
            });
          });
        }
      }

      let options: QuestionOption[] = rawOptions.map((ro) => ({
        id: crypto.randomUUID(),
        text: ro.text,
      }));

      let correctOptionIds: string[] = [];
      rawOptions.forEach((ro, idx) => {
        if (ro.markedCorrect && options[idx]) {
          correctOptionIds.push(options[idx].id);
        }
      });

      let textAnswer = rawTextAnswer;

      if (rawCorrect) {
        if (
          options.length === 0 &&
          (explicitFormat === 'true_false' || /^(true|false)$/i.test(rawCorrect.trim()))
        ) {
          options = [
            { id: crypto.randomUUID(), text: 'True' },
            { id: crypto.randomUUID(), text: 'False' },
          ];
          if (!explicitFormat) explicitFormat = 'true_false';
        }

        if (options.length > 0 && explicitFormat !== 'short_answer' && explicitFormat !== 'descriptive') {
          const resolved = parseAnswerTokens(rawCorrect, options);
          if (resolved.length > 0) {
            correctOptionIds = resolved;
          }
        } else if (!textAnswer) {
          textAnswer = rawCorrect;
        }
      }

      // Determine final QuestionType
      let finalType: QuestionType;
      if (explicitFormat) {
        finalType = explicitFormat;
      } else if (rawRubric && options.length === 0) {
        finalType = 'descriptive';
      } else if (options.length === 0 && textAnswer) {
        finalType = 'short_answer';
      } else if (options.length === 0) {
        finalType = (marks ?? 0) >= 4 ? 'descriptive' : 'short_answer';
      } else if (
        options.length === 2 &&
        options[0].text.toLowerCase() === 'true' &&
        options[1].text.toLowerCase() === 'false'
      ) {
        finalType = 'true_false';
      } else if (correctOptionIds.length > 1) {
        finalType = 'multiple_choice';
      } else {
        finalType = 'single_choice';
      }

      if (finalType === 'true_false' && options.length === 0) {
        options = [
          { id: crypto.randomUUID(), text: 'True' },
          { id: crypto.randomUUID(), text: 'False' },
        ];
        if (rawCorrect) {
          correctOptionIds = parseAnswerTokens(rawCorrect, options);
        }
      }

      if (finalType === 'short_answer' || finalType === 'descriptive') {
        if (finalType === 'short_answer' && !textAnswer && rawCorrect) {
          textAnswer = rawCorrect;
        }
        options = [];
        correctOptionIds = [];
        negativeMarks = 0;
      } else if (finalType === 'single_choice' || finalType === 'true_false') {
        if (options.length === 0) {
          warnings.push(
            `${qLabel} (Row ${r + 1}): No options found for ${finalType}; added placeholder options A–B.`
          );
          options =
            finalType === 'true_false'
              ? [
                  { id: crypto.randomUUID(), text: 'True' },
                  { id: crypto.randomUUID(), text: 'False' },
                ]
              : [
                  { id: crypto.randomUUID(), text: 'Option A' },
                  { id: crypto.randomUUID(), text: 'Option B' },
                ];
        }
        if (correctOptionIds.length === 0) {
          correctOptionIds = [options[0].id];
          warnings.push(
            `${qLabel} (Row ${r + 1}): No valid Correct Answer match found — defaulted to Option A; please review.`
          );
        } else if (correctOptionIds.length > 1) {
          correctOptionIds = [correctOptionIds[0]];
        }
      } else if (finalType === 'multiple_choice') {
        if (options.length === 0) {
          warnings.push(
            `${qLabel} (Row ${r + 1}): No options found for multiple choice; added placeholders.`
          );
          options = [
            { id: crypto.randomUUID(), text: 'Option A' },
            { id: crypto.randomUUID(), text: 'Option B' },
            { id: crypto.randomUUID(), text: 'Option C' },
            { id: crypto.randomUUID(), text: 'Option D' },
          ];
        }
        if (correctOptionIds.length === 0) {
          correctOptionIds = [options[0].id];
          warnings.push(
            `${qLabel} (Row ${r + 1}): No valid Correct Answer match found — defaulted to Option A; please review.`
          );
        }
      }

      if (!finalPrompt) {
        warnings.push(`${qLabel} (Row ${r + 1}): Question prompt was empty — added placeholder prompt.`);
      }

      const finalMarks =
        marks !== undefined && Number.isFinite(marks)
          ? marks
          : finalType === 'descriptive'
            ? 5
            : 2;

      const finalNegative =
        finalType === 'short_answer' || finalType === 'descriptive'
          ? 0
          : negativeMarks !== undefined && Number.isFinite(negativeMarks)
            ? negativeMarks
            : 0;

      const embeddedRowImage = rowImages.get(r);
      const attachedImage: ExtractedImageAsset | null = embeddedRowImage
        ? embeddedRowImage
        : rawImageUrl && /^(?:data:image\/|https?:\/\/)/i.test(rawImageUrl)
          ? { dataUrl: rawImageUrl, imageName: `${qLabel.toLowerCase()}-diagram.png` }
          : null;

      questions.push({
        id: crypto.randomUUID(),
        type: finalType,
        topic: topic.trim() || 'General',
        prompt: finalPrompt || `${qLabel} Prompt`,
        ...(attachedImage
          ? { imageUrl: attachedImage.dataUrl, imageName: attachedImage.imageName }
          : {}),
        options,
        correctOptionIds,
        correctTextAnswer: textAnswer.trim(),
        gradingRubric: rawRubric.trim(),
        marks: finalMarks,
        negativeMarks: finalNegative,
        explanation: rawExplanation.trim(),
        order: questions.length + 1,
      });
    }
  }

  // Fallback: if faculty created a single-column vertical list ("Q1. ...", "Format: ...", "A) ...") inside Excel/CSV
  if (!foundTabularSheet || questions.length === 0) {
    const fallbackLines: string[] = [];
    for (const sheetName of sheetsToScan) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: '',
        blankrows: false,
      });
      for (const row of rows) {
        const line = (row || [])
          .map((c) => String(c ?? '').trim())
          .filter(Boolean)
          .join(' ');
        if (line) fallbackLines.push(line);
      }
    }
    const lineParsed = parseStructuredQuestionsFromLines(fallbackLines, []);
    if (lineParsed.questions.length > 0) {
      return lineParsed;
    }
  }

  return { questions, warnings };
}

export async function parseQuestionsFromDocument(
  file: File
): Promise<DocumentQuestionParseResult> {
  const fileName = file.name || 'uploaded-document';
  const lower = fileName.toLowerCase();
  const buffer = await file.arrayBuffer();
  const headBytes = new Uint8Array(buffer.slice(0, 8));

  const isZipMagic =
    headBytes[0] === 0x50 && headBytes[1] === 0x4b && headBytes[2] === 0x03 && headBytes[3] === 0x04;
  const isPdfMagic =
    headBytes[0] === 0x25 && headBytes[1] === 0x50 && headBytes[2] === 0x44 && headBytes[3] === 0x46;

  // Check Excel (.xlsx, .xls) and CSV (.csv) FIRST before generic isZipMagic (.xlsx is also a PK zip container)
  if (
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xls') ||
    lower.endsWith('.csv') ||
    file.type === 'text/csv' ||
    file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    file.type === 'application/vnd.ms-excel'
  ) {
    const sheetFormat: 'xlsx' | 'xls' | 'csv' = lower.endsWith('.csv')
      ? 'csv'
      : lower.endsWith('.xls')
        ? 'xls'
        : 'xlsx';
    const sheetRes = await parseQuestionsFromSpreadsheet(buffer, sheetFormat);
    if (sheetRes.questions.length === 0) {
      throw new Error(
        'No valid question rows found in this spreadsheet. Ensure your sheet has a "Question Prompt" column (plus Option A–D, Correct Answer, Marks, etc.) or download the Demo Excel / Demo CSV template.'
      );
    }
    return {
      fileName,
      fileFormat: sheetFormat,
      questions: sheetRes.questions,
      warnings: sheetRes.warnings,
      summary: summarizeQuestions(sheetRes.questions),
    };
  }

  let fileFormat: DocumentQuestionParseResult['fileFormat'] = 'text';
  let lines: string[] = [];
  let images: ExtractedImageAsset[] = [];
  const warnings: string[] = [];

  if (lower.endsWith('.pdf') || isPdfMagic || file.type === 'application/pdf') {
    fileFormat = 'pdf';
    const pdfRes = await extractPdfLinesAndImages(buffer);
    lines = pdfRes.lines;
    images = pdfRes.images;
  } else if (lower.endsWith('.docx') || isZipMagic) {
    fileFormat = lower.endsWith('.doc') ? 'doc' : 'docx';
    const docxRes = await extractDocxLinesAndImages(buffer);
    lines = docxRes.lines;
    images = docxRes.images;
    warnings.push(...docxRes.warnings);
  } else if (lower.endsWith('.doc') || file.type === 'application/msword') {
    fileFormat = 'doc';
    const textPreview = new TextDecoder('utf-8', { fatal: false }).decode(buffer.slice(0, 2048));
    if (textPreview.trimStart().startsWith('{\\rtf')) {
      const fullRtf = new TextDecoder('latin1').decode(buffer);
      const rtfRes = decodeRtfToLinesAndImages(fullRtf);
      lines = rtfRes.lines;
      images = rtfRes.images;
    } else if (/<(?:html|w:wordDocument|!DOCTYPE)/i.test(textPreview) || /Content-Type:/i.test(textPreview)) {
      const fullHtml = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
      const htmlRes = decodeHtmlOrMhtmlDoc(fullHtml);
      lines = htmlRes.lines;
      images = htmlRes.images;
    } else {
      lines = extractLegacyBinaryDocLines(new Uint8Array(buffer));
      warnings.push(
        'Legacy binary .doc file detected. Text extracted cleanly, though embedded images inside binary .doc files require .docx or .pdf format.'
      );
    }
  } else {
    fileFormat = 'text';
    const txt = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
    lines = txt
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
  }

  const parsed = parseStructuredQuestionsFromLines(lines, images);
  warnings.push(...parsed.warnings);

  if (parsed.questions.length === 0) {
    throw new Error(
      'No structured questions found in this document. Start each question with "Q1.", "Q2.", etc., or download the Demo PDF, DOCX, Excel, or CSV template to inspect the exact format.'
    );
  }

  return {
    fileName,
    fileFormat,
    questions: parsed.questions,
    warnings,
    summary: summarizeQuestions(parsed.questions),
  };
}

function createDemoDiagramPngDataUrl(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 560;
  canvas.height = 200;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('Network Topology Diagram (Client -> Router -> Server)', 24, 34);

  const boxes = [
    { x: 40, label: 'Client Host', sub: '192.168.1.10', color: '#E0F2FE', border: '#0284C7' },
    { x: 215, label: 'Gateway Router', sub: 'Latency: 4 ms', color: '#EEF2FF', border: '#4F46E5' },
    { x: 390, label: 'App Server', sub: 'Port 443 HTTPS', color: '#ECFDF5', border: '#059669' },
  ];

  boxes.forEach((b, idx) => {
    ctx.fillStyle = b.color;
    ctx.strokeStyle = b.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(b.x, 62, 130, 88, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + 65, 100);
    ctx.fillStyle = '#475569';
    ctx.font = '12px monospace';
    ctx.fillText(b.sub, b.x + 65, 124);

    if (idx < boxes.length - 1) {
      const startX = b.x + 130;
      const endX = boxes[idx + 1].x;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(startX + 4, 106);
      ctx.lineTo(endX - 6, 106);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(endX - 12, 100);
      ctx.lineTo(endX - 4, 106);
      ctx.lineTo(endX - 12, 112);
      ctx.fillStyle = '#334155';
      ctx.fill();
    }
  });

  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = '12px sans-serif';
  ctx.fillText('Figure 1.1 — Standard TLS 1.3 handshake path over TCP Port 443', 24, 176);

  return canvas.toDataURL('image/png');
}

interface DemoQuestionSample {
  header: string;
  lines: string[];
  includeDiagram?: boolean;
}

const DEMO_QUESTION_SAMPLES: DemoQuestionSample[] = [
  {
    header: 'Q1. Refer to the network diagram below. Which port is used for encrypted HTTPS traffic to the App Server?',
    includeDiagram: true,
    lines: [
      'Format: Single Choice',
      'Type: Computer Networks',
      'Marks: 2 | Negative: 0.5',
      'A) Port 21 (FTP)',
      'B) Port 80 (HTTP)',
      'C) Port 443 (HTTPS) [CORRECT]',
      'D) Port 25 (SMTP)',
      'Answer: C',
      'Explanation: HTTPS secures HTTP over TLS and listens on TCP Port 443 by default.',
    ],
  },
  {
    header: 'Q2. Which of the following properties belong to ACID transactions in a relational database? (Select all that apply)',
    lines: [
      'Format: Multiple Choice',
      'Type: Database Management',
      'Marks: 3 | Negative: 1',
      'A) Atomicity [CORRECT]',
      'B) Volatility',
      'C) Isolation [CORRECT]',
      'D) Redundancy',
      'Answer: A, C',
      'Explanation: ACID stands for Atomicity, Consistency, Isolation, and Durability.',
    ],
  },
  {
    header: 'Q3. In Operating Systems, a deadlock can occur only when all four Coffman conditions hold simultaneously.',
    lines: [
      'Format: True/False',
      'Type: Operating Systems',
      'Marks: 1 | Negative: 0',
      'A) True [CORRECT]',
      'B) False',
      'Answer: A',
      'Explanation: Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait must all be true.',
    ],
  },
  {
    header: 'Q4. What is the worst-case time complexity of Merge Sort on an array of n elements?',
    lines: [
      'Format: Short Answer',
      'Type: Data Structures & Algorithms',
      'Marks: 2 | Negative: 0',
      'Text Answer: O(n log n)',
      'Explanation: Merge Sort divides the array in halves recursively (log n levels) and merges in O(n) per level.',
    ],
  },
  {
    header: 'Q5. Explain how normalization from 1NF to 3NF reduces update anomalies in relational schema design.',
    lines: [
      'Format: Descriptive',
      'Type: Database Design',
      'Marks: 5 | Negative: 0',
      'Rubric: 1) Define 1NF atomic values; 2) Show partial dependency removal in 2NF; 3) Show transitive dependency removal in 3NF; 4) Give one clear table example.',
      'Explanation: Splitting tables along functional dependencies isolates entity attributes so inserts, updates, and deletes never leave inconsistent duplicates.',
    ],
  },
];

export function downloadDemoQuestionFormatPdf(): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 46) {
      doc.addPage();
      y = 48;
    }
  };

  // Document header & rules (uses bullet points so parser starts cleanly at Q1.)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('Talent IQ — Question Import Format Rules & Demo Paper', margin, y);
  y += 20;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const introRules = [
    '* Prefix each question with Q1., Q2., Q3. ... followed by Format:, Type:, Marks:, Negative:, Options, Answer:, Text Answer:, Rubric:, Explanation:.',
    '* Supported Formats: Single Choice | Multiple Choice | True/False | Short Answer | Descriptive.',
    '* Mark correct options with [CORRECT] at the end of the choice line and/or list letters after Answer: (e.g. Answer: A, C).',
    '* Place any diagram or image directly below its question text so it automatically attaches to that question.',
  ];
  for (const r of introRules) {
    const wrapped = doc.splitTextToSize(r, maxWidth);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 12 + 2;
  }

  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y + 4, pageWidth - margin, y + 4);
  y += 20;

  const diagramDataUrl = createDemoDiagramPngDataUrl();

  for (const sample of DEMO_QUESTION_SAMPLES) {
    const headerWrapped = doc.splitTextToSize(sample.header, maxWidth);
    ensureSpace(headerWrapped.length * 14 + (sample.includeDiagram ? 120 : 0) + 120);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(headerWrapped, margin, y);
    y += headerWrapped.length * 14 + 4;

    if (sample.includeDiagram && diagramDataUrl) {
      ensureSpace(122);
      doc.addImage(diagramDataUrl, 'PNG', margin, y, 320, 114);
      y += 124;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    for (const ln of sample.lines) {
      const wrapped = doc.splitTextToSize(ln, maxWidth);
      ensureSpace(wrapped.length * 13 + 4);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 13 + 3;
    }

    y += 14;
  }

  doc.save('Talent-IQ-Question-Import-Template.pdf');
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const b64 = dataUrl.split(',')[1] || '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function downloadDemoQuestionFormatDocx(): Promise<void> {
  const zip = new JSZip();
  const diagramDataUrl = createDemoDiagramPngDataUrl();
  const hasDiagram = Boolean(diagramDataUrl);

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${
      hasDiagram
        ? '\n  <Relationship Id="rIdImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/diagram1.png"/>'
        : ''
    }
</Relationships>`
  );

  if (hasDiagram) {
    zip.file('word/media/diagram1.png', dataUrlToUint8Array(diagramDataUrl));
  }

  const makeTextParagraph = (text: string, bold = false) => `<w:p><w:r>${
    bold ? '<w:rPr><w:b/></w:rPr>' : ''
  }<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;

  const imageParagraph = hasDiagram
    ? `<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="4320000" cy="1540000"/><wp:docPr id="1" name="Diagram 1"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="diagram1.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg1" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="4320000" cy="1540000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
    : '';

  const bodyParts: string[] = [
    makeTextParagraph('Talent IQ — Question Import Format Rules & Demo Document', true),
    makeTextParagraph('* Prefix each question with Q1., Q2., Q3. ... followed by Format:, Type:, Marks:, Negative:, Options, Answer:, Text Answer:, Rubric:, Explanation:.'),
    makeTextParagraph('* Formats supported: Single Choice | Multiple Choice | True/False | Short Answer | Descriptive.'),
    makeTextParagraph('* Place embedded PNG/JPG diagrams right below the question prompt so they attach cleanly.'),
    makeTextParagraph(''),
  ];

  for (const sample of DEMO_QUESTION_SAMPLES) {
    bodyParts.push(makeTextParagraph(sample.header, true));
    if (sample.includeDiagram && imageParagraph) {
      bodyParts.push(imageParagraph);
    }
    for (const ln of sample.lines) {
      bodyParts.push(makeTextParagraph(ln));
    }
    bodyParts.push(makeTextParagraph(''));
  }

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr/>
  </w:body>
</w:document>`
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Talent-IQ-Question-Import-Template.docx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const DEMO_SPREADSHEET_ROWS: Array<Array<string | number>> = [
  [
    'Q1',
    'Which port is used for encrypted HTTPS traffic to the App Server?',
    'Single Choice',
    'Computer Networks',
    2,
    0.5,
    'Port 21 (FTP)',
    'Port 80 (HTTP)',
    'Port 443 (HTTPS)',
    'Port 25 (SMTP)',
    'C',
    '',
    '',
    'HTTPS secures HTTP over TLS and listens on TCP Port 443 by default.',
  ],
  [
    'Q2',
    'Which of the following properties belong to ACID transactions in a relational database? (Select all that apply)',
    'Multiple Choice',
    'Database Management',
    3,
    1,
    'Atomicity',
    'Volatility',
    'Isolation',
    'Redundancy',
    'A, C',
    '',
    '',
    'ACID stands for Atomicity, Consistency, Isolation, and Durability.',
  ],
  [
    'Q3',
    'In Operating Systems, a deadlock can occur only when all four Coffman conditions hold simultaneously.',
    'True/False',
    'Operating Systems',
    1,
    0,
    'True',
    'False',
    '',
    '',
    'A',
    '',
    '',
    'Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait must all hold simultaneously.',
  ],
  [
    'Q4',
    'What is the worst-case time complexity of Merge Sort on an array of n elements?',
    'Short Answer',
    'Data Structures & Algorithms',
    2,
    0,
    '',
    '',
    '',
    '',
    '',
    'O(n log n)',
    '',
    'Merge Sort divides the array in halves recursively (log n levels) and merges in O(n) per level.',
  ],
  [
    'Q5',
    'Explain how normalization from 1NF to 3NF reduces update anomalies in relational schema design.',
    'Descriptive',
    'Database Design',
    5,
    0,
    '',
    '',
    '',
    '',
    '',
    '',
    '1) Define 1NF atomic values; 2) Show partial dependency removal in 2NF; 3) Show transitive dependency removal in 3NF; 4) Provide one clear table example.',
    'Splitting tables along functional dependencies isolates entity attributes so inserts, updates, and deletes never leave inconsistent duplicates.',
  ],
];

export function downloadDemoQuestionFormatExcel(): void {
  const wb = XLSX.utils.book_new();

  const questionSheetRows: Array<Array<string | number>> = [
    Array.from(EXCEL_CSV_TEMPLATE_HEADERS),
    ...DEMO_SPREADSHEET_ROWS,
  ];
  const wsQuestions = XLSX.utils.aoa_to_sheet(questionSheetRows);
  wsQuestions['!cols'] = [
    { wch: 13 }, // Question No
    { wch: 58 }, // Question Prompt
    { wch: 18 }, // Format
    { wch: 26 }, // Type / Topic
    { wch: 9 },  // Marks
    { wch: 15 }, // Negative Marks
    { wch: 22 }, // Option A
    { wch: 22 }, // Option B
    { wch: 22 }, // Option C
    { wch: 22 }, // Option D
    { wch: 16 }, // Correct Answer
    { wch: 22 }, // Text Answer
    { wch: 48 }, // Grading Rubric
    { wch: 52 }, // Explanation
  ];
  XLSX.utils.book_append_sheet(wb, wsQuestions, 'Questions_Template');

  const rulesSheetRows: string[][] = [
    ['Talent IQ — Excel & CSV Question Import Formatting Rules'],
    [''],
    ['Column Header', 'Required?', 'Accepted Values / Rule', 'Example Cell Value'],
    [
      'Question No',
      'Optional',
      'Sequential label such as Q1, Q2, or 1, 2 (auto-numbered if left blank).',
      'Q1',
    ],
    [
      'Question Prompt',
      'REQUIRED',
      'Full question stem or statement (one question per row).',
      'Which port is used for encrypted HTTPS traffic to the App Server?',
    ],
    [
      'Format',
      'Optional (Recommended)',
      'Single Choice | Multiple Choice | True/False | Short Answer | Descriptive (auto-detected if blank).',
      'Multiple Choice',
    ],
    [
      'Type / Topic',
      'Optional',
      'Subject, module, or skill category used in topic-wise analytics (defaults to General).',
      'Database Management',
    ],
    [
      'Marks',
      'Optional',
      'Positive numeric marks awarded for a correct response (defaults to 2, or 5 for Descriptive).',
      '3',
    ],
    [
      'Negative Marks',
      'Optional',
      'Numeric penalty deducted for an incorrect objective choice (defaults to 0).',
      '0.5',
    ],
    [
      'Option A .. Option D',
      'Required for Objective',
      'Fill choice text for Single Choice, Multiple Choice, or True/False. Leave empty for Short Answer / Descriptive.',
      'Port 443 (HTTPS)',
    ],
    [
      'Correct Answer',
      'Required for Objective',
      'Use option letter(s): "C" for Single Choice, "A, C" for Multiple Choice, or "A" / "True" for True/False.',
      'A, C',
    ],
    [
      'Text Answer',
      'Required for Short Answer',
      'Expected exact or short model response for auto/assisted Short Answer grading.',
      'O(n log n)',
    ],
    [
      'Grading Rubric',
      'Required for Descriptive',
      'Evaluation checklist and key points for Descriptive / Essay questions.',
      '1) Define 1NF; 2) Explain 2NF partial dependency removal; 3) Explain 3NF.',
    ],
    [
      'Explanation',
      'Optional',
      'Detailed answer rationale shown during post-exam solution review.',
      'HTTPS secures HTTP over TLS and listens on TCP Port 443 by default.',
    ],
  ];
  const wsRules = XLSX.utils.aoa_to_sheet(rulesSheetRows);
  wsRules['!cols'] = [{ wch: 24 }, { wch: 22 }, { wch: 68 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, wsRules, 'Formatting_Rules');

  XLSX.writeFile(wb, 'Talent-IQ-Question-Import-Template.xlsx');
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function downloadDemoQuestionFormatCsv(): void {
  const rows: Array<Array<string | number>> = [
    Array.from(EXCEL_CSV_TEMPLATE_HEADERS),
    ...DEMO_SPREADSHEET_ROWS,
  ];
  const csvContent =
    '\uFEFF' + rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Talent-IQ-Question-Import-Template.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
