import type { Exam, LogbookEntry, Submission } from '../types';

export interface DepartmentSheetConfig {
  department: string;
  spreadsheetId: string;
  deploymentId: string;
  scriptUrl: string;
}

export interface SubSheetSyncResult {
  status: 'created' | 'auto_on_submit' | 'pending' | 'error';
  subSheetName: string;
  message: string;
}

export interface DriveAndLogbookSyncResult {
  ok: boolean;
  message: string;
  tabName: string;
  driveFolderId?: string;
  driveFolderUrl?: string;
  googleDocName?: string;
  googleDocId?: string;
  googleDocUrl?: string;
  configFileId?: string;
  docError?: string;
  logbookSyncedAt: string;
}

export interface FacultyDirectoryEntry {
  facultyId: string;
  facultyName: string;
  department: string;
  email: string;
}

export interface SheetResultRow {
  rowNumber: number;
  studentName: string;
  studentMail: string;
  studentId: string;
  totalMark: number;
  timeTaken: number;
  startTime: string;
  endTime: string;
  deviceName: string;
  browserName: string;
  proctoringStatus?: string;
  rank: string;
  answers: Record<string, string>;
  questionTypes?: Record<string, string>;
  questionTimes: Record<string, number>;
}

export interface DriveExamConfigResponse {
  ok: boolean;
  config: Record<string, unknown> | null;
  configFileId?: string;
  googleDocId?: string;
  googleDocName?: string;
  googleDocText?: string;
  error?: string;
}

const DEPT_SHEET_STORAGE_KEY = 'talent_iq_dept_sheets_v1';
const FACULTY_SHEET_ID = '1sW69YfiTmE1v8ow88XO-jkR2mps0Danz2TNtkGTq7XI';
const FACULTY_SHEET_CSV_URL = `https://docs.google.com/spreadsheets/d/${FACULTY_SHEET_ID}/gviz/tq?tqx=out:csv`;

export const EXAM_LOGBOOK_SPREADSHEET_ID = '11myebPkSwxz-uYo-hRx60FcuhuhnVx1OVLGKIQkozGg';
export const EXAM_LOGBOOK_URL = `https://docs.google.com/spreadsheets/d/${EXAM_LOGBOOK_SPREADSHEET_ID}/edit`;

export const MCQ_STORE_FOLDER_ID = '1BRCYQYxs8sKu8SN0QbeiaYy6nGS4YlY_';
export const MCQ_STORE_FOLDER_URL = `https://drive.google.com/drive/folders/${MCQ_STORE_FOLDER_ID}`;

const LEGACY_DEPLOYMENT_IDS = new Set([
  'AKfycbwu_YMqE5BChtzaxLM16hKrdgzhKKAjoTAUE4UTCdICTto0ejhhezNvZW-TBX6qkHdOFQ',
]);

export const DEFAULT_DEPARTMENT_SHEET: DepartmentSheetConfig = {
  department: 'DemoDepartmentName01',
  spreadsheetId: '1g3cCkhEKuBypVkAkKVTxVw6GqJ21VHQwq9uGUVVLMUg',
  deploymentId:
    'AKfycbydPwBzYFpcoayZ369hpjnl05-LwCoQQSSedrU5colQiUfx6pYTJIeffafhEED9zFbtKQ',
  scriptUrl:
    'https://script.google.com/macros/s/AKfycbydPwBzYFpcoayZ369hpjnl05-LwCoQQSSedrU5colQiUfx6pYTJIeffafhEED9zFbtKQ/exec',
};

export function isLegacyScriptUrl(value?: string): boolean {
  const s = String(value || '');
  for (const legacyId of LEGACY_DEPLOYMENT_IDS) {
    if (s.includes(legacyId)) return true;
  }
  return false;
}

export function resolveActiveScriptUrl(scriptUrl?: string): string {
  const clean = String(scriptUrl || '').trim();
  if (!clean || !clean.startsWith('https://') || isLegacyScriptUrl(clean)) {
    return DEFAULT_DEPARTMENT_SHEET.scriptUrl;
  }
  return clean;
}

export function resolveActiveDeploymentId(deploymentId?: string): string {
  const clean = String(deploymentId || '').trim();
  if (!clean || LEGACY_DEPLOYMENT_IDS.has(clean)) {
    return DEFAULT_DEPARTMENT_SHEET.deploymentId;
  }
  return clean;
}

