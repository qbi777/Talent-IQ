import type { Exam, Question } from '../types';
import {
  buildSubSheetName,
  formatCompactHHMM,
  getDepartmentSheetConfig,
  sanitizeSheetSegment,
} from './googleSheetsService';
import {
  OFFLINE_TEMPLATE_AFTER_POOL,
  OFFLINE_TEMPLATE_BODY_BEFORE_POOL,
  OFFLINE_TEMPLATE_DEFAULT_POOL_B64,
  OFFLINE_TEMPLATE_HEAD_META,
} from './offlineExamTemplate';

interface OfflineOptionPayload {
  id: string;
  text: string;
}

interface OfflineQuestionPayload {
  id: string;
  typeOf: string;
  question: string;
  imageDataUri?: string;
  imageName?: string;
  marks: number;
  options: OfflineOptionPayload[];
  correctOption: string;
}

interface OfflineAllowedStudentPayload {
  studentId: string;
  email: string;
  name: string;
}

export interface OfflineExamBundlePayload {
  credentials: {
    scriptUrl: string;
    deploymentId: string;
    spreadsheetId: string;
    spreadsheetName?: string;
  };
  examMeta: {
    testCode?: string;
    examName: string;
    examDate: string;
    slotNo: string;
    facultyId: string;
    durationMinutes: number;
    randomizeQuestions: boolean;
    randomizeOptions: boolean;
    showTopicToStudent?: boolean;
    windowStart: string;
    windowEnd: string;
    windowDate: string;
    googleDocId?: string;
    configFileId?: string;
  };
  allowedStudents: OfflineAllowedStudentPayload[];
  questions: OfflineQuestionPayload[];
}

const POOL_XOR_KEY = [107, 47, 145, 84, 195, 25, 126];
const MASTER_KEY_PREFIX = 'TIQ_VAULT_2026_KEY_V2|';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return window.btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = window.atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const digest = await window.crypto.subtle.digest('SHA-256', copy.buffer);
  return new Uint8Array(digest);
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function wrapBase64(b64: string, width = 96): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += width) {
    lines.push(b64.slice(i, i + width));
  }
  return lines.join('\n');
}

function jsStringLiteral(value: string): string {
  return JSON.stringify(String(value || ''));
}

function buildUpdatedPoolBase64(params: {
  windowStart: string;
  windowEnd: string;
  windowDate: string;
  department: string;
  subSheetName: string;
}): string {
  const encBytes = base64ToBytes(OFFLINE_TEMPLATE_DEFAULT_POOL_B64);
  const decBytes = new Uint8Array(encBytes.length);
  for (let j = 0; j < encBytes.length; j++) {
    decBytes[j] =
      encBytes[j] ^ POOL_XOR_KEY[j % POOL_XOR_KEY.length] ^ ((j * 13) & 255);
  }
  const pool = JSON.parse(new TextDecoder().decode(decBytes)) as string[];

  // Pool indices [3, 5, 7, 9, 11] hold default fallback values for a, b, c, d, e
  pool[3] = params.windowStart;
  pool[5] = params.windowEnd;
  pool[7] = params.windowDate;
  pool[9] = params.department;
  pool[11] = params.subSheetName;

  const plainBytes = new TextEncoder().encode(JSON.stringify(pool));
  const reEncBytes = new Uint8Array(plainBytes.length);
  for (let j = 0; j < plainBytes.length; j++) {
    reEncBytes[j] =
      plainBytes[j] ^ POOL_XOR_KEY[j % POOL_XOR_KEY.length] ^ ((j * 13) & 255);
  }
  return bytesToBase64(reEncBytes);
}

/**
 * Encrypts the JSON payload using the exact TIQ_VAULT_2026_KEY_V2 SHA-256 CTR + MAC + whitening format.
 */
export async function encryptExamMasterString(payload: OfflineExamBundlePayload): Promise<string> {
  const encoder = new TextEncoder();
  const plainBytes = encoder.encode(JSON.stringify(payload));
  const salt = window.crypto.getRandomValues(new Uint8Array(12));
  const saltHex = bytesToHex(salt);

  const key = await sha256(encoder.encode(MASTER_KEY_PREFIX + saltHex));

  const cipherBytes = new Uint8Array(plainBytes.length);
  const ctrBuf = new Uint8Array(4);
  const ctrView = new DataView(ctrBuf.buffer);

  for (let block = 0; block * 32 < cipherBytes.length; block++) {
    ctrView.setUint32(0, block, false);
    const stream = await sha256(concatBytes(key, ctrBuf));
    for (let j = 0; j < 32 && block * 32 + j < cipherBytes.length; j++) {
      cipherBytes[block * 32 + j] = plainBytes[block * 32 + j] ^ stream[j];
    }
  }

  const macFull = await sha256(concatBytes(key, salt, cipherBytes));
  const mac = macFull.slice(0, 16);

  const packed = concatBytes(salt, mac, cipherBytes);
  for (let p = 0; p < packed.length; p++) {
    packed[p] = packed[p] ^ ((p * 37 + 91) & 0xff);
  }

  return wrapBase64(bytesToBase64(packed), 96);
}

