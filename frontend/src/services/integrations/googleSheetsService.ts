import type { DeletionLogEntry, Exam, LogbookEntry, Submission } from '../../types';
import { getCurrentAdmin } from '../../features/authentication/services/authSession';
import {
  getSimulatedSheetRowsForExam,
  isExamPlaygroundDirty,
  markExamPlaygroundDirty,
  mergePlaygroundDeletionLogs,
  mergePlaygroundLogbookEntries,
  stopAndDeletePlaygroundExam,
  upsertSimulatedLogbookEntry,
} from '../playgroundSimulator';

export interface DepartmentSheetConfig {
  department: string;
  spreadsheetId: string;
  deploymentId: string;
  scriptUrl: string;
}

export interface SubSheetSyncResult {
  status: 'created' | 'auto_on_submit' | 'pending' | 'error';
  subSheetName: string;
  tabRenamed?: boolean;
  previousTabName?: string;
  message: string;
}

export interface DriveAndLogbookSyncResult {
  ok: boolean;
  message: string;
  tabName: string;
  subSheetSynced?: boolean;
  rosterAdded?: number;
  rosterUpdated?: number;
  tabRenamed?: boolean;
  previousTabName?: string;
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
  clanName?: string;
  totalMark: number;
  timeTaken: number;
  startTime: string;
  endTime: string;
  deviceName: string;
  browserName: string;
  proctoringStatus?: string;
  liveStatus?: string;
  syncSeq?: number;
  lastSyncedAt?: string;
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

// Ephemeral in-memory registry so all department config changes reset on refresh
const memoryDepartmentRegistry: Record<string, DepartmentSheetConfig> = {};

try {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(DEPT_SHEET_STORAGE_KEY);
  }
} catch {
  // ignore storage cleanup errors
}