export function generateTestCode(existingCount = 0): string {
  const year = new Date().getFullYear();
  const seq = String(Math.max(1, existingCount + 1)).padStart(3, '0');
  const randBytes = window.crypto.getRandomValues(new Uint8Array(1));
  const suffix = String((randBytes[0] % 89) + 10);
  return `TIQ-${year}-${seq}${suffix}`.slice(0, 14);
}

function readDepartmentRegistry(): Record<string, DepartmentSheetConfig> {
  try {
    const raw = localStorage.getItem(DEPT_SHEET_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, DepartmentSheetConfig>;
    if (!parsed || typeof parsed !== 'object') return {};

    let mutated = false;
    for (const key of Object.keys(parsed)) {
      const item = parsed[key];
      if (!item) continue;
      if (isLegacyScriptUrl(item.scriptUrl) || LEGACY_DEPLOYMENT_IDS.has(item.deploymentId)) {
        parsed[key] = {
          ...item,
          scriptUrl: DEFAULT_DEPARTMENT_SHEET.scriptUrl,
          deploymentId: DEFAULT_DEPARTMENT_SHEET.deploymentId,
        };
        mutated = true;
      }
    }
    if (mutated) {
      localStorage.setItem(DEPT_SHEET_STORAGE_KEY, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    return {};
  }
}

export function getDepartmentSheetConfig(department?: string): DepartmentSheetConfig {
  const cleanDept =
    (department || DEFAULT_DEPARTMENT_SHEET.department).trim() ||
    DEFAULT_DEPARTMENT_SHEET.department;
  const registry = readDepartmentRegistry();
  const custom = registry[cleanDept.toLowerCase()];
  if (custom && custom.scriptUrl && custom.spreadsheetId) {
    return {
      department: cleanDept,
      spreadsheetId: custom.spreadsheetId,
      deploymentId: resolveActiveDeploymentId(custom.deploymentId),
      scriptUrl: resolveActiveScriptUrl(custom.scriptUrl),
    };
  }
  return {
    ...DEFAULT_DEPARTMENT_SHEET,
    department: cleanDept,
  };
}

export function saveDepartmentSheetConfig(config: DepartmentSheetConfig): void {
  const cleanDept = config.department.trim();
  if (!cleanDept) return;
  const registry = readDepartmentRegistry();
  registry[cleanDept.toLowerCase()] = {
    department: cleanDept,
    spreadsheetId: config.spreadsheetId.trim() || DEFAULT_DEPARTMENT_SHEET.spreadsheetId,
    deploymentId: resolveActiveDeploymentId(config.deploymentId),
    scriptUrl: resolveActiveScriptUrl(config.scriptUrl),
  };
  localStorage.setItem(DEPT_SHEET_STORAGE_KEY, JSON.stringify(registry));
}

export function sanitizeSheetSegment(value: string): string {
  return String(value || '')
    .trim()
    .replace(/[\/:?*\[\]]/g, '')
    .replace(/\s+/g, '')
    .replace(/^'+|'+$/g, '');
}

export function formatCompactHHMM(hhmm: string): string {
  const match = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) {
    return (
      sanitizeSheetSegment(hhmm).replace(/[^0-9]/g, '').padStart(4, '0').slice(0, 4) || '0000'
    );
  }
  return `${match[1].padStart(2, '0')}${match[2]}`;
}

export function buildSubSheetName(params: {
  examTitle: string;
  examDate: string;
  windowStart: string;
  windowEnd: string;
  facultyId: string;
}): string {
  const cleanExam = sanitizeSheetSegment(params.examTitle) || 'Examination';
  const cleanDate = sanitizeSheetSegment(params.examDate) || new Date().toISOString().slice(0, 10);
  const slot = `${formatCompactHHMM(params.windowStart)}-${formatCompactHHMM(params.windowEnd)}`;
  const cleanFaculty = sanitizeSheetSegment(params.facultyId) || 'FAC01';
  return `${cleanExam}_${cleanDate}_${slot}_${cleanFaculty}`.slice(0, 99);
}

function parseJsonpOrJson(rawText: string): Record<string, unknown> {
  const trimmed = String(rawText || '').trim();
  const jsonpMatch = trimmed.match(/^[A-Za-z_][A-Za-z0-9_]*\(([\s\S]*)\);?$/);
  const body = jsonpMatch ? jsonpMatch[1] : trimmed;
  return JSON.parse(body) as Record<string, unknown>;
}

function callJsonp(
  url: string,
  cbName: string,
  timeoutMs = 12000
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let done = false;
    const scriptEl = document.createElement('script');
    const win = window as unknown as Record<string, unknown>;

    const cleanup = () => {
      window.clearTimeout(timer);
      try {
        delete win[cbName];
      } catch {
        win[cbName] = undefined;
      }
      if (scriptEl.parentNode) scriptEl.parentNode.removeChild(scriptEl);
    };

    const timer = window.setTimeout(() => {
      if (done) return;
      done = true;
      cleanup();
      reject(new Error('Google DataBase request timed out.'));
    }, timeoutMs);

    win[cbName] = (data: unknown) => {
      if (done) return;
      done = true;
      cleanup();
      resolve((data && typeof data === 'object' ? data : {}) as Record<string, unknown>);
    };

    scriptEl.src = url;
    scriptEl.async = true;
    scriptEl.onerror = () => {
      if (done) return;
      done = true;
      cleanup();
      reject(new Error('Unable to reach the Google Apps Script endpoint.'));
    };

    (document.body || document.head).appendChild(scriptEl);
  });
}