async function normalizeDataUriForOffline(rawDataUri: string): Promise<string> {
  if (/^data:image\/(png|jpeg|jpg|gif);base64,/i.test(rawDataUri)) {
    return rawDataUri;
  }
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return rawDataUri;
  }
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = rawDataUri;
    });
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round((img.width || 1) * scale));
    const targetH = Math.max(1, Math.round((img.height || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUri;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const jpegUri = canvas.toDataURL('image/jpeg', 0.88);
    return /^data:image\/jpeg;base64,/i.test(jpegUri) ? jpegUri : rawDataUri;
  } catch {
    return rawDataUri;
  }
}

async function toBase64DataUri(src?: string): Promise<string | undefined> {
  const clean = String(src || '').trim();
  if (!clean) return undefined;
  if (/^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(clean)) {
    return normalizeDataUriForOffline(clean);
  }
  try {
    const res = await fetch(clean);
    if (!res.ok) return undefined;
    const blob = await res.blob();
    const rawDataUrl = await new Promise<string | undefined>((resolve) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve(typeof reader.result === 'string' ? reader.result : undefined);
      reader.onerror = () => resolve(undefined);
      reader.readAsDataURL(blob);
    });
    return rawDataUrl ? normalizeDataUriForOffline(rawDataUrl) : undefined;
  } catch {
    return undefined;
  }
}

function mapQuestionToOfflinePayload(
  q: Question,
  index: number,
  defaultTopic: string,
  resolvedDataUri?: string
): OfflineQuestionPayload {
  const qNum = String(index + 1).padStart(2, '0');
  const qid = `Q${qNum}`;
  const topic = (q.topic || defaultTopic || 'General').trim() || 'General';

  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const options: OfflineOptionPayload[] =
    q.options && q.options.length > 0
      ? q.options.map((opt, idx) => ({
          id: letters[idx] || String(idx + 1),
          text: opt.text || `Option ${letters[idx] || idx + 1}`,
        }))
      : [
          { id: 'A', text: 'True' },
          { id: 'B', text: 'False' },
        ];

  let correctOption = 'A';
  if (q.options && q.options.length > 0 && q.correctOptionIds.length > 0) {
    const correctIdx = q.options.findIndex((o) => q.correctOptionIds.includes(o.id));
    if (correctIdx >= 0 && letters[correctIdx]) {
      correctOption = letters[correctIdx];
    }
  }

  const imageDataUri =
    resolvedDataUri ||
    (q.imageUrl && /^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(q.imageUrl)
      ? q.imageUrl
      : undefined);

  return {
    id: qid,
    typeOf: topic,
    question: q.prompt || `Question ${qNum}`,
    ...(imageDataUri ? { imageDataUri, imageName: q.imageName || `${qid}-image` } : {}),
    marks: Math.max(0, Number(q.marks) || 1),
    options,
    correctOption,
  };
}