function readDepartmentRegistry(): Record<string, DepartmentSheetConfig> {
  return memoryDepartmentRegistry;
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

export function buildDefaultSessionName(params: {
  facultyName?: string;
  facultyId?: string;
  paperName: string;
  slotName?: string;
  examDate: string;
  windowStart: string;
  windowEnd?: string;
}): string {
  const cleanFaculty =
    sanitizeSheetSegment(params.facultyName || '') ||
    sanitizeSheetSegment(params.facultyId || '') ||
    'Faculty';
  const cleanPaper = sanitizeSheetSegment(params.paperName || '') || 'Paper';
  const cleanSlot = sanitizeSheetSegment(params.slotName || '') || 'Slot1';
  const cleanDate =
    sanitizeSheetSegment(params.examDate || '') || new Date().toISOString().slice(0, 10);
  const startCompact = formatCompactHHMM(params.windowStart || '09:00');
  const endCompact = params.windowEnd ? formatCompactHHMM(params.windowEnd) : '';
  const cleanTime = endCompact ? `${startCompact}-${endCompact}` : startCompact;
  return `${cleanFaculty}_${cleanPaper}_${cleanSlot}_${cleanDate}_${cleanTime}`;
}

export function buildSubSheetName(params: {
  examTitle: string;
  slotName?: string;
  examDate: string;
  windowStart: string;
  windowEnd: string;
  facultyId: string;
}): string {
  const cleanSlot = params.slotName ? sanitizeSheetSegment(params.slotName) : '';
  const cleanExam = cleanSlot || sanitizeSheetSegment(params.examTitle) || 'Examination';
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
  timeoutMs = 20000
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
  const attemptFetch = async (urlToFetch: string, timeoutMs: number) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(urlToFetch, {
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
    } catch (err) {
      window.clearTimeout(timer);
      if (controller.signal.aborted) {
        const timeoutErr = new Error('Google DataBase request timed out.');
        (timeoutErr as Error & { isTimeout?: boolean }).isTimeout = true;
        throw timeoutErr;
      }
      throw err;
    }
  };

  try {
    return await attemptFetch(fullUrl, 30000);
  } catch (firstErr) {
    const isTimeout = Boolean((firstErr as Error & { isTimeout?: boolean })?.isTimeout);
    const isSyntaxErr = firstErr instanceof SyntaxError;
    if (isSyntaxErr) {
      // Apps Script returned an HTML error page (e.g. transient DEADLINE_EXCEEDED); backoff briefly and retry once
      await new Promise((r) => window.setTimeout(r, 1200));
      const retryUrl = fullUrl.replace(/([?&]_t=)\d+/, `$1${Date.now()}`);
      return await attemptFetch(retryUrl, 30000);
    }
    if (isTimeout) {
      throw firstErr;
    }
    return callJsonp(fullUrl, cbName, 25000);
  }
}

export async function ensureDepartmentSubSheet(params: {
  department: string;
  spreadsheetId: string;
  scriptUrl: string;
  examTitle: string;
  slotName?: string;
  examDate: string;
  windowStart: string;
  windowEnd: string;
  facultyId: string;
  subSheetName: string;
  previousSubSheetName?: string;
  subSheetDatabaseMode?: 'continue_old_rename' | 'create_new_sheet';
  testCode?: string;
  questionIds?: string[];
}): Promise<SubSheetSyncResult> {
  // Playground read-only DB policy: never create or rename real Google Sheet tabs
  const cleanPrev = (params.previousSubSheetName || '').trim();
  const isRenameMode =
    params.subSheetDatabaseMode === 'continue_old_rename' &&
    Boolean(cleanPrev) &&
    cleanPrev.toLowerCase() !== params.subSheetName.trim().toLowerCase();

  return {
    status: 'created',
    subSheetName: params.subSheetName,
    tabRenamed: isRenameMode,
    previousTabName: isRenameMode ? cleanPrev : undefined,
    message: isRenameMode
      ? `Playground Simulated: Renamed session tab "${cleanPrev}" → "${params.subSheetName}" in memory (Google Sheet untouched).`
      : `Playground Simulated: Sub-DataBase "${params.subSheetName}" ready in session memory (Google Sheet untouched).`,
  };
}

export async function syncExamToDriveAndLogbook(
  exam: Exam,
  options?: {
    previousSubSheetName?: string;
    subSheetDatabaseMode?: 'continue_old_rename' | 'create_new_sheet';
    createSubSheet?: boolean;
  }
): Promise<DriveAndLogbookSyncResult> {
  // Playground read-only DB policy: simulate Drive Doc & Logbook sync purely in memory
  const deptConfig = getDepartmentSheetConfig(exam.department);
  const isSessionLike =
    exam.paperRole === 'slot' ||
    exam.sessionMode === 'live_quiz' ||
    (exam.allowedStudents && exam.allowedStudents.length > 0);
  const shouldCreateSubSheet =
    options?.createSubSheet !== undefined
      ? options.createSubSheet
      : Boolean(isSessionLike || (exam.subSheetName && (exam.logbookAttended || 0) > 0));
  const subSheetName = shouldCreateSubSheet
    ? (exam.subSheetName || '').trim() ||
      buildSubSheetName({
        examTitle: exam.title,
        slotName: exam.slotName,
        examDate: exam.examDate || new Date().toISOString().slice(0, 10),
        windowStart: exam.windowStart || '09:00',
        windowEnd: exam.windowEnd || '11:00',
        facultyId: exam.facultyId || 'FAC01',
      })
    : (exam.subSheetName || '').trim();
  const previousSubSheetName = (
    options?.previousSubSheetName ||
    exam.previousSubSheetName ||
    ''
  ).trim();
  const subSheetDatabaseMode = options?.subSheetDatabaseMode || exam.subSheetDatabaseMode;
  const isRenameMode =
    shouldCreateSubSheet &&
    subSheetDatabaseMode === 'continue_old_rename' &&
    Boolean(previousSubSheetName) &&
    previousSubSheetName.toLowerCase() !== subSheetName.toLowerCase();

  const testCode = (exam.testCode || generateTestCode()).trim();
  const nowIso = new Date().toISOString();
  const simulatedConfigId = exam.configFileId || `playground-cfg-${exam.id.slice(0, 8)}`;
  const simulatedDocId = exam.googleDocId || `playground-doc-${exam.id.slice(0, 8)}`;
  const simulatedDocName = exam.googleDocName || `${exam.title} (${testCode})`;

  markExamPlaygroundDirty({ ...exam, testCode, subSheetName });
  upsertSimulatedLogbookEntry({
    ...exam,
    testCode,
    subSheetName,
    department: exam.department || deptConfig.department,
    configFileId: simulatedConfigId,
    googleDocId: simulatedDocId,
    googleDocName: simulatedDocName,
  });

  const rosterCount = exam.allowedStudents?.length || 0;
  return {
    ok: true,
    message: `Playground Simulated: Saved "${exam.title}" in session memory (Google Sheet & Drive untouched).`,
    tabName: subSheetName,
    subSheetSynced: shouldCreateSubSheet,
    rosterAdded: rosterCount,
    rosterUpdated: 0,
    tabRenamed: isRenameMode,
    previousTabName: isRenameMode ? previousSubSheetName : undefined,
    driveFolderId: exam.driveFolderId || 'playground-folder',
    driveFolderUrl: exam.driveFolderUrl || '',
    googleDocName: simulatedDocName,
    googleDocId: simulatedDocId,
    googleDocUrl: exam.googleDocUrl || '',
    configFileId: simulatedConfigId,
    logbookSyncedAt: nowIso,
  };
}

export async function syncRosterToGoogleSheet(exam: Exam): Promise<{
  ok: boolean;
  added: number;
  updated: number;
  tabName?: string;
  message: string;
}> {
  const roster = exam.allowedStudents || [];
  if (roster.length === 0) {
    return {
      ok: true,
      added: 0,
      updated: 0,
      tabName: exam.subSheetName,
      message: 'No eligible students in roster to pre-populate.',
    };
  }
  const subSheetName =
    (exam.subSheetName || '').trim() ||
    buildSubSheetName({
      examTitle: exam.title,
      slotName: exam.slotName,
      examDate: exam.examDate || new Date().toISOString().slice(0, 10),
      windowStart: exam.windowStart || '09:00',
      windowEnd: exam.windowEnd || '11:00',
      facultyId: exam.facultyId || 'FAC01',
    });

  markExamPlaygroundDirty(exam);
  upsertSimulatedLogbookEntry({ ...exam, subSheetName });

  return {
    ok: true,
    added: roster.length,
    updated: 0,
    tabName: subSheetName,
    message: `Playground Simulated: Prepared ${roster.length} student detail(s) in session tab "${subSheetName}" (Google Sheet untouched).`,
  };
}

export async function fetchExamLogbookState(scriptUrl?: string): Promise<{
  ok: boolean;
  entries: LogbookEntry[];
  error?: string;
}> {
  const url = resolveActiveScriptUrl(scriptUrl);
  if (!url.startsWith('https://') || !navigator.onLine) {
    const localEntries = mergePlaygroundLogbookEntries([]);
    return localEntries.length > 0
      ? { ok: true, entries: localEntries }
      : { ok: false, entries: [], error: 'Offline' };
  }
  const cbName = `tiqLogbookCb_${Date.now().toString(36)}`;
  const sep = url.includes('?') ? '&' : '?';
  const query = new URLSearchParams({
    action: 'getLogbook',
    spreadsheetId: DEFAULT_DEPARTMENT_SHEET.spreadsheetId,
    callback: cbName,
    _t: String(Date.now()),
  });
  const fullUrl = `${url}${sep}${query.toString()}`;
  try {
    const data = await fetchAppsScriptGet(fullUrl, cbName);
    if (data && data.ok === false) {
      return { ok: false, entries: mergePlaygroundLogbookEntries([]), error: String(data.error || 'Unable to read Exam_Logbook.') };
    }
    if (Array.isArray(data.entries)) {
      const entries = (data.entries as LogbookEntry[]).filter((e) =>
        Boolean(e && (e.testCode || e.examName || e.resultTabName))
      );
      return { ok: true, entries: mergePlaygroundLogbookEntries(entries) };
    }
    return { ok: false, entries: mergePlaygroundLogbookEntries([]), error: 'Unexpected Exam_Logbook response.' };
  } catch (err) {
    return {
      ok: false,
      entries: mergePlaygroundLogbookEntries([]),
      error: err instanceof Error ? err.message : 'Unable to reach Exam_Logbook.',
    };
  }
}

export async function fetchExamLogbookEntries(scriptUrl?: string): Promise<LogbookEntry[]> {
  const res = await fetchExamLogbookState(scriptUrl);
  return res.entries;
}

export interface DeleteExamRemoteResult {
  ok: boolean;
  version?: string;
  logDeleted?: boolean;
  subSheetDeleted?: boolean;
  driveCleaned?: string;
  deletionLogged?: boolean;
  error?: string;
}

export async function deleteExamFromLogbookAndSheet(
  exam: {
    id?: string;
    testCode?: string;
    title?: string;
    examName?: string;
    subSheetName?: string;
    resultTabName?: string;
    department?: string;
    spreadsheetId?: string;
    scriptUrl?: string;
    googleDocId?: string;
    configFileId?: string;
    driveFolderId?: string;
    paperRole?: 'paper' | 'slot';
    slotName?: string;
    parentPaperTestCode?: string;
    eligibleStudents?: number;
    attended?: number;
  },
  options?: {
    entityType?: 'Slot' | 'Paper' | 'Session' | 'LiveQuiz';
    deletedBy?: {
      name?: string;
      facultyId?: string;
      email?: string;
      role?: string;
    };
    deleteDriveArtifacts?: boolean;
    deleteSubSheet?: boolean;
    note?: string;
  }
): Promise<DeleteExamRemoteResult> {
  // Playground read-only DB policy: never delete rows or tabs from Google Sheets/Drive
  const activeAdmin = getCurrentAdmin();
  const resolvedEntityType =
    options?.entityType || (exam.paperRole === 'slot' ? 'Session' : 'Paper');
  const shouldDeleteSubSheet =
    options?.deleteSubSheet !== undefined
      ? options.deleteSubSheet
      : exam.paperRole === 'slot' ||
        resolvedEntityType === 'Slot' ||
        resolvedEntityType === 'Session' ||
        resolvedEntityType === 'LiveQuiz';

  stopAndDeletePlaygroundExam(
    {
      id: exam.id || exam.testCode || exam.subSheetName || 'playground-del',
      slug: '',
      testCode: exam.testCode,
      title: exam.title || exam.examName || 'Examination',
      subject: '',
      description: '',
      instructions: '',
      durationMinutes: 30,
      passingPercentage: 40,
      status: 'draft',
      distributionType: 'html',
      shuffleQuestions: false,
      showResultToStudent: true,
      subSheetName: exam.subSheetName || exam.resultTabName || '',
      facultyId: options?.deletedBy?.facultyId || activeAdmin?.facultyId || 'FAC01',
      createdByName: options?.deletedBy?.name || activeAdmin?.name || 'Faculty',
      questions: [],
      totalMarks: 0,
      createdByEmail: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    options?.note || 'Deleted in Playground Session (No Google Sheet Changes)'
  );

  return {
    ok: true,
    version: 'playground-readonly',
    logDeleted: true,
    subSheetDeleted: shouldDeleteSubSheet,
    driveCleaned: 'Playground Simulated',
    deletionLogged: true,
  };
}

export async function fetchDeletionLogState(scriptUrl?: string): Promise<{
  ok: boolean;
  logs: DeletionLogEntry[];
  error?: string;
}> {
  const url = resolveActiveScriptUrl(scriptUrl);
  if (!url.startsWith('https://') || !navigator.onLine) {
    const simOnly = mergePlaygroundDeletionLogs([]);
    return simOnly.length > 0
      ? { ok: true, logs: simOnly }
      : { ok: false, logs: [], error: 'Offline' };
  }
  const cbName = `tiqDelLogCb_${Date.now().toString(36)}`;
  const sep = url.includes('?') ? '&' : '?';
  const query = new URLSearchParams({
    action: 'getDeletionLogs',
    spreadsheetId: DEFAULT_DEPARTMENT_SHEET.spreadsheetId,
    callback: cbName,
    _t: String(Date.now()),
  });
  const fullUrl = `${url}${sep}${query.toString()}`;
  try {
    const data = await fetchAppsScriptGet(fullUrl, cbName);
    if (data && data.ok === false) {
      return {
        ok: false,
        logs: mergePlaygroundDeletionLogs([]),
        error: String(data.error || 'Unable to read Deletion_Log.'),
      };
    }
    if (Array.isArray(data.logs)) {
      return {
        ok: true,
        logs: mergePlaygroundDeletionLogs(data.logs as DeletionLogEntry[]),
      };
    }
    return {
      ok: false,
      logs: mergePlaygroundDeletionLogs([]),
      error: 'Unexpected Deletion_Log response.',
    };
  } catch (err) {
    return {
      ok: false,
      logs: mergePlaygroundDeletionLogs([]),
      error: err instanceof Error ? err.message : 'Unable to reach Deletion_Log.',
    };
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

function parseSheetNumber(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }
  const str = String(val ?? '').trim();
  if (!str) return 0;
  const direct = Number(str);
  if (Number.isFinite(direct)) return direct;
  const match = str.match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) || 0 : 0;
}

function parseSheetDurationSeconds(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) && val >= 0 ? Math.round(val) : 0;
  }
  const str = String(val ?? '').trim();
  if (!str) return 0;
  const direct = Number(str);
  if (Number.isFinite(direct) && direct >= 0) return Math.round(direct);

  // Support "HH:MM:SS" or "MM:SS"
  const colonParts = str.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  if (colonParts) {
    if (colonParts[3] !== undefined) {
      return (
        (Number(colonParts[1]) || 0) * 3600 +
        (Number(colonParts[2]) || 0) * 60 +
        (Number(colonParts[3]) || 0)
      );
    }
    return (Number(colonParts[1]) || 0) * 60 + (Number(colonParts[2]) || 0);
  }

  // Support "1h 12m 30s" or "6m 35s" or "45s"
  let total = 0;
  let matchedUnit = false;
  const hMatch = str.match(/(\d+(?:\.\d+)?)\s*h/i);
  const mMatch = str.match(/(\d+(?:\.\d+)?)\s*m(?:in)?/i);
  const sMatch = str.match(/(\d+(?:\.\d+)?)\s*s(?:ec)?/i);
  if (hMatch) {
    total += (Number(hMatch[1]) || 0) * 3600;
    matchedUnit = true;
  }
  if (mMatch) {
    total += (Number(mMatch[1]) || 0) * 60;
    matchedUnit = true;
  }
  if (sMatch) {
    total += Number(sMatch[1]) || 0;
    matchedUnit = true;
  }
  if (matchedUnit) return Math.max(0, Math.round(total));

  const fallback = parseSheetNumber(str);
  return fallback > 0 ? Math.round(fallback) : 0;
}