async function fetchAppsScriptGet(fullUrl: string, cbName: string): Promise<Record<string, unknown>> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    const res = await fetch(fullUrl, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    return parseJsonpOrJson(text);
  } catch {
    return callJsonp(fullUrl, cbName, 12000);
  }
}

export async function ensureDepartmentSubSheet(params: {
  department: string;
  spreadsheetId: string;
  scriptUrl: string;
  examTitle: string;
  examDate: string;
  windowStart: string;
  windowEnd: string;
  facultyId: string;
  subSheetName: string;
  questionIds?: string[];
}): Promise<SubSheetSyncResult> {
  const cleanScriptUrl = resolveActiveScriptUrl(params.scriptUrl);
  if (!cleanScriptUrl.startsWith('https://')) {
    return {
      status: 'pending',
      subSheetName: params.subSheetName,
      message: `Sub-DataBase "${params.subSheetName}" is configured locally.`,
    };
  }

  if (!navigator.onLine) {
    return {
      status: 'pending',
      subSheetName: params.subSheetName,
      message: `Offline — "${params.subSheetName}" is embedded locally and will sync when connected.`,
    };
  }

  const slotNo = `${formatCompactHHMM(params.windowStart)}-${formatCompactHHMM(params.windowEnd)}`;
  const buildUrl = (callbackName: string) => {
    const query = new URLSearchParams({
      action: 'createSheet',
      spreadsheetName: params.department,
      spreadsheetId: params.spreadsheetId || DEFAULT_DEPARTMENT_SHEET.spreadsheetId,
      targetSheet: params.subSheetName,
      subSheetName: params.subSheetName,
      examName: sanitizeSheetSegment(params.examTitle) || 'Examination',
      examDate: params.examDate,
      slotNo,
      facultyId: params.facultyId,
      questionOrder: (params.questionIds || []).join(','),
      callback: callbackName,
      _t: String(Date.now()),
    });
    const sep = cleanScriptUrl.includes('?') ? '&' : '?';
    return `${cleanScriptUrl}${sep}${query.toString()}`;
  };

  try {
    const cbName = `tiqSheetCb_${Date.now().toString(36)}`;
    const data = await fetchAppsScriptGet(buildUrl(cbName), cbName);

    if (data.ok === false) {
      return {
        status: 'error',
        subSheetName: params.subSheetName,
        message: String(data.error || 'Apps Script returned an error while accessing the DataBase.'),
      };
    }

    if (data.created || data.sheetCreated || data.tabCreated || data.tabName) {
      const createdTab = String(data.tabName || params.subSheetName);
      return {
        status: 'created',
        subSheetName: createdTab,
        message: `Sub-DataBase "${createdTab}" is ready inside "${params.department}" Google DataBase.`,
      };
    }

    return {
      status: 'auto_on_submit',
      subSheetName: params.subSheetName,
      message: `Connected to "${params.department}" Google DataBase. Tab "${params.subSheetName}" is bound.`,
    };
  } catch (err) {
    return {
      status: 'pending',
      subSheetName: params.subSheetName,
      message:
        err instanceof Error
          ? `${err.message} Tab "${params.subSheetName}" remains bound locally.`
          : `Unable to reach DataBase right now. Tab "${params.subSheetName}" remains bound locally.`,
    };
  }
}