export function buildOfflineExamBundlePayload(exam: Exam): {
  windowStart: string;
  windowEnd: string;
  windowDate: string;
  department: string;
  subSheetName: string;
  payload: OfflineExamBundlePayload;
} {
  const today = new Date().toISOString().slice(0, 10);
  const windowDate = (exam.examDate || today).trim() || today;
  const windowStart = (exam.windowStart || '00:00').trim() || '00:00';
  const windowEnd = (exam.windowEnd || '23:59').trim() || '23:59';
  const facultyId = (exam.facultyId || 'FAC01').trim() || 'FAC01';
  const deptConfig = getDepartmentSheetConfig(exam.department);
  const department = deptConfig.department;
  const examName = sanitizeSheetSegment(exam.title) || 'TalentIQ_Exam';
  const slotNo = `${formatCompactHHMM(windowStart)}-${formatCompactHHMM(windowEnd)}`;
  const subSheetName =
    (exam.subSheetName || '').trim() ||
    buildSubSheetName({
      examTitle: exam.title,
      examDate: windowDate,
      windowStart,
      windowEnd,
      facultyId,
    });

  const allowedStudents: OfflineAllowedStudentPayload[] = (exam.allowedStudents || []).map(
    (s) => ({
      studentId: s.registerNumber.trim(),
      email: s.email.trim().toLowerCase(),
      name: s.name.trim(),
    })
  );

  const questions: OfflineQuestionPayload[] = exam.questions.map((q, idx) =>
    mapQuestionToOfflinePayload(q, idx, exam.subject)
  );

  const payload: OfflineExamBundlePayload = {
    credentials: {
      scriptUrl: (exam.scriptUrl || deptConfig.scriptUrl).trim(),
      deploymentId: (exam.deploymentId || deptConfig.deploymentId).trim(),
      spreadsheetId: (exam.spreadsheetId || deptConfig.spreadsheetId).trim(),
      spreadsheetName: department,
    },
    examMeta: {
      ...(exam.testCode ? { testCode: exam.testCode } : {}),
      examName,
      examDate: windowDate,
      slotNo,
      facultyId,
      durationMinutes: Math.max(1, Number(exam.durationMinutes) || 30),
      randomizeQuestions: exam.shuffleQuestions !== false,
      randomizeOptions: exam.randomizeOptions !== false,
      showTopicToStudent: exam.showTopicToStudent ?? true,
      windowStart,
      windowEnd,
      windowDate,
      ...(exam.googleDocId ? { googleDocId: exam.googleDocId } : {}),
      ...(exam.configFileId ? { configFileId: exam.configFileId } : {}),
    },
    allowedStudents,
    questions,
  };

  return {
    windowStart,
    windowEnd,
    windowDate,
    department,
    subSheetName,
    payload,
  };
}

export async function buildEncryptedOfflineExamHtml(exam: Exam): Promise<{
  html: string;
  filename: string;
  subSheetName: string;
}> {
  if (!exam.questions || exam.questions.length === 0) {
    throw new Error('Add at least one question before generating the encrypted offline exam HTML.');
  }

  const resolvedImages = await Promise.all(
    exam.questions.map((q) => toBase64DataUri(q.imageUrl))
  );
  const built = buildOfflineExamBundlePayload(exam);
  built.payload.questions = exam.questions.map((q, idx) =>
    mapQuestionToOfflinePayload(q, idx, exam.subject, resolvedImages[idx])
  );
  const encryptedMaster = await encryptExamMasterString(built.payload);
  const updatedPoolB64 = buildUpdatedPoolBase64({
    windowStart: built.windowStart,
    windowEnd: built.windowEnd,
    windowDate: built.windowDate,
    department: built.department,
    subSheetName: built.subSheetName,
  });

  const topHeader = `<!doctype html>
<html lang="en">
<head>
  <!-- ==========================================================================
       CONFIGURATION PARAMETERS (a, b, c, d, e)
       Example (morning 09:30 to 11:00 on 2026-11-24):
         var a = "09:30";
         var b = "11:00";
         var c = "2026-11-24";
       ========================================================================== -->
  <script>
    var a = ${jsStringLiteral(built.windowStart)}; // Start Time (24h HH:MM, e.g. "09:30")
    var b = ${jsStringLiteral(built.windowEnd)}; // End Time   (24h HH:MM, e.g. "11:00")
    var c = ${jsStringLiteral(built.windowDate)}; // Date       (YYYY-MM-DD, e.g. "2026-11-24")
    var d = ${jsStringLiteral(built.department)};
    var e = ${jsStringLiteral(built.subSheetName)};
  </script>

`;

  const masterBlock = `  <script id="EXAM_MASTER_STRING" type="text/plain">
${encryptedMaster}
  </script>

`;

  const html =
    topHeader +
    OFFLINE_TEMPLATE_HEAD_META +
    masterBlock +
    OFFLINE_TEMPLATE_BODY_BEFORE_POOL +
    updatedPoolB64 +
    OFFLINE_TEMPLATE_AFTER_POOL;

  return {
    html,
    filename: `${built.subSheetName}-index.html`,
    subSheetName: built.subSheetName,
  };
}

export async function downloadEncryptedOfflineExamHtml(exam: Exam): Promise<{
  filename: string;
  subSheetName: string;
}> {
  const { html, filename, subSheetName } = await buildEncryptedOfflineExamHtml(exam);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return { filename, subSheetName };
}