function stripLiveStepSuffix(rawId: unknown): string {
  return String(rawId || '')
    .replace(/\s*#[0-9A-Za-z_-]+$/, '')
    .trim();
}

function isAttemptedSheetAnswer(val: unknown): boolean {
  const s = String(val ?? '').trim();
  if (!s) return false;
  return !/^(unanswered|not served|not_served|n\/a|-|skipped)$/i.test(s);
}

export function isSheetRowAttended(row: SheetResultRow): boolean {
  const ls = String(row.liveStatus || '').trim().toLowerCase();
  const hasEnd = Boolean(String(row.endTime || '').trim());
  const hasStart = Boolean(String(row.startTime || '').trim());
  const hasAttemptedQ = Object.values(row.answers || {}).some((v) =>
    isAttemptedSheetAnswer(v)
  );
  if (
    (ls === 'not appeared' || ls === 'not_appeared' || ls === 'registered' || ls === 'absent') &&
    !hasEnd &&
    !hasAttemptedQ
  ) {
    return false;
  }
  if (ls === 'in progress' || ls === 'in_progress' || ls === 'submitted' || ls === 'attended') {
    return true;
  }
  if (!ls) {
    return hasEnd || hasStart || hasAttemptedQ || (Number(row.totalMark) || 0) > 0;
  }
  return true;
}

function normalizeSheetResultRow(raw: Record<string, unknown>, fallbackRowNumber: number): SheetResultRow {
  const rawAnswers = (raw.answers && typeof raw.answers === 'object' ? raw.answers : {}) as Record<
    string,
    unknown
  >;
  const rawTypes = (raw.questionTypes && typeof raw.questionTypes === 'object'
    ? raw.questionTypes
    : {}) as Record<string, unknown>;
  const rawTimes = (raw.questionTimes && typeof raw.questionTimes === 'object'
    ? raw.questionTimes
    : {}) as Record<string, unknown>;

  const answers: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawAnswers)) {
    answers[k.trim().toUpperCase()] = String(v ?? '').trim();
  }

  const questionTypes: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawTypes)) {
    questionTypes[k.trim().toUpperCase()] = String(v ?? '').trim();
  }

  const questionTimes: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawTimes)) {
    questionTimes[k.trim().toUpperCase()] = parseSheetDurationSeconds(v);
  }

  return {
    rowNumber: Number(raw.rowNumber) || fallbackRowNumber,
    studentName: String(raw.studentName || '').trim(),
    studentMail: String(raw.studentMail || '').trim(),
    studentId: stripLiveStepSuffix(raw.studentId),
    clanName: raw.clanName ? String(raw.clanName).trim() : '',
    totalMark: parseSheetNumber(raw.totalMark),
    timeTaken: parseSheetDurationSeconds(raw.timeTaken),
    startTime: String(raw.startTime || '').trim(),
    endTime: String(raw.endTime || '').trim(),
    deviceName: String(raw.deviceName || '').trim(),
    browserName: String(raw.browserName || '').trim(),
    proctoringStatus: raw.proctoringStatus ? String(raw.proctoringStatus).trim() : '',
    liveStatus: raw.liveStatus ? String(raw.liveStatus).trim() : '',
    syncSeq: raw.syncSeq !== undefined ? Number(raw.syncSeq) || 0 : 0,
    lastSyncedAt: raw.lastSyncedAt ? String(raw.lastSyncedAt).trim() : '',
    rank: raw.rank !== undefined && raw.rank !== null ? String(raw.rank).trim() : '',
    answers,
    questionTypes,
    questionTimes,
  };
}