async function prepareDocCompatibleImageDataUri(rawSrc: string): Promise<string> {
  const src = String(rawSrc || '').trim();
  if (!src) return '';

  const nativeMatch = src.match(/^data:image\/(png|jpe?g|gif);base64,/i);
  if (nativeMatch && src.length <= 450000) {
    return src.replace(/^data:image\/jpg;base64,/i, 'data:image/jpeg;base64,');
  }

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return nativeMatch ? src.replace(/^data:image\/jpg;base64,/i, 'data:image/jpeg;base64,') : '';
  }

  if (!/^data:image\//i.test(src) && !/^https?:\/\//i.test(src)) {
    return '';
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      if (/^https?:\/\//i.test(src)) {
        el.crossOrigin = 'anonymous';
      }
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = src;
    });

    const attempts: Array<[number, number]> = [
      [960, 0.82],
      [720, 0.72],
      [520, 0.6],
    ];

    for (const [maxDim, quality] of attempts) {
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const targetW = Math.max(1, Math.round((img.width || 1) * scale));
      const targetH = Math.max(1, Math.round((img.height || 1) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) break;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= 420000 || maxDim === 520) {
        return dataUrl;
      }
    }
  } catch {
    return nativeMatch ? src.replace(/^data:image\/jpg;base64,/i, 'data:image/jpeg;base64,') : '';
  }

  return nativeMatch ? src.replace(/^data:image\/jpg;base64,/i, 'data:image/jpeg;base64,') : '';
}

export async function syncExamToDriveAndLogbook(
  exam: Exam
): Promise<DriveAndLogbookSyncResult> {
  const deptConfig = getDepartmentSheetConfig(exam.department);
  const scriptUrl = resolveActiveScriptUrl(exam.scriptUrl || deptConfig.scriptUrl);
  const spreadsheetId = (exam.spreadsheetId || deptConfig.spreadsheetId).trim();
  const subSheetName =
    (exam.subSheetName || '').trim() ||
    buildSubSheetName({
      examTitle: exam.title,
      examDate: exam.examDate || new Date().toISOString().slice(0, 10),
      windowStart: exam.windowStart || '09:00',
      windowEnd: exam.windowEnd || '11:00',
      facultyId: exam.facultyId || 'FAC01',
    });
  const testCode = (exam.testCode || generateTestCode()).trim();
  const qOrder = exam.questions.map((_, i) => `Q${String(i + 1).padStart(2, '0')}`);

  if (!scriptUrl.startsWith('https://') || !navigator.onLine) {
    return {
      ok: false,
      message: 'Offline — saved locally and queued for Exam_Logbook sync.',
      tabName: subSheetName,
      logbookSyncedAt: new Date().toISOString(),
    };
  }

  const normalizedImages = await Promise.all(
    exam.questions.map((q) =>
      q.imageUrl ? prepareDocCompatibleImageDataUri(q.imageUrl) : Promise.resolve('')
    )
  );

  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const buildPayload = (includeImages: boolean) => ({
    action: 'createExamRecord',
    testCode,
    examName: exam.title,
    title: exam.title,
    subject: exam.subject,
    description: exam.description,
    instructions: exam.instructions,
    facultyId: exam.facultyId || 'FAC01',
    facultyName: exam.createdByName || 'Faculty',
    createdDate: (exam.createdAt || new Date().toISOString()).slice(0, 10),
    examDate: exam.examDate || new Date().toISOString().slice(0, 10),
    windowStart: exam.windowStart || '09:00',
    windowEnd: exam.windowEnd || '11:00',
    durationMinutes: exam.durationMinutes,
    passingPercentage: exam.passingPercentage,
    totalMarks: exam.totalMarks,
    shuffleQuestions: exam.shuffleQuestions,
    randomizeOptions: exam.randomizeOptions ?? true,
    showResultToStudent: exam.showResultToStudent,
    showTopicToStudent: exam.showTopicToStudent ?? true,
    department: exam.department || deptConfig.department,
    eligibleStudents: exam.allowedStudents?.length || 0,
    distributionType: 'HTML',
    spreadsheetId,
    subSheetName,
    resultTabName: subSheetName,
    driveFolderId: exam.driveFolderId || '',
    googleDocId: exam.googleDocId || '',
    configFileId: exam.configFileId || '',
    questionOrder: qOrder,
    allowedStudents: (exam.allowedStudents || []).map((s) => ({
      studentId: s.registerNumber,
      registerNumber: s.registerNumber,
      email: s.email,
      name: s.name,
      phone: s.phoneNumber,
    })),
    questions: exam.questions.map((q, idx) => {
      const imgData = normalizedImages[idx] || '';
      return {
        id: `Q${String(idx + 1).padStart(2, '0')}`,
        rawId: q.id,
        type: q.type,
        typeOf: (q.topic || exam.subject || 'General').trim(),
        topic: (q.topic || exam.subject || 'General').trim(),
        prompt: q.prompt,
        question: q.prompt,
        marks: q.marks,
        negativeMarks: q.negativeMarks,
        correctOptionIds: q.correctOptionIds,
        correctTextAnswer: q.correctTextAnswer,
        gradingRubric: q.gradingRubric,
        explanation: q.explanation,
        ...(includeImages && imgData && /^data:image\//i.test(imgData)
          ? { imageDataUri: imgData, imageName: q.imageName }
          : {}),
        options: q.options.map((o, oi) => ({
          id: letters[oi] || String(oi + 1),
          rawId: o.id,
          text: o.text,
        })),
        correctOption:
          letters[Math.max(0, q.options.findIndex((o) => q.correctOptionIds.includes(o.id)))] || 'A',
      };
    }),
  });

  const postPayload = async (payloadObj: Record<string, unknown>) => {
    const formBody = new URLSearchParams({ payload: JSON.stringify(payloadObj) });
    const res = await fetch(scriptUrl, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: formBody.toString(),
    });
    const text = await res.text();
    return parseJsonpOrJson(text);
  };

  try {
    let payloadObj = buildPayload(true);
    if (JSON.stringify(payloadObj).length > 3800000) {
      payloadObj = buildPayload(false);
    }

    let data: Record<string, unknown>;
    try {
      data = await postPayload(payloadObj);
    } catch {
      // Retry without heavy image Data URIs if request failed
      data = await postPayload(buildPayload(false));
    }

    if (data.ok && data.logbookUpdated) {
      const docErr = String(data.docError || '').trim();
      return {
        ok: true,
        message: docErr
          ? `Synced Exam_Logbook row, but Drive Doc had a permission notice: ${docErr}`
          : `Synced to Exam_Logbook & MCQstore Drive Doc (${String(data.googleDocName || testCode)}).`,
        tabName: String(data.tabName || subSheetName),
        driveFolderId: String(data.driveFolderId || ''),
        driveFolderUrl: String(data.driveFolderUrl || ''),
        googleDocName: String(data.googleDocName || ''),
        googleDocId: String(data.googleDocId || ''),
        googleDocUrl: String(data.googleDocUrl || ''),
        configFileId: String(data.configFileId || ''),
        docError: docErr || undefined,
        logbookSyncedAt: new Date().toISOString(),
      };
    }

    return {
      ok: false,
      message: String(
        data.error ||
          'Apps Script responded without Drive/Logbook confirmation. Verify Drive & Logbook permissions.'
      ),
      tabName: subSheetName,
      logbookSyncedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `${err.message} — Local exam & sub-DataBase metadata retained.`
          : 'Unable to sync Drive Doc & Logbook right now.',
      tabName: subSheetName,
      logbookSyncedAt: new Date().toISOString(),
    };
  }
}

export async function fetchExamLogbookState(scriptUrl?: string): Promise<{
  ok: boolean;
  entries: LogbookEntry[];
  error?: string;
}> {
  const url = resolveActiveScriptUrl(scriptUrl);
  if (!url.startsWith('https://') || !navigator.onLine) {
    return { ok: false, entries: [], error: 'Offline' };
  }
  const cbName = `tiqLogbookCb_${Date.now().toString(36)}`;
  const sep = url.includes('?') ? '&' : '?';
  const fullUrl = `${url}${sep}action=getLogbook&callback=${cbName}&_t=${Date.now()}`;
  try {
    const data = await fetchAppsScriptGet(fullUrl, cbName);
    if (data && data.ok === false) {
      return { ok: false, entries: [], error: String(data.error || 'Unable to read Exam_Logbook.') };
    }
    if (Array.isArray(data.entries)) {
      const entries = (data.entries as LogbookEntry[]).filter((e) =>
        Boolean(e && (e.testCode || e.examName || e.resultTabName))
      );
      return { ok: true, entries };
    }
    return { ok: false, entries: [], error: 'Unexpected Exam_Logbook response.' };
  } catch (err) {
    return {
      ok: false,
      entries: [],
      error: err instanceof Error ? err.message : 'Unable to reach Exam_Logbook.',
    };
  }
}

export async function fetchExamLogbookEntries(scriptUrl?: string): Promise<LogbookEntry[]> {
  const res = await fetchExamLogbookState(scriptUrl);
  return res.entries;
}