function consolidateSheetResultRows(rows: SheetResultRow[]): SheetResultRow[] {
  if (rows.length === 0) return [];
  const byStudent = new Map<
    string,
    {
      row: SheetResultRow;
      latestAttemptedMark: number;
      maxMark: number;
    }
  >();
  const keyByEmail = new Map<string, string>();
  const keyByCanonicalId = new Map<string, string>();

  for (const incoming of rows) {
    const cleanId = stripLiveStepSuffix(incoming.studentId);
    const canonicalId = cleanId.replace(/[\s_-]+/g, '').toLowerCase();
    const cleanMail = (incoming.studentMail || '').trim().toLowerCase();
    const cleanName = (incoming.studentName || '').trim().toLowerCase();

    const existingKey =
      (canonicalId && keyByCanonicalId.get(canonicalId)) ||
      (cleanMail && keyByEmail.get(cleanMail)) ||
      '';
    const key =
      existingKey ||
      canonicalId ||
      cleanId.toLowerCase() ||
      cleanMail ||
      cleanName ||
      `row_${incoming.rowNumber}`;

    if (canonicalId) keyByCanonicalId.set(canonicalId, key);
    if (cleanMail) keyByEmail.set(cleanMail, key);

    const hasAttemptedInIncoming = Object.values(incoming.answers || {}).some((v) =>
      isAttemptedSheetAnswer(v)
    );
    const incomingMark = Number.isFinite(incoming.totalMark) ? incoming.totalMark : 0;

    const existingEntry = byStudent.get(key);
    if (!existingEntry) {
      const cloned: SheetResultRow = {
        ...incoming,
        studentId: cleanId || incoming.studentId,
        answers: { ...(incoming.answers || {}) },
        questionTypes: { ...(incoming.questionTypes || {}) },
        questionTimes: { ...(incoming.questionTimes || {}) },
      };
      byStudent.set(key, {
        row: cloned,
        latestAttemptedMark: hasAttemptedInIncoming ? incomingMark : 0,
        maxMark: incomingMark,
      });
      continue;
    }

    const target = existingEntry.row;
    target.rowNumber = Math.max(target.rowNumber, incoming.rowNumber);
    if (incoming.studentName) target.studentName = incoming.studentName;
    if (incoming.studentMail) target.studentMail = incoming.studentMail;
    if (cleanId) target.studentId = cleanId;
    if (incoming.clanName) target.clanName = incoming.clanName;
    if (incoming.startTime && !target.startTime) target.startTime = incoming.startTime;
    if (incoming.endTime) target.endTime = incoming.endTime;
    if (incoming.deviceName) target.deviceName = incoming.deviceName;
    if (incoming.browserName) target.browserName = incoming.browserName;
    if (incoming.proctoringStatus) target.proctoringStatus = incoming.proctoringStatus;
    if (incoming.liveStatus) {
      const incLs = incoming.liveStatus.trim().toLowerCase();
      const tgtLs = (target.liveStatus || '').trim().toLowerCase();
      const incUnattempted =
        incLs === 'not appeared' || incLs === 'not_appeared' || incLs === 'registered' || incLs === 'absent';
      const tgtActive = tgtLs === 'submitted' || tgtLs === 'in progress' || tgtLs === 'in_progress';
      if (!incUnattempted || !tgtActive) {
        target.liveStatus = incoming.liveStatus;
      }
    }
    if ((incoming.syncSeq || 0) >= (target.syncSeq || 0)) {
      target.syncSeq = incoming.syncSeq;
    }
    if (incoming.lastSyncedAt) target.lastSyncedAt = incoming.lastSyncedAt;
    if (incoming.rank) target.rank = incoming.rank;
    target.timeTaken = Math.max(target.timeTaken || 0, incoming.timeTaken || 0);

    for (const [qk, qv] of Object.entries(incoming.answers || {})) {
      const prevVal = target.answers[qk];
      if (!prevVal || !isAttemptedSheetAnswer(prevVal) || isAttemptedSheetAnswer(qv)) {
        target.answers[qk] = qv;
      }
    }

    if (incoming.questionTypes) {
      target.questionTypes = target.questionTypes || {};
      for (const [qk, qt] of Object.entries(incoming.questionTypes)) {
        if (qt) target.questionTypes[qk] = qt;
      }
    }

    for (const [qk, qSec] of Object.entries(incoming.questionTimes || {})) {
      target.questionTimes[qk] = Math.max(target.questionTimes[qk] || 0, qSec || 0);
    }

    if (hasAttemptedInIncoming || incomingMark > 0) {
      existingEntry.latestAttemptedMark = incomingMark;
    }
    existingEntry.maxMark = Math.max(existingEntry.maxMark, incomingMark);
  }

  return Array.from(byStudent.values()).map(({ row, latestAttemptedMark, maxMark }) => {
    const correctAnswerCount = Object.values(row.answers || {}).filter((v) =>
      /^correct(?:\s*\(|$)/i.test(String(v || '').trim())
    ).length;
    const resolvedMark =
      latestAttemptedMark > 0
        ? latestAttemptedMark
        : maxMark > 0
          ? maxMark
          : correctAnswerCount > 0
            ? correctAnswerCount
            : row.totalMark;
    return {
      ...row,
      totalMark: resolvedMark,
    };
  });
}

export async function fetchSheetSubmissionsForExam(exam: Exam): Promise<{
  ok: boolean;
  found: boolean;
  rows: SheetResultRow[];
  rosterRows?: SheetResultRow[];
  message?: string;
  tabName?: string;
  spreadsheetId?: string;
}> {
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
      slotName: exam.slotName,
    });

  // Return live simulated fake students & marks for playground-created or simulated exams
  const simulatedRows = getSimulatedSheetRowsForExam(exam);
  if (simulatedRows !== null) {
    const normalizedSim: SheetResultRow[] = simulatedRows.map((r) => ({
      ...r,
      rank: r.rank || '',
    }));
    return {
      ok: true,
      found: true,
      rows: normalizedSim,
      rosterRows: normalizedSim,
      tabName: subSheetName,
      spreadsheetId,
    };
  }

  if (!navigator.onLine) {
    return { ok: false, found: false, rows: [], rosterRows: [], message: 'Offline' };
  }
  const previousSubSheetName = (exam.previousSubSheetName || '').trim();
  const isCreateNewSheetMode = exam.subSheetDatabaseMode === 'create_new_sheet';
  const hasDistinctPreviousTab =
    Boolean(previousSubSheetName) &&
    previousSubSheetName.toLowerCase() !== subSheetName.toLowerCase();

  const fetchTabRows = async (
    targetTab: string,
    allowTestCodeFallback: boolean
  ): Promise<{
    ok: boolean;
    found: boolean;
    rows: SheetResultRow[];
    rosterRows?: SheetResultRow[];
    message?: string;
    tabName?: string;
    spreadsheetId?: string;
  }> => {
    const runAppsScriptGetResults = async (
      overrideSpreadsheetId?: string,
      includeTestCode = allowTestCodeFallback
    ) => {
      const cbName = `tiqResCb_${Date.now().toString(36)}_${Math.floor(Math.random() * 1000)}`;
      const sep = scriptUrl.includes('?') ? '&' : '?';
      const resolvedSheetId = (overrideSpreadsheetId || spreadsheetId || DEFAULT_DEPARTMENT_SHEET.spreadsheetId).trim();
      const query = new URLSearchParams({
        action: 'getResults',
        spreadsheetId: resolvedSheetId,
        ...(includeTestCode && exam.testCode ? { testCode: exam.testCode } : {}),
        ...(exam.department ? { spreadsheetName: exam.department } : {}),
        subSheetName: targetTab,
        callback: cbName,
        _t: String(Date.now()),
      });
      return fetchAppsScriptGet(`${scriptUrl}${sep}${query.toString()}`, cbName);
    };

    try {
      const data = await runAppsScriptGetResults(spreadsheetId || DEFAULT_DEPARTMENT_SHEET.spreadsheetId, allowTestCodeFallback);
      if (data.ok && Array.isArray(data.rows)) {
        const returnedTab = data.tabName ? String(data.tabName).trim() : targetTab;
        // When user explicitly chose "create_new_sheet", do not accidentally pull rows from the old previousSubSheetName if Apps Script fell back via testCode
        if (
          isCreateNewSheetMode &&
          hasDistinctPreviousTab &&
          returnedTab.toLowerCase() === previousSubSheetName.toLowerCase() &&
          targetTab.toLowerCase() === subSheetName.toLowerCase()
        ) {
          return {
            ok: true,
            found: true,
            rows: [],
            tabName: subSheetName,
            spreadsheetId: data.spreadsheetId ? String(data.spreadsheetId) : spreadsheetId,
          };
        }
        const normalizedRows = (data.rows as Array<Record<string, unknown>>).map((row, idx) =>
          normalizeSheetResultRow(row || {}, idx + 2)
        );
        const consolidated = consolidateSheetResultRows(normalizedRows);
        return {
          ok: true,
          found: Boolean(data.found),
          rows: consolidated.filter(isSheetRowAttended),
          rosterRows: consolidated,
          tabName: returnedTab || targetTab,
          spreadsheetId: data.spreadsheetId ? String(data.spreadsheetId) : spreadsheetId,
        };
      }
    } catch {
      // Fall through to CSV fallback
    }

    // 2. Public Sheet CSV fallback (`gviz/tq?tqx=out:csv`)
    try {
      const csvUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(targetTab)}&t=${Date.now()}`;
      const res = await fetch(csvUrl, { method: 'GET', cache: 'no-store' });
      if (!res.ok) {
        return { ok: false, found: false, rows: [] };
      }
      const text = await res.text();
      if (text.trimStart().startsWith('<!DOCTYPE') || text.trimStart().startsWith('<html')) {
        return {
          ok: false,
          found: false,
          rows: [],
          message: 'Deploy updated Code.gs to read private result DataBase tabs.',
        };
      }
      const lines = text
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        return { ok: true, found: true, rows: [], tabName: targetTab, spreadsheetId };
      }

      const headers = parseCsvLine(lines[0]).map((h) => h.trim());
      const lowerHeaders = headers.map((h) => h.toLowerCase());
      const hasStudentIdCol = lowerHeaders.some(
        (h) => h === 'student id' || h === 'register number' || h === 'reg no' || h === 'regno'
      );
      const hasStudentMailCol = lowerHeaders.some(
        (h) => h === 'student mail' || h === 'student email' || h === 'email' || h === 'mail'
      );
      const hasStudentNameCol = lowerHeaders.some((h) => h === 'student name' || h === 'name');
      if (!hasStudentIdCol && !hasStudentMailCol && !hasStudentNameCol) {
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
          clanName: '',
          totalMark: 0,
          timeTaken: 0,
          startTime: '',
          endTime: '',
          deviceName: '',
          browserName: '',
          proctoringStatus: '',
          liveStatus: '',
          syncSeq: 0,
          lastSyncedAt: '',
          rank: '',
          answers: {},
          questionTypes: {},
          questionTimes: {},
        };

        headers.forEach((h, c) => {
          const val = (cols[c] || '').trim();
          const hl = h.toLowerCase();
          if (hl === 'student name' || hl === 'name') item.studentName = val;
          else if (
            hl === 'student mail' ||
            hl === 'student email' ||
            hl === 'email' ||
            hl === 'mail'
          )
            item.studentMail = val;
          else if (
            hl === 'student id' ||
            hl === 'register number' ||
            hl === 'reg no' ||
            hl === 'regno'
          )
            item.studentId = stripLiveStepSuffix(val);
          else if (hl === 'clan name' || hl === 'clan' || hl === 'team' || hl === 'house')
            item.clanName = val;
          else if (
            hl === 'total mark' ||
            hl === 'total marks' ||
            hl === 'marks' ||
            hl === 'score'
          )
            item.totalMark = parseSheetNumber(val);
          else if (hl === 'time taken' || hl === 'duration' || hl === 'total duration (s)')
            item.timeTaken = parseSheetDurationSeconds(val);
          else if (hl === 'start time') item.startTime = val;
          else if (hl === 'end time' || hl === 'submission time' || hl === 'submitted at')
            item.endTime = val;
          else if (hl === 'device name') item.deviceName = val;
          else if (hl === 'browser name') item.browserName = val;
          else if (hl === 'proctoring status') item.proctoringStatus = val;
          else if (hl === 'live status') item.liveStatus = val;
          else if (hl === 'sync seq') item.syncSeq = parseSheetNumber(val);
          else if (hl === 'last synced') item.lastSyncedAt = val;
          else if (hl === 'rank') item.rank = val;
          else if (/_type$/i.test(h)) {
            const key = h.replace(/_type$/i, '').toUpperCase();
            if (item.questionTypes) item.questionTypes[key] = val;
          } else if (/_time$/i.test(h)) {
            const key = h.replace(/_time$/i, '').toUpperCase();
            item.questionTimes[key] = parseSheetDurationSeconds(val);
          } else if (/^q\d+$/i.test(h)) {
            item.answers[h.toUpperCase()] = val;
          }
        });

        if (item.studentId || item.studentName || item.studentMail) {
          rows.push(item);
        }
      }

      const consolidatedCsv = consolidateSheetResultRows(rows);
      return {
        ok: true,
        found: true,
        rows: consolidatedCsv.filter(isSheetRowAttended),
        rosterRows: consolidatedCsv,
        tabName: targetTab,
        spreadsheetId,
      };
    } catch {
      return { ok: false, found: false, rows: [] };
    }
  };

  const primaryRes = await fetchTabRows(subSheetName, !isCreateNewSheetMode);

  // If continuing old database after a time edit ("continue_old_rename"), also check previousSubSheetName if the server hasn't renamed the tab yet or if records exist across both tabs
  if (hasDistinctPreviousTab && !isCreateNewSheetMode) {
    if (!primaryRes.found || exam.subSheetDatabaseMode === 'continue_old_rename') {
      const legacyRes = await fetchTabRows(previousSubSheetName, false);
      if (legacyRes.found && ((legacyRes.rosterRows || legacyRes.rows).length > 0)) {
        const mergedConsolidated = consolidateSheetResultRows([
          ...(legacyRes.rosterRows || legacyRes.rows),
          ...(primaryRes.rosterRows || primaryRes.rows),
        ]);
        return {
          ok: true,
          found: true,
          rows: mergedConsolidated.filter(isSheetRowAttended),
          rosterRows: mergedConsolidated,
          tabName: primaryRes.found ? primaryRes.tabName || subSheetName : legacyRes.tabName || previousSubSheetName,
          spreadsheetId: primaryRes.spreadsheetId || legacyRes.spreadsheetId || spreadsheetId,
        };
      }
      if (!primaryRes.found && legacyRes.found) {
        return legacyRes;
      }
    }
  }

  return primaryRes;
}

export async function fetchExamConfigFromDrive(params: {
  scriptUrl?: string;
  spreadsheetId?: string;
  configFileId?: string;
  googleDocId?: string;
  testCode?: string;
  includeDocText?: boolean;
}): Promise<DriveExamConfigResponse> {
  if (isExamPlaygroundDirty(params)) {
    return {
      ok: false,
      config: null,
      error: 'Playground paper edits retained in session memory.',
    };
  }
  const url = resolveActiveScriptUrl(params.scriptUrl);
  if (!navigator.onLine) {
    return { ok: false, config: null, error: 'Offline' };
  }
  const resolvedSheetId = (
    params.spreadsheetId || DEFAULT_DEPARTMENT_SHEET.spreadsheetId
  ).trim();
  const sep = url.includes('?') ? '&' : '?';

  const requestConfig = async (withDocText: boolean) => {
    const cbName = `tiqCfgCb_${Date.now().toString(36)}_${Math.floor(Math.random() * 1000)}`;
    const query = new URLSearchParams({
      action: 'getExamConfig',
      spreadsheetId: resolvedSheetId,
      ...(params.configFileId ? { configFileId: params.configFileId } : {}),
      ...(withDocText && params.googleDocId ? { googleDocId: params.googleDocId } : {}),
      ...(params.testCode ? { testCode: params.testCode } : {}),
      callback: cbName,
      _t: String(Date.now()),
    });
    return fetchAppsScriptGet(`${url}${sep}${query.toString()}`, cbName);
  };

  try {
    const shouldIncludeDocFirst = Boolean(params.includeDocText || !params.configFileId);
    let data = await requestConfig(shouldIncludeDocFirst);
    if (
      !shouldIncludeDocFirst &&
      params.googleDocId &&
      (!data || !data.config || typeof data.config !== 'object')
    ) {
      data = await requestConfig(true);
    }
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
  // Playground read-only DB policy: never write attempt rows to real Google Sheets
  void params;
  return {
    confirmed: true,
    message: 'Playground Simulated: Submission confirmed in session memory (Google Sheet untouched).',
  };
}