export async function deleteExamFromLogbookAndSheet(exam: {
  testCode?: string;
  title?: string;
  subSheetName?: string;
  department?: string;
  spreadsheetId?: string;
  scriptUrl?: string;
}): Promise<{ ok: boolean }> {
  const deptConfig = getDepartmentSheetConfig(exam.department);
  const url = resolveActiveScriptUrl(exam.scriptUrl || deptConfig.scriptUrl);
  if (!url.startsWith('https://') || !navigator.onLine) {
    return { ok: false };
  }
  try {
    const payload = {
      action: 'deleteExamRecord',
      testCode: exam.testCode || '',
      subSheetName: exam.subSheetName || '',
      resultTabName: exam.subSheetName || '',
      department: exam.department || deptConfig.department,
      spreadsheetId: (exam.spreadsheetId || deptConfig.spreadsheetId).trim(),
    };
    const body = new URLSearchParams({ payload: JSON.stringify(payload) });
    const res = await fetch(url, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: body.toString(),
    });
    const text = await res.text();
    const data = parseJsonpOrJson(text);
    return { ok: Boolean(data.ok) };
  } catch {
    return { ok: false };
  }
}

function parseCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') {
        q = false;
      } else {
        cur += c;
      }
    } else if (c === '"') {
      q = true;
    } else if (c === ',') {
      cols.push(cur);
      cur = '';
    } else {
      cur += c;
    }
  }
  cols.push(cur);
  return cols;
}

export async function fetchSheetSubmissionsForExam(exam: Exam): Promise<{
  ok: boolean;
  found: boolean;
  rows: SheetResultRow[];
  message?: string;
}> {
  if (!navigator.onLine) {
    return { ok: false, found: false, rows: [], message: 'Offline' };
  }
  const deptConfig = getDepartmentSheetConfig(exam.department);
  const scriptUrl = resolveActiveScriptUrl(exam.scriptUrl || deptConfig.scriptUrl);
  const spreadsheetId = (exam.spreadsheetId || deptConfig.spreadsheetId).trim();
  const subSheetName =
    (exam.subSheetName || '').trim() ||
    buildSubSheetName({
      examTitle: exam.title,
      examDate: exam.examDate || new Date().toISOString().slice(0, 10),
      windowStart: exam.windowStart || '09:00',
      windowEnd: exam.windowEnd || '11:00',
      facultyId: exam.facultyId || 'FAC01',
    });

  // 1. Primary path: Apps Script `?action=getResults`
  const cbName = `tiqResCb_${Date.now().toString(36)}_${Math.floor(Math.random() * 1000)}`;
  const sep = scriptUrl.includes('?') ? '&' : '?';
  const query = new URLSearchParams({
    action: 'getResults',
    spreadsheetId,
    subSheetName,
    callback: cbName,
    _t: String(Date.now()),
  });

  try {
    const data = await fetchAppsScriptGet(`${scriptUrl}${sep}${query.toString()}`, cbName);
    if (data.ok && Array.isArray(data.rows)) {
      return {
        ok: true,
        found: Boolean(data.found),
        rows: data.rows as SheetResultRow[],
      };
    }
  } catch {
    // Fall through to CSV fallback
  }

  // 2. Public Sheet CSV fallback (`gviz/tq?tqx=out:csv`)
  try {
    const csvUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(subSheetName)}&t=${Date.now()}`;
    const res = await fetch(csvUrl, { method: 'GET', cache: 'no-store' });
    if (!res.ok) {
      return { ok: false, found: false, rows: [] };
    }
    const text = await res.text();
    if (text.trimStart().startsWith('<!DOCTYPE') || text.trimStart().startsWith('<html')) {
      return { ok: false, found: false, rows: [], message: 'Deploy updated Code.gs to read private result DataBase tabs.' };
    }
    const lines = text
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      return { ok: true, found: true, rows: [] };
    }

    const headers = parseCsvLine(lines[0]).map((h) => h.trim());
    if (!headers.includes('Student ID') || !headers.includes('Student Mail')) {
      return { ok: false, found: false, rows: [] };
    }
    const rows: SheetResultRow[] = [];

    for (let r = 1; r < lines.length; r++) {
      const cols = parseCsvLine(lines[r]);
      const item: SheetResultRow = {
        rowNumber: r + 1,
        studentName: '',
        studentMail: '',
        studentId: '',
        totalMark: 0,
        timeTaken: 0,
        startTime: '',
        endTime: '',
        deviceName: '',
        browserName: '',
        proctoringStatus: '',
        rank: '',
        answers: {},
        questionTypes: {},
        questionTimes: {},
      };

      headers.forEach((h, c) => {
        const val = (cols[c] || '').trim();
        if (h === 'Student Name') item.studentName = val;
        else if (h === 'Student Mail') item.studentMail = val;
        else if (h === 'Student ID') item.studentId = val;
        else if (h === 'Total Mark') item.totalMark = Number(val) || 0;
        else if (h === 'Time Taken') item.timeTaken = Number(val) || 0;
        else if (h === 'Start Time') item.startTime = val;
        else if (h === 'End Time') item.endTime = val;
        else if (h === 'Device Name') item.deviceName = val;
        else if (h === 'Browser Name') item.browserName = val;
        else if (h === 'Proctoring Status') item.proctoringStatus = val;
        else if (h === 'Rank') item.rank = val;
        else if (/_Type$/.test(h)) {
          if (item.questionTypes) item.questionTypes[h.replace(/_Type$/, '')] = val;
        } else if (/_Time$/.test(h)) {
          item.questionTimes[h.replace(/_Time$/, '')] = Number(val) || 0;
        } else if (/^Q\d+/i.test(h)) {
          item.answers[h] = val;
        }
      });

      if (item.studentId || item.studentName || item.studentMail) {
        rows.push(item);
      }
    }

    return { ok: true, found: true, rows };
  } catch {
    return { ok: false, found: false, rows: [] };
  }
}

export async function fetchExamConfigFromDrive(params: {
  scriptUrl?: string;
  configFileId?: string;
  googleDocId?: string;
  testCode?: string;
}): Promise<DriveExamConfigResponse> {
  const url = resolveActiveScriptUrl(params.scriptUrl);
  if (!navigator.onLine) {
    return { ok: false, config: null, error: 'Offline' };
  }
  const cbName = `tiqCfgCb_${Date.now().toString(36)}`;
  const sep = url.includes('?') ? '&' : '?';
  const query = new URLSearchParams({
    action: 'getExamConfig',
    ...(params.configFileId ? { configFileId: params.configFileId } : {}),
    ...(params.googleDocId ? { googleDocId: params.googleDocId } : {}),
    ...(params.testCode ? { testCode: params.testCode } : {}),
    callback: cbName,
    _t: String(Date.now()),
  });

  try {
    const data = await fetchAppsScriptGet(`${url}${sep}${query.toString()}`, cbName);
    return {
      ok: Boolean(data.ok),
      config: (data.config && typeof data.config === 'object'
        ? data.config
        : null) as Record<string, unknown> | null,
      configFileId: data.configFileId ? String(data.configFileId) : undefined,
      googleDocId: data.googleDocId ? String(data.googleDocId) : undefined,
      googleDocName: data.googleDocName ? String(data.googleDocName) : undefined,
      googleDocText: data.googleDocText ? String(data.googleDocText) : undefined,
      error: data.error ? String(data.error) : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      config: null,
      error: err instanceof Error ? err.message : 'Unable to fetch Drive config.',
    };
  }
}

export async function fetchFacultyDirectoryState(): Promise<{
  ok: boolean;
  entries: FacultyDirectoryEntry[];
}> {
  if (!navigator.onLine) return { ok: false, entries: [] };
  try {
    const res = await fetch(`${FACULTY_SHEET_CSV_URL}&t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return { ok: false, entries: [] };
    const csv = await res.text();
    if (csv.trimStart().startsWith('<!DOCTYPE') || csv.trimStart().startsWith('<html')) {
      return { ok: false, entries: [] };
    }
    const lines = csv
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) return { ok: true, entries: [] };
    if (lines.length < 2) return { ok: true, entries: [] };

    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().trim());
    const idIdx = headers.findIndex((h) => h.includes('faculty id') || h === 'id');
    const nameIdx = headers.findIndex((h) => h.includes('name'));
    const deptIdx = headers.findIndex((h) => h.includes('department') || h === 'dept');
    const mailIdx = headers.findIndex((h) => h.includes('mail'));

    const entries = lines
      .slice(1)
      .map((line) => {
        const cols = parseCsvLine(line);
        return {
          facultyId: (cols[idIdx] || '').trim(),
          facultyName: (cols[nameIdx] || '').trim(),
          department: (cols[deptIdx] || '').trim(),
          email: (cols[mailIdx] || '').trim(),
        };
      })
      .filter((f) => Boolean(f.facultyId || f.email));
    return { ok: true, entries };
  } catch {
    return { ok: false, entries: [] };
  }
}

export async function fetchFacultyDirectoryPublic(): Promise<FacultyDirectoryEntry[]> {
  const res = await fetchFacultyDirectoryState();
  return res.entries;
}

export async function submitLinkExamAttemptToSheet(params: {
  scriptUrl?: string;
  spreadsheetId?: string;
  department?: string;
  subSheetName?: string;
  testCode?: string;
  examTitle: string;
  submission: Submission;
  questionIds: string[];
  questions?: Array<{
    id: string;
    type: string;
    topic?: string;
    options: Array<{ id: string; text: string }>;
  }>;
  isRemotePaper?: boolean;
}): Promise<{ confirmed: boolean; duplicate?: boolean; message: string }> {
  const deptConfig = getDepartmentSheetConfig(params.department);
  const url = resolveActiveScriptUrl(params.scriptUrl || deptConfig.scriptUrl);
  if (!url.startsWith('https://') || !navigator.onLine) {
    return {
      confirmed: false,
      message: 'Offline — saved locally as Pending Sync. Retry when connected.',
    };
  }

  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const questionById = new Map((params.questions || []).map((q) => [q.id, q]));

  const answersMap: Record<string, string> = {};
  const qTimesMap: Record<string, number> = {};
  const qTypesMap: Record<string, string> = {};
  params.questionIds.forEach((qid, idx) => {
    const canonicalId = `Q${String(idx + 1).padStart(2, '0')}`;
    const rec = params.submission.answers[qid];
    const qMeta = questionById.get(qid);
    qTimesMap[canonicalId] = rec?.timeSpentSeconds ?? 0;
    qTypesMap[canonicalId] = (qMeta?.topic || qMeta?.type || 'General').trim();
    if (!rec) {
      answersMap[canonicalId] = 'Unanswered';
    } else if (rec.textAnswer?.trim()) {
      answersMap[canonicalId] = rec.textAnswer.trim();
    } else if (rec.selectedOptionIds.length > 0) {
      if (qMeta && qMeta.options.length > 0) {
        const mapped = rec.selectedOptionIds.map((optId) => {
          const oi = qMeta.options.findIndex((o) => o.id === optId);
          return oi >= 0 ? letters[oi] || optId : optId;
        });
        answersMap[canonicalId] = mapped.join(';');
      } else {
        answersMap[canonicalId] = rec.selectedOptionIds.join(';');
      }
    } else {
      answersMap[canonicalId] = 'Unanswered';
    }
  });

  const targetSheet = params.subSheetName || params.examTitle;
  const payload = {
    action: 'saveResult',
    spreadsheetId: (params.spreadsheetId || deptConfig.spreadsheetId).trim(),
    spreadsheetName: (params.department || deptConfig.department).trim(),
    subSheetName: targetSheet,
    targetSheet,
    testCode: params.testCode || '',
    examName: params.examTitle,
    submissionId: params.submission.id,
    needsServerGrading: Boolean(params.isRemotePaper),
    student: {
      name: params.submission.studentName,
      email: params.submission.studentEmail || '',
      id: params.submission.registerNumber,
    },
    questionOrder: params.questionIds.map((_, i) => `Q${String(i + 1).padStart(2, '0')}`),
    answers: answersMap,
    questionTypes: qTypesMap,
    questionTimes: qTimesMap,
    totalMark: params.submission.totalMarksObtained,
    timeTaken: params.submission.totalTimeSpentSeconds,
    startTime: params.submission.startedAt,
    endTime: params.submission.submittedAt || new Date().toISOString(),
    deviceName: navigator.platform || 'Web',
    browserName: navigator.userAgent.slice(0, 80),
    proctoringStatus: params.submission.proctoringStatus || 'Normal',
  };

  try {
    const body = new URLSearchParams({ payload: JSON.stringify(payload) });
    const res = await fetch(url, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: body.toString(),
    });
    const text = await res.text();
    const data = parseJsonpOrJson(text);
    if (data.duplicateStudent) {
      return {
        confirmed: true,
        duplicate: true,
        message: 'A submission for this Student ID & Email already exists on the server.',
      };
    }
    if (data.saved || data.ok) {
      return {
        confirmed: true,
        message: 'Submission confirmed on server Google DataBase & Exam_Logbook.',
      };
    }
    return {
      confirmed: false,
      message: String(data.error || 'Server did not confirm submission yet — marked Pending Sync.'),
    };
  } catch {
    return {
      confirmed: false,
      message: 'Network unreachable — saved locally as Pending Sync.',
    };
  }
}
