import type {
  AllowedStudent,
  Exam,
  ExamStatus,
  LogbookEntry,
  PublicExam,
  PublicQuestion,
  Question,
  QuestionResponseRecord,
  SessionMode,
  Submission,
} from '../../types';
import { getCurrentAdmin } from '../../features/authentication/services/authSession';
import {
  applyManualGradesToSubmission,
  computeExamStatistics,
  evaluateSubmissionAgainstExam,
  getEffectiveExamTotalMarks,
  getSubmissionAnswerForQuestion,
  isSubmissionCountedAsOfficial,
} from '../evaluationEngine';
import {
  buildDefaultSessionName,
  buildSubSheetName,
  DEFAULT_DEPARTMENT_SHEET,
  generateTestCode,
  getDepartmentSheetConfig,
  isLegacyScriptUrl,
  isSheetRowAttended,
  resolveActiveDeploymentId,
  resolveActiveScriptUrl,
  type SheetResultRow,
} from '../integrations/googleSheetsService';
import {
  buildHistoricalStudentSuggestions,
  type HistoricalStudentSuggestion,
  type SheetDirectoryStudentRecord,
} from '../../features/students/utils/studentSuggestions';

const EXAMS_STORAGE_KEY = 'talent_iq_static_exams_v1';
const SUBMISSIONS_STORAGE_KEY = 'talent_iq_static_submissions_v1';
const SHARED_PAPER_CACHE_KEY = 'talent_iq_static_shared_papers_v1';
const SHEET_STUDENT_DIRECTORY_KEY = 'talent_iq_sheet_student_directory_v1';

function readExams(): Exam[] {
  try {
    const raw = localStorage.getItem(EXAMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Exam[];
    if (!Array.isArray(parsed)) return [];
    let mutated = false;
    const upgraded = parsed.map((ex) => {
      if (isLegacyScriptUrl(ex.scriptUrl) || (ex.deploymentId && resolveActiveDeploymentId(ex.deploymentId) !== ex.deploymentId)) {
        mutated = true;
        return {
          ...ex,
          scriptUrl: resolveActiveScriptUrl(ex.scriptUrl),
          deploymentId: resolveActiveDeploymentId(ex.deploymentId),
        };
      }
      return ex;
    });
    if (mutated) {
      localStorage.setItem(EXAMS_STORAGE_KEY, JSON.stringify(upgraded));
    }
    return upgraded;
  } catch {
    return [];
  }
}

function writeExams(exams: Exam[]): void {
  localStorage.setItem(EXAMS_STORAGE_KEY, JSON.stringify(exams));
}

function readSubmissions(): Submission[] {
  try {
    const raw = localStorage.getItem(SUBMISSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Submission[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSubmissions(submissions: Submission[]): void {
  localStorage.setItem(SUBMISSIONS_STORAGE_KEY, JSON.stringify(submissions));
}

function readSharedPaperCache(): Record<string, PublicExam> {
  try {
    const raw = localStorage.getItem(SHARED_PAPER_CACHE_KEY);
    if (!raw) return {};
    return (JSON.parse(raw) as Record<string, PublicExam>) || {};
  } catch {
    return {};
  }
}

function cacheSharedPaper(paper: PublicExam): void {
  const cache = readSharedPaperCache();
  cache[paper.slug] = paper;
  localStorage.setItem(SHARED_PAPER_CACHE_KEY, JSON.stringify(cache));
}

function readSheetStudentDirectory(): SheetDirectoryStudentRecord[] {
  try {
    const raw = localStorage.getItem(SHEET_STUDENT_DIRECTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SheetDirectoryStudentRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSheetStudentDirectory(records: SheetDirectoryStudentRecord[]): void {
  try {
    localStorage.setItem(SHEET_STUDENT_DIRECTORY_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function cacheSheetRosterRowsIntoDirectory(exam: Exam, rows: SheetResultRow[]): void {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const existing = readSheetStudentDirectory();
  const sourceLabel = exam.slotName ? `${exam.title} · ${exam.slotName}` : exam.title;
  const examDate = exam.examDate || '';
  const fallbackTs =
    Date.parse(exam.updatedAt || exam.examDate || exam.createdAt) || Date.now();

  const byKey = new Map<string, SheetDirectoryStudentRecord>();
  const makeKey = (reg: string, email: string, name: string) => {
    const canon = reg.trim().replace(/[\s_-]+/g, '').toLowerCase();
    const mail = email.trim().toLowerCase();
    if (canon) return `reg:${canon}`;
    if (mail) return `mail:${mail}`;
    return `name:${name.trim().toLowerCase()}`;
  };

  for (const rec of existing) {
    const k = makeKey(rec.registerNumber, rec.email, rec.name);
    if (k !== 'name:') byKey.set(k, rec);
  }

  let changed = false;
  for (const r of rows) {
    const name = String(r.studentName || '').trim();
    const registerNumber = String(r.studentId || '').trim();
    const email = String(r.studentMail || '').trim().toLowerCase();
    const clanName = String(r.clanName || '').trim();
    if (!name && !registerNumber && !email) continue;

    const k = makeKey(registerNumber, email, name);
    const rowTs =
      Date.parse(r.endTime || r.lastSyncedAt || r.startTime || '') || fallbackTs;
    const prev = byKey.get(k);
    if (!prev) {
      byKey.set(k, {
        name: name || registerNumber || email,
        registerNumber,
        email,
        ...(clanName ? { clanName } : {}),
        sourceLabel,
        examDate,
        lastSeenAt: rowTs,
      });
      changed = true;
    } else {
      const next: SheetDirectoryStudentRecord = {
        ...prev,
        name: name && rowTs >= prev.lastSeenAt ? name : prev.name || name,
        registerNumber: registerNumber || prev.registerNumber,
        email: email || prev.email,
        clanName: clanName && rowTs >= prev.lastSeenAt ? clanName : prev.clanName || clanName,
        sourceLabel: rowTs >= prev.lastSeenAt ? sourceLabel : prev.sourceLabel,
        examDate: rowTs >= prev.lastSeenAt && examDate ? examDate : prev.examDate,
        lastSeenAt: Math.max(prev.lastSeenAt, rowTs),
      };
      if (
        next.name !== prev.name ||
        next.registerNumber !== prev.registerNumber ||
        next.email !== prev.email ||
        next.clanName !== prev.clanName ||
        next.lastSeenAt !== prev.lastSeenAt
      ) {
        byKey.set(k, next);
        changed = true;
      }
    }
  }

  if (changed) {
    const capped = Array.from(byKey.values())
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
      .slice(0, 2500);
    writeSheetStudentDirectory(capped);
  }
}

function slugify(title: string): string {
  const base =
    title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'examination';
  const randBytes = window.crypto.getRandomValues(new Uint8Array(3));
  const suffix = Array.from(randBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${base}-${suffix}`;
}

export function calculateExamTotalMarks(questions: Question[]): number {
  return Number(
    questions
      .reduce((sum, q) => sum + (Number.isFinite(q.marks) ? Math.max(0, q.marks) : 0), 0)
      .toFixed(2)
  );
}

export function cloneQuestionsForSlot(questions: Question[]): Question[] {
  return questions.map((q, idx) => ({
    ...q,
    options: (q.options || []).map((o) => ({ ...o })),
    correctOptionIds: [...(q.correctOptionIds || [])],
    order: idx + 1,
  }));
}

export function computeQuestionsSignature(questions: Question[]): string {
  return JSON.stringify(
    (questions || []).map((q, idx) => ({
      order: idx + 1,
      id: q.id,
      type: q.type,
      topic: (q.topic || '').trim(),
      prompt: q.prompt,
      options: (q.options || []).map((o) => ({ id: o.id, text: o.text })),
      correctOptionIds: [...(q.correctOptionIds || [])],
      correctTextAnswer: q.correctTextAnswer || '',
      gradingRubric: q.gradingRubric || '',
      marks: Number(q.marks) || 0,
      negativeMarks: Number(q.negativeMarks) || 0,
      explanation: q.explanation || '',
      imageName: q.imageName || '',
      hasImg: Boolean(q.imageUrl),
      locked: Boolean(q.locked),
    }))
  );
}

export interface MasterSlotQuestionDiff {
  hasChanges: boolean;
  added: Question[];
  removed: Question[];
  modified: Array<{ index: number; masterQ: Question; slotQ: Question }>;
  summaryText: string;
}

export function compareMasterAndSlotQuestions(
  masterQuestions: Question[],
  slotQuestions: Question[]
): MasterSlotQuestionDiff {
  const masterList = masterQuestions || [];
  const slotList = slotQuestions || [];
  if (computeQuestionsSignature(masterList) === computeQuestionsSignature(slotList)) {
    return {
      hasChanges: false,
      added: [],
      removed: [],
      modified: [],
      summaryText: 'Synced with Master Paper',
    };
  }

  const slotById = new Map(slotList.map((q) => [q.id, q]));
  const masterById = new Map(masterList.map((q) => [q.id, q]));

  const added: Question[] = [];
  const modified: Array<{ index: number; masterQ: Question; slotQ: Question }> = [];
  const removed: Question[] = [];

  masterList.forEach((mq, idx) => {
    const sq = slotById.get(mq.id);
    if (!sq) {
      added.push(mq);
    } else if (computeQuestionsSignature([mq]) !== computeQuestionsSignature([sq])) {
      modified.push({ index: idx, masterQ: mq, slotQ: sq });
    }
  });

  for (const sq of slotList) {
    if (!masterById.has(sq.id)) {
      removed.push(sq);
    }
  }

  const parts: string[] = [];
  if (added.length > 0) parts.push(`${added.length} added`);
  if (modified.length > 0) parts.push(`${modified.length} updated`);
  if (removed.length > 0) parts.push(`${removed.length} removed`);
  if (parts.length === 0) parts.push('Order or formatting updated');

  return {
    hasChanges: true,
    added,
    removed,
    modified,
    summaryText: parts.join(' · '),
  };
}

function normalizeTextForMatch(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizePhoneForMatch(value: string): string {
  return value.trim().replace(/[\s\-()]/g, '').toLowerCase();
}

export function sanitizeAllowedStudents(input: unknown): AllowedStudent[] {
  if (!Array.isArray(input)) return [];
  const seenRegs = new Set<string>();
  const result: AllowedStudent[] = [];

  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Partial<AllowedStudent>;
    const name = String(raw.name ?? '').trim();
    const registerNumber = String(raw.registerNumber ?? '').trim();
    const email = String(raw.email ?? '').trim().toLowerCase();
    const phoneNumber = String(raw.phoneNumber ?? '').trim().replace(/\s+/g, ' ');
    const clanName = String(raw.clanName ?? '').trim().replace(/\s+/g, ' ');

    if (!name || !registerNumber || !email) continue;
    const regKey = registerNumber.toLowerCase();
    if (seenRegs.has(regKey)) continue;
    seenRegs.add(regKey);

    result.push({
      id: raw.id && typeof raw.id === 'string' ? raw.id : crypto.randomUUID(),
      name,
      registerNumber,
      email,
      phoneNumber,
      ...(clanName ? { clanName } : {}),
    });
  }

  return result;
}

async function hashStudentIdentity(
  name: string,
  registerNumber: string,
  email: string,
  phoneNumber: string
): Promise<string> {
  const canonical = [
    normalizeTextForMatch(name),
    registerNumber.trim().toLowerCase(),
    email.trim().toLowerCase(),
    normalizePhoneForMatch(phoneNumber),
  ].join('|');
  const bytes = new TextEncoder().encode(canonical);
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function toPublicExam(exam: Exam, includeRosterHashes = false): Promise<PublicExam> {
  const questions: PublicQuestion[] = exam.questions.map((q) => ({
    id: q.id,
    type: q.type,
    topic: exam.showTopicToStudent ? q.topic : undefined,
    prompt: q.prompt,
    imageUrl: q.imageUrl,
    imageName: q.imageName,
    options: q.options,
    marks: q.marks,
    negativeMarks: q.negativeMarks,
    order: q.order,
  }));

  const rosterHashes =
    includeRosterHashes && exam.allowedStudents && exam.allowedStudents.length > 0
      ? await Promise.all(
          exam.allowedStudents.map((s) =>
            hashStudentIdentity(s.name, s.registerNumber, s.email, s.phoneNumber)
          )
        )
      : undefined;

  return {
    id: exam.id,
    slug: exam.slug,
    testCode: exam.testCode,
    title: exam.title,
    subject: exam.subject,
    description: exam.description,
    instructions: exam.instructions,
    durationMinutes: exam.durationMinutes,
    passingPercentage: exam.passingPercentage,
    status: exam.status,
    distributionType: exam.distributionType === 'html' ? 'html' : 'html',
    shuffleQuestions: exam.shuffleQuestions,
    ...(typeof exam.randomQuestionLimit === 'number' && exam.randomQuestionLimit >= 1
      ? { randomQuestionLimit: Math.floor(exam.randomQuestionLimit) }
      : {}),
    randomizeOptions: exam.randomizeOptions ?? true,
    showResultToStudent: exam.showResultToStudent,
    showTopicToStudent: exam.showTopicToStudent ?? true,
    examDate: exam.examDate,
    windowStart: exam.windowStart,
    windowEnd: exam.windowEnd,
    department: exam.department,
    subSheetName: exam.subSheetName,
    spreadsheetId: exam.spreadsheetId,
    scriptUrl: exam.scriptUrl,
    requiresRosterMatch: Boolean(exam.allowedStudents && exam.allowedStudents.length > 0),
    rosterHashes,
    questions,
    totalMarks: getEffectiveExamTotalMarks(exam),
  };
}

function utf8ToBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64u: string): string {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const binary = atob(b64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export async function buildShareableExamUrl(exam: Exam): Promise<string> {
  const origin = window.location.origin;
  const baseUrl = `${origin}/exam/${encodeURIComponent(exam.slug)}`;
  if (exam.status !== 'open' || exam.questions.length === 0) {
    return baseUrl;
  }
  const publicExam = await toPublicExam(exam, true);
  const encoded = utf8ToBase64Url(JSON.stringify(publicExam));
  return `${baseUrl}#paper=${encoded}`;
}

export function parseSharedPaperFromLocation(): PublicExam | null {
  try {
    const hash = window.location.hash || '';
    const match = hash.match(/#paper=([A-Za-z0-9\-_]+)/);
    if (!match || !match[1]) return null;
    const json = base64UrlToUtf8(match[1]);
    const parsed = JSON.parse(json) as PublicExam;
    if (!parsed || !parsed.id || !parsed.slug || !Array.isArray(parsed.questions)) {
      return null;
    }
    cacheSharedPaper(parsed);
    return parsed;
  } catch {
    return null;
  }
}

export async function encodeImageFileForStaticStore(
  file: File
): Promise<{ imageUrl: string; imageName: string }> {
  const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
  if (!allowedMimes.has(file.type)) {
    throw new Error('Unsupported image format. Please use PNG, JPG, WebP, or GIF.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image exceeds 5 MB limit.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  // Preserve small GIF/PNG/JPEG directly; transcode WebP or large images to JPEG on white background
  // so both Drive Docs (DocumentApp PNG/JPEG/GIF only) and offline HTML render reliably.
  if (file.type === 'image/gif') {
    return { imageUrl: rawDataUrl, imageName: file.name };
  }
  if ((file.type === 'image/png' || file.type === 'image/jpeg') && file.size <= 180 * 1024) {
    return { imageUrl: rawDataUrl, imageName: file.name };
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image file.'));
      el.src = rawDataUrl;
    });

    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { imageUrl: rawDataUrl, imageName: file.name };
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const compressed = canvas.toDataURL('image/jpeg', 0.84);
    if (file.type === 'image/webp') {
      return {
        imageUrl: compressed,
        imageName: file.name,
      };
    }
    return {
      imageUrl: compressed.length < rawDataUrl.length ? compressed : rawDataUrl,
      imageName: file.name,
    };
  } catch {
    return { imageUrl: rawDataUrl, imageName: file.name };
  }
}

export const staticStore = {
  listAdminExams() {
    const exams = readExams().sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    const submissions = readSubmissions();

    return exams.map((ex) => {
      const exSubs = submissions.filter(
        (s) => s.examId === ex.id && isSubmissionCountedAsOfficial(s, ex)
      );
      const liveParticipants = submissions.filter((s) => s.examId === ex.id);
      const logbookAttended = Math.max(0, Number(ex.logbookAttended) || 0);
      return {
        ...ex,
        submissionCount: exSubs.length > 0 ? exSubs.length : logbookAttended,
        liveParticipantCount:
          liveParticipants.length > 0 ? liveParticipants.length : logbookAttended,
        pendingManualCount: exSubs.filter((s) => s.evaluationStatus === 'pending_manual').length,
      };
    });
  },

  createExam(data: Partial<Exam>): Exam {
    const admin = getCurrentAdmin();
    const now = new Date().toISOString();
    const title = (data.title || 'Untitled Examination').trim();
    const exams = readExams();

    const facultyId = (data.facultyId || admin?.facultyId || 'FAC01').trim() || 'FAC01';
    const department =
      (data.department || admin?.department || 'DemoDepartmentName01').trim() ||
      'DemoDepartmentName01';
    const deptConfig = getDepartmentSheetConfig(department);
    const examDate = (data.examDate || now.slice(0, 10)).trim() || now.slice(0, 10);
    const windowStart = (data.windowStart || '09:00').trim() || '09:00';
    const windowEnd = (data.windowEnd || '11:00').trim() || '11:00';
    const paperRole: 'paper' | 'slot' = data.paperRole === 'slot' ? 'slot' : 'paper';
    const slotName = typeof data.slotName === 'string' && data.slotName.trim() ? data.slotName.trim() : undefined;
    const isSessionEntity =
      paperRole === 'slot' ||
      data.sessionMode === 'live_quiz' ||
      (data.paperRole !== 'paper' &&
        Array.isArray(data.allowedStudents) &&
        data.allowedStudents.length > 0);
    const subSheetName =
      (typeof data.subSheetName === 'string' && data.subSheetName.trim()) ||
      (isSessionEntity
        ? buildSubSheetName({
            examTitle: title,
            slotName,
            examDate,
            windowStart,
            windowEnd,
            facultyId,
          })
        : undefined);

    const exam: Exam = {
      id: crypto.randomUUID(),
      slug: slugify(title),
      testCode: (data.testCode || '').trim() || generateTestCode(exams.length),
      title,
      subject: (data.subject || 'General Assessment').trim(),
      description: (data.description || '').trim(),
      instructions:
        (data.instructions || '').trim() ||
        'Read each question carefully. Your answers auto-save periodically. Click Submit when finished.',
      durationMinutes: Math.max(1, Number(data.durationMinutes) || 30),
      passingPercentage: Math.min(100, Math.max(0, Number(data.passingPercentage) ?? 40)),
      status: 'draft',
      distributionType: 'html',
      shuffleQuestions: data.shuffleQuestions ?? true,
      randomQuestionLimit:
        typeof data.randomQuestionLimit === 'number' &&
        Number.isFinite(data.randomQuestionLimit) &&
        data.randomQuestionLimit >= 1
          ? Math.floor(data.randomQuestionLimit)
          : undefined,
      randomizeOptions: data.randomizeOptions ?? true,
      showResultToStudent: data.showResultToStudent ?? true,
      showTopicToStudent: data.showTopicToStudent ?? true,
      examDate,
      windowStart,
      windowEnd,
      department,
      facultyId,
      subSheetName,
      spreadsheetId: (data.spreadsheetId || deptConfig.spreadsheetId).trim(),
      scriptUrl: (data.scriptUrl || deptConfig.scriptUrl).trim(),
      deploymentId: (data.deploymentId || deptConfig.deploymentId).trim(),
      subSheetSyncStatus: data.subSheetSyncStatus,
      subSheetSyncMessage: data.subSheetSyncMessage,
      driveFolderId: data.driveFolderId,
      driveFolderUrl: data.driveFolderUrl,
      googleDocName: data.googleDocName,
      googleDocId: data.googleDocId,
      googleDocUrl: data.googleDocUrl,
      configFileId: data.configFileId,
      logbookSyncedAt: data.logbookSyncedAt,
      allowedStudents: isSessionEntity ? sanitizeAllowedStudents(data.allowedStudents) : [],
      timeLockEnabled: isSessionEntity ? data.timeLockEnabled !== false : Boolean(data.timeLockEnabled),
      geoLockEnabled: isSessionEntity ? Boolean(data.geoLockEnabled) : false,
      geoLatitude:
        isSessionEntity && typeof data.geoLatitude === 'number' && Number.isFinite(data.geoLatitude)
          ? data.geoLatitude
          : undefined,
      geoLongitude:
        isSessionEntity && typeof data.geoLongitude === 'number' && Number.isFinite(data.geoLongitude)
          ? data.geoLongitude
          : undefined,
      geoRadiusMeters:
        typeof data.geoRadiusMeters === 'number' && Number.isFinite(data.geoRadiusMeters)
          ? Math.min(300, Math.max(100, Math.round(data.geoRadiusMeters)))
          : 200,
      passcodeLockEnabled: isSessionEntity ? Boolean(data.passcodeLockEnabled) : false,
      examPasscode:
        isSessionEntity && typeof data.examPasscode === 'string' && data.examPasscode.trim()
          ? data.examPasscode.trim()
          : undefined,
      questions: Array.isArray(data.questions) ? data.questions : [],
      totalMarks: calculateExamTotalMarks(Array.isArray(data.questions) ? data.questions : []),
      paperRole,
      sessionMode: data.sessionMode === 'live_quiz' ? 'live_quiz' : 'exam',
      parentPaperId: data.parentPaperId,
      parentPaperTestCode: data.parentPaperTestCode,
      parentPaperTitle: data.parentPaperTitle,
      slotName,
      questionsUpdatedAt: data.questionsUpdatedAt || now,
      questionsSyncedAt: data.questionsSyncedAt,
      createdByEmail: admin?.email || 'super-admin@local',
      createdByName: admin?.name || 'Super Admin',
      createdAt: now,
      updatedAt: now,
    };

    writeExams([exam, ...exams]);
    return exam;
  },

  getAdminExam(id: string): Exam {
    const exam = readExams().find((e) => e.id === id);
    if (!exam) throw new Error('Examination not found.');
    return exam;
  },

  updateExam(id: string, data: Partial<Exam>): Exam {
    const exams = readExams();
    const idx = exams.findIndex((e) => e.id === id);
    if (idx === -1) throw new Error('Examination not found.');

    const current = exams[idx];
    const nextQuestions = Array.isArray(data.questions) ? data.questions : current.questions;
    const nextTitle = typeof data.title === 'string' ? data.title.trim() || current.title : current.title;
    const nextExamDate = typeof data.examDate === 'string' ? data.examDate.trim() || current.examDate : current.examDate;
    const nextWindowStart =
      typeof data.windowStart === 'string' ? data.windowStart.trim() || current.windowStart : current.windowStart;
    const nextWindowEnd =
      typeof data.windowEnd === 'string' ? data.windowEnd.trim() || current.windowEnd : current.windowEnd;
    const nextFacultyId =
      typeof data.facultyId === 'string' ? data.facultyId.trim() || current.facultyId : current.facultyId;
    const nextDepartment =
      typeof data.department === 'string' ? data.department.trim() || current.department : current.department;

    const nextSlotName =
      data.slotName !== undefined
        ? data.slotName.trim() || undefined
        : current.slotName;
    const nextPaperRole =
      data.paperRole !== undefined ? data.paperRole : current.paperRole || 'paper';
    const nextSessionMode =
      data.sessionMode !== undefined
        ? data.sessionMode === 'live_quiz'
          ? 'live_quiz'
          : 'exam'
        : current.sessionMode || 'exam';
    const hasRosterOrSession =
      nextPaperRole === 'slot' ||
      nextSessionMode === 'live_quiz' ||
      Boolean(current.subSheetName) ||
      (Array.isArray(data.allowedStudents) ? data.allowedStudents.length > 0 : (current.allowedStudents?.length || 0) > 0);
    const scheduleChanged =
      nextTitle !== current.title ||
      nextSlotName !== current.slotName ||
      nextExamDate !== current.examDate ||
      nextWindowStart !== current.windowStart ||
      nextWindowEnd !== current.windowEnd ||
      nextFacultyId !== current.facultyId ||
      (!current.subSheetName && hasRosterOrSession);

    const nextSubSheetName =
      typeof data.subSheetName === 'string' && data.subSheetName.trim()
        ? data.subSheetName.trim()
        : 'subSheetName' in data && data.subSheetName === undefined && !hasRosterOrSession
          ? undefined
          : scheduleChanged && hasRosterOrSession
            ? buildSubSheetName({
                examTitle: nextTitle,
                slotName: nextSlotName,
                examDate: nextExamDate || new Date().toISOString().slice(0, 10),
                windowStart: nextWindowStart || '09:00',
                windowEnd: nextWindowEnd || '11:00',
                facultyId: nextFacultyId || 'FAC01',
              })
            : current.subSheetName;

    const updated: Exam = {
      ...current,
      testCode:
        typeof data.testCode === 'string' && data.testCode.trim()
          ? data.testCode.trim()
          : current.testCode || generateTestCode(idx),
      title: nextTitle,
      subject: typeof data.subject === 'string' ? data.subject.trim() : current.subject,
      description:
        typeof data.description === 'string' ? data.description.trim() : current.description,
      instructions:
        typeof data.instructions === 'string' ? data.instructions.trim() : current.instructions,
      durationMinutes:
        typeof data.durationMinutes === 'number'
          ? Math.max(1, data.durationMinutes)
          : current.durationMinutes,
      passingPercentage:
        typeof data.passingPercentage === 'number'
          ? Math.min(100, Math.max(0, data.passingPercentage))
          : current.passingPercentage,
      distributionType: 'html',
      shuffleQuestions:
        typeof data.shuffleQuestions === 'boolean'
          ? data.shuffleQuestions
          : current.shuffleQuestions,
      randomQuestionLimit:
        'randomQuestionLimit' in data
          ? typeof data.randomQuestionLimit === 'number' &&
            Number.isFinite(data.randomQuestionLimit) &&
            data.randomQuestionLimit >= 1
            ? Math.floor(data.randomQuestionLimit)
            : undefined
          : current.randomQuestionLimit,
      randomizeOptions:
        typeof data.randomizeOptions === 'boolean'
          ? data.randomizeOptions
          : current.randomizeOptions ?? true,
      showResultToStudent:
        typeof data.showResultToStudent === 'boolean'
          ? data.showResultToStudent
          : current.showResultToStudent,
      showTopicToStudent:
        typeof data.showTopicToStudent === 'boolean'
          ? data.showTopicToStudent
          : current.showTopicToStudent ?? true,
      examDate: nextExamDate,
      windowStart: nextWindowStart,
      windowEnd: nextWindowEnd,
      department: nextDepartment,
      facultyId: nextFacultyId,
      subSheetName: nextSubSheetName,
      previousSubSheetName:
        'previousSubSheetName' in data
          ? data.previousSubSheetName?.trim() || undefined
          : current.previousSubSheetName,
      subSheetDatabaseMode:
        'subSheetDatabaseMode' in data
          ? data.subSheetDatabaseMode
          : current.subSheetDatabaseMode,
      spreadsheetId:
        typeof data.spreadsheetId === 'string' ? data.spreadsheetId.trim() : current.spreadsheetId,
      scriptUrl: typeof data.scriptUrl === 'string' ? data.scriptUrl.trim() : current.scriptUrl,
      deploymentId:
        typeof data.deploymentId === 'string' ? data.deploymentId.trim() : current.deploymentId,
      subSheetSyncStatus:
        data.subSheetSyncStatus !== undefined
          ? data.subSheetSyncStatus
          : current.subSheetSyncStatus,
      subSheetSyncMessage:
        data.subSheetSyncMessage !== undefined
          ? data.subSheetSyncMessage
          : current.subSheetSyncMessage,
      driveFolderId:
        data.driveFolderId !== undefined ? data.driveFolderId : current.driveFolderId,
      driveFolderUrl:
        data.driveFolderUrl !== undefined ? data.driveFolderUrl : current.driveFolderUrl,
      googleDocName:
        data.googleDocName !== undefined ? data.googleDocName : current.googleDocName,
      googleDocId: data.googleDocId !== undefined ? data.googleDocId : current.googleDocId,
      googleDocUrl: data.googleDocUrl !== undefined ? data.googleDocUrl : current.googleDocUrl,
      configFileId: data.configFileId !== undefined ? data.configFileId : current.configFileId,
      logbookSyncedAt:
        data.logbookSyncedAt !== undefined ? data.logbookSyncedAt : current.logbookSyncedAt,
      allowedStudents:
        data.allowedStudents !== undefined
          ? sanitizeAllowedStudents(data.allowedStudents)
          : current.allowedStudents,
      timeLockEnabled:
        typeof data.timeLockEnabled === 'boolean'
          ? data.timeLockEnabled
          : current.timeLockEnabled ?? true,
      geoLockEnabled:
        typeof data.geoLockEnabled === 'boolean' ? data.geoLockEnabled : current.geoLockEnabled,
      geoLatitude:
        data.geoLatitude !== undefined
          ? typeof data.geoLatitude === 'number' && Number.isFinite(data.geoLatitude)
            ? data.geoLatitude
            : undefined
          : current.geoLatitude,
      geoLongitude:
        data.geoLongitude !== undefined
          ? typeof data.geoLongitude === 'number' && Number.isFinite(data.geoLongitude)
            ? data.geoLongitude
            : undefined
          : current.geoLongitude,
      geoRadiusMeters:
        typeof data.geoRadiusMeters === 'number' && Number.isFinite(data.geoRadiusMeters)
          ? Math.min(300, Math.max(100, Math.round(data.geoRadiusMeters)))
          : current.geoRadiusMeters ?? 200,
      passcodeLockEnabled:
        typeof data.passcodeLockEnabled === 'boolean'
          ? data.passcodeLockEnabled
          : current.passcodeLockEnabled,
      examPasscode:
        data.examPasscode !== undefined
          ? typeof data.examPasscode === 'string' && data.examPasscode.trim()
            ? data.examPasscode.trim()
            : undefined
          : current.examPasscode,
      questions: nextQuestions.map((q, qIdx) => ({ ...q, order: qIdx + 1 })),
      totalMarks: calculateExamTotalMarks(nextQuestions),
      paperRole:
        data.paperRole !== undefined ? data.paperRole : current.paperRole || 'paper',
      sessionMode:
        data.sessionMode !== undefined
          ? data.sessionMode === 'live_quiz'
            ? 'live_quiz'
            : 'exam'
          : current.sessionMode || 'exam',
      parentPaperId:
        data.parentPaperId !== undefined ? data.parentPaperId : current.parentPaperId,
      parentPaperTestCode:
        data.parentPaperTestCode !== undefined
          ? data.parentPaperTestCode
          : current.parentPaperTestCode,
      parentPaperTitle:
        data.parentPaperTitle !== undefined
          ? data.parentPaperTitle
          : current.parentPaperTitle,
      slotName: nextSlotName,
      questionsUpdatedAt:
        computeQuestionsSignature(nextQuestions) !== computeQuestionsSignature(current.questions)
          ? new Date().toISOString()
          : data.questionsUpdatedAt !== undefined
            ? data.questionsUpdatedAt
            : current.questionsUpdatedAt,
      questionsSyncedAt:
        data.questionsSyncedAt !== undefined
          ? data.questionsSyncedAt
          : current.questionsSyncedAt,
      updatedAt: new Date().toISOString(),
    };

    if (
      data.subSheetDatabaseMode === 'create_new_sheet' &&
      current.subSheetName &&
      nextSubSheetName &&
      current.subSheetName.trim().toLowerCase() !== nextSubSheetName.trim().toLowerCase()
    ) {
      const remainingSubs = readSubmissions().filter((s) => s.examId !== id);
      writeSubmissions(remainingSubs);
    }

    exams[idx] = updated;
    writeExams(exams);
    return updated;
  },

  createSlotFromPaper(
    paperId: string,
    slotConfig: {
      slotName: string;
      sessionName?: string;
      sessionMode?: SessionMode;
      testCode?: string;
      examDate?: string;
      windowStart?: string;
      windowEnd?: string;
      durationMinutes?: number;
      passingPercentage?: number;
      shuffleQuestions?: boolean;
      randomizeOptions?: boolean;
      randomQuestionLimit?: number;
      showResultToStudent?: boolean;
      showTopicToStudent?: boolean;
      instructions?: string;
      timeLockEnabled?: boolean;
      geoLockEnabled?: boolean;
      geoLatitude?: number;
      geoLongitude?: number;
      geoRadiusMeters?: number;
      passcodeLockEnabled?: boolean;
      examPasscode?: string;
      allowedStudents?: AllowedStudent[];
      copyPaperRoster?: boolean;
      department?: string;
      facultyId?: string;
      facultyName?: string;
      customSubSheetName?: string;
    }
  ): Exam {
    const exams = readExams();
    const paper = exams.find((e) => e.id === paperId);
    if (!paper) throw new Error('Master Exam Paper not found.');

    const cleanSlotName = slotConfig.slotName.trim();
    if (!cleanSlotName) throw new Error('Slot Name is required.');

    const admin = getCurrentAdmin();
    const now = new Date().toISOString();
    const examDate = (slotConfig.examDate || paper.examDate || now.slice(0, 10)).trim();
    const windowStart = (slotConfig.windowStart || paper.windowStart || '09:00').trim();
    const windowEnd = (slotConfig.windowEnd || paper.windowEnd || '11:00').trim();
    const facultyId = (slotConfig.facultyId || paper.facultyId || admin?.facultyId || 'FAC01').trim();
    const facultyName = (
      slotConfig.facultyName ||
      admin?.name ||
      paper.createdByName ||
      facultyId
    ).trim();
    const department = (slotConfig.department || paper.department || 'DemoDepartmentName01').trim();
    const deptConfig = getDepartmentSheetConfig(department);

    const defaultSessionName = buildDefaultSessionName({
      facultyName,
      facultyId,
      paperName: paper.title,
      slotName: cleanSlotName,
      examDate,
      windowStart,
      windowEnd,
    });
    const slotTitle = (slotConfig.sessionName || '').trim() || defaultSessionName;
    const subSheetName =
      (slotConfig.customSubSheetName || '').trim() ||
      buildSubSheetName({
        examTitle: slotTitle,
        slotName: cleanSlotName,
        examDate,
        windowStart,
        windowEnd,
        facultyId,
      });

    const clonedQuestions = cloneQuestionsForSlot(paper.questions);
    const resolvedRandomLimit =
      typeof slotConfig.randomQuestionLimit === 'number' &&
      Number.isFinite(slotConfig.randomQuestionLimit) &&
      slotConfig.randomQuestionLimit >= 1
        ? Math.floor(slotConfig.randomQuestionLimit)
        : undefined;

    const roster = slotConfig.copyPaperRoster
      ? sanitizeAllowedStudents(paper.allowedStudents || [])
      : sanitizeAllowedStudents(slotConfig.allowedStudents || []);

    const geoLockEnabled =
      slotConfig.geoLockEnabled !== undefined
        ? Boolean(slotConfig.geoLockEnabled)
        : Boolean(paper.geoLockEnabled);
    const passcodeLockEnabled =
      slotConfig.passcodeLockEnabled !== undefined
        ? Boolean(slotConfig.passcodeLockEnabled)
        : Boolean(paper.passcodeLockEnabled);

    const slotExam: Exam = {
      id: crypto.randomUUID(),
      slug: slugify(`${paper.title}-${cleanSlotName}-${Date.now().toString().slice(-4)}`),
      testCode: (slotConfig.testCode || '').trim() || generateTestCode(exams.length),
      title: slotTitle,
      subject: paper.subject,
      description: paper.description,
      instructions:
        typeof slotConfig.instructions === 'string' && slotConfig.instructions.trim()
          ? slotConfig.instructions.trim()
          : paper.instructions,
      durationMinutes: Math.max(1, Number(slotConfig.durationMinutes) || paper.durationMinutes || 30),
      passingPercentage:
        typeof slotConfig.passingPercentage === 'number'
          ? Math.min(100, Math.max(0, slotConfig.passingPercentage))
          : paper.passingPercentage,
      status: clonedQuestions.length > 0 ? 'open' : 'draft',
      distributionType: 'html',
      shuffleQuestions: resolvedRandomLimit
        ? true
        : slotConfig.shuffleQuestions !== undefined
          ? slotConfig.shuffleQuestions
          : paper.shuffleQuestions,
      randomQuestionLimit: resolvedRandomLimit,
      randomizeOptions:
        slotConfig.randomizeOptions !== undefined
          ? slotConfig.randomizeOptions
          : paper.randomizeOptions ?? true,
      showResultToStudent:
        slotConfig.showResultToStudent !== undefined
          ? slotConfig.showResultToStudent
          : paper.showResultToStudent,
      showTopicToStudent:
        slotConfig.showTopicToStudent !== undefined
          ? slotConfig.showTopicToStudent
          : paper.showTopicToStudent ?? true,
      examDate,
      windowStart,
      windowEnd,
      department,
      facultyId,
      subSheetName,
      spreadsheetId: (paper.spreadsheetId || deptConfig.spreadsheetId).trim(),
      scriptUrl: (paper.scriptUrl || deptConfig.scriptUrl).trim(),
      deploymentId: (paper.deploymentId || deptConfig.deploymentId).trim(),
      allowedStudents: roster,
      timeLockEnabled:
        slotConfig.timeLockEnabled !== undefined
          ? slotConfig.timeLockEnabled
          : paper.timeLockEnabled !== false,
      geoLockEnabled,
      geoLatitude: geoLockEnabled ? (slotConfig.geoLatitude ?? paper.geoLatitude) : undefined,
      geoLongitude: geoLockEnabled ? (slotConfig.geoLongitude ?? paper.geoLongitude) : undefined,
      geoRadiusMeters: geoLockEnabled
        ? slotConfig.geoRadiusMeters ?? paper.geoRadiusMeters ?? 200
        : 200,
      passcodeLockEnabled,
      examPasscode: passcodeLockEnabled
        ? (slotConfig.examPasscode || paper.examPasscode || '').trim() || undefined
        : undefined,
      questions: clonedQuestions,
      totalMarks: calculateExamTotalMarks(clonedQuestions),
      paperRole: 'slot',
      sessionMode: slotConfig.sessionMode === 'live_quiz' ? 'live_quiz' : 'exam',
      parentPaperId: paper.id,
      parentPaperTestCode: paper.testCode,
      parentPaperTitle: paper.title,
      slotName: cleanSlotName,
      questionsUpdatedAt: now,
      questionsSyncedAt: paper.questionsUpdatedAt || paper.updatedAt || now,
      createdByEmail: admin?.email || paper.createdByEmail || 'super-admin@local',
      createdByName: admin?.name || paper.createdByName || 'Super Admin',
      createdAt: now,
      updatedAt: now,
      ...(clonedQuestions.length > 0 ? { publishedAt: now } : {}),
    };

    writeExams([slotExam, ...exams]);
    return slotExam;
  },

  createLiveQuizFromPaper(
    sourceId: string,
    quizConfig: {
      quizName: string;
      sessionName?: string;
      testCode?: string;
      examDate?: string;
      windowStart?: string;
      windowEnd?: string;
      durationMinutes?: number;
      passingPercentage?: number;
      randomQuestionLimit?: number;
      timeLockEnabled?: boolean;
      geoLockEnabled?: boolean;
      geoLatitude?: number;
      geoLongitude?: number;
      geoRadiusMeters?: number;
      passcodeLockEnabled?: boolean;
      examPasscode?: string;
      allowedStudents?: AllowedStudent[];
      copySourceRoster?: boolean;
      department?: string;
      facultyId?: string;
      facultyName?: string;
      customSubSheetName?: string;
    }
  ): Exam {
    const exams = readExams();
    const source = exams.find((e) => e.id === sourceId);
    if (!source) throw new Error('Source Exam Paper or Session not found.');

    const cleanQuizName = quizConfig.quizName.trim();
    if (!cleanQuizName) throw new Error('Live Quiz session name is required.');

    const admin = getCurrentAdmin();
    const now = new Date().toISOString();
    const examDate = (quizConfig.examDate || source.examDate || now.slice(0, 10)).trim();
    const windowStart = (quizConfig.windowStart || source.windowStart || '09:00').trim();
    const windowEnd = (quizConfig.windowEnd || source.windowEnd || '11:00').trim();
    const facultyId = (quizConfig.facultyId || source.facultyId || admin?.facultyId || 'FAC01').trim();
    const facultyName = (
      quizConfig.facultyName ||
      admin?.name ||
      source.createdByName ||
      facultyId
    ).trim();
    const department = (quizConfig.department || source.department || 'DemoDepartmentName01').trim();
    const deptConfig = getDepartmentSheetConfig(department);

    const masterRootId =
      source.paperRole === 'slot' && source.parentPaperId ? source.parentPaperId : source.id;
    const masterRootCode =
      source.paperRole === 'slot' && source.parentPaperTestCode
        ? source.parentPaperTestCode
        : source.testCode;
    const masterRootTitle =
      source.paperRole === 'slot' && source.parentPaperTitle
        ? source.parentPaperTitle
        : source.title;

    const defaultQuizSessionName = buildDefaultSessionName({
      facultyName,
      facultyId,
      paperName: masterRootTitle,
      slotName: cleanQuizName,
      examDate,
      windowStart,
      windowEnd,
    });
    const quizTitle = (quizConfig.sessionName || '').trim() || defaultQuizSessionName;
    const subSheetName =
      (quizConfig.customSubSheetName || '').trim() ||
      buildSubSheetName({
        examTitle: quizTitle,
        slotName: cleanQuizName,
        examDate,
        windowStart,
        windowEnd,
        facultyId,
      });

    const clonedQuestions = cloneQuestionsForSlot(source.questions);
    const resolvedRandomLimit =
      typeof quizConfig.randomQuestionLimit === 'number' &&
      Number.isFinite(quizConfig.randomQuestionLimit) &&
      quizConfig.randomQuestionLimit >= 1
        ? Math.floor(quizConfig.randomQuestionLimit)
        : source.randomQuestionLimit;

    const roster = quizConfig.copySourceRoster !== false
      ? sanitizeAllowedStudents(
          quizConfig.allowedStudents !== undefined
            ? quizConfig.allowedStudents
            : source.allowedStudents || []
        )
      : sanitizeAllowedStudents(quizConfig.allowedStudents || []);

    const geoLockEnabled =
      quizConfig.geoLockEnabled !== undefined
        ? quizConfig.geoLockEnabled
        : Boolean(source.geoLockEnabled);
    const passcodeLockEnabled =
      quizConfig.passcodeLockEnabled !== undefined
        ? quizConfig.passcodeLockEnabled
        : Boolean(source.passcodeLockEnabled);

    const liveQuizExam: Exam = {
      id: crypto.randomUUID(),
      slug: slugify(`${masterRootTitle}-${cleanQuizName}-live`),
      testCode: (quizConfig.testCode || '').trim() || generateTestCode(exams.length),
      title: quizTitle,
      subject: source.subject,
      description: source.description,
      instructions: source.instructions,
      durationMinutes: Math.max(1, Number(quizConfig.durationMinutes) || source.durationMinutes || 30),
      passingPercentage:
        typeof quizConfig.passingPercentage === 'number'
          ? Math.min(100, Math.max(0, quizConfig.passingPercentage))
          : source.passingPercentage,
      status: clonedQuestions.length > 0 ? 'open' : 'draft',
      distributionType: 'html',
      shuffleQuestions: resolvedRandomLimit ? true : source.shuffleQuestions,
      randomQuestionLimit: resolvedRandomLimit,
      randomizeOptions: source.randomizeOptions ?? true,
      showResultToStudent: source.showResultToStudent,
      showTopicToStudent: source.showTopicToStudent ?? true,
      examDate,
      windowStart,
      windowEnd,
      department,
      facultyId,
      subSheetName,
      spreadsheetId: (source.spreadsheetId || deptConfig.spreadsheetId).trim(),
      scriptUrl: (source.scriptUrl || deptConfig.scriptUrl).trim(),
      deploymentId: (source.deploymentId || deptConfig.deploymentId).trim(),
      allowedStudents: roster,
      timeLockEnabled:
        quizConfig.timeLockEnabled !== undefined
          ? quizConfig.timeLockEnabled
          : source.timeLockEnabled !== false,
      geoLockEnabled,
      geoLatitude: geoLockEnabled ? (quizConfig.geoLatitude ?? source.geoLatitude) : undefined,
      geoLongitude: geoLockEnabled ? (quizConfig.geoLongitude ?? source.geoLongitude) : undefined,
      geoRadiusMeters: geoLockEnabled
        ? quizConfig.geoRadiusMeters ?? source.geoRadiusMeters ?? 200
        : 200,
      passcodeLockEnabled,
      examPasscode: passcodeLockEnabled
        ? quizConfig.examPasscode ?? source.examPasscode
        : undefined,
      questions: clonedQuestions,
      totalMarks: calculateExamTotalMarks(clonedQuestions),
      paperRole: 'slot',
      sessionMode: 'live_quiz',
      parentPaperId: masterRootId,
      parentPaperTestCode: masterRootCode,
      parentPaperTitle: masterRootTitle,
      slotName: cleanQuizName,
      questionsUpdatedAt: now,
      questionsSyncedAt: source.questionsUpdatedAt || source.updatedAt || now,
      createdByEmail: admin?.email || source.createdByEmail || 'super-admin@local',
      createdByName: admin?.name || source.createdByName || 'Super Admin',
      createdAt: now,
      updatedAt: now,
      ...(clonedQuestions.length > 0 ? { publishedAt: now } : {}),
    };

    writeExams([liveQuizExam, ...exams]);
    return liveQuizExam;
  },

  syncSlotFromMaster(slotId: string): Exam {
    const exams = readExams();
    const slotIdx = exams.findIndex((e) => e.id === slotId);
    if (slotIdx === -1) throw new Error('Exam Slot not found.');

    const slot = exams[slotIdx];
    const master =
      exams.find((e) => slot.parentPaperId && e.id === slot.parentPaperId) ||
      exams.find(
        (e) =>
          e.paperRole !== 'slot' &&
          slot.parentPaperTestCode &&
          (e.testCode || '').trim().toLowerCase() ===
            slot.parentPaperTestCode.trim().toLowerCase()
      );
    if (!master) {
      throw new Error('Master Exam Paper could not be found in this browser.');
    }

    const now = new Date().toISOString();
    const syncedQuestions = cloneQuestionsForSlot(master.questions);
    const updatedSlot: Exam = {
      ...slot,
      parentPaperId: master.id,
      parentPaperTestCode: master.testCode || slot.parentPaperTestCode,
      parentPaperTitle: master.title || slot.parentPaperTitle,
      questions: syncedQuestions,
      totalMarks: calculateExamTotalMarks(syncedQuestions),
      questionsSyncedAt: master.questionsUpdatedAt || master.updatedAt || now,
      questionsUpdatedAt: now,
      updatedAt: now,
    };

    exams[slotIdx] = updatedSlot;
    writeExams(exams);
    return updatedSlot;
  },

  updateExamStatus(id: string, status: ExamStatus): Exam {
    const exams = readExams();
    const idx = exams.findIndex((e) => e.id === id);
    if (idx === -1) throw new Error('Examination not found.');

    if (status === 'open' && exams[idx].questions.length === 0) {
      throw new Error('Add at least one question before opening the examination for students.');
    }

    const now = new Date().toISOString();
    exams[idx] = {
      ...exams[idx],
      status,
      publishedAt: status === 'open' ? exams[idx].publishedAt || now : exams[idx].publishedAt,
      updatedAt: now,
    };
    writeExams(exams);
    return exams[idx];
  },

  deleteExam(
    id: string,
    options?: { deleteChildSlots?: boolean }
  ): { deletedExams: Exam[]; detachedSlots: number } {
    const currentExams = readExams();
    const target = currentExams.find((e) => e.id === id);
    if (!target) {
      return { deletedExams: [], detachedSlots: 0 };
    }

    const targetCode = (target.testCode || '').trim().toLowerCase();
    const isChildSlot = (e: Exam) =>
      target.paperRole !== 'slot' &&
      e.id !== target.id &&
      e.paperRole === 'slot' &&
      (e.parentPaperId === target.id ||
        (Boolean(targetCode) &&
          (e.parentPaperTestCode || '').trim().toLowerCase() === targetCode));

    const childSlots = currentExams.filter(isChildSlot);
    const deleteChildSlots = Boolean(options?.deleteChildSlots);
    const deletedIds = new Set<string>([target.id]);
    const deletedExams: Exam[] = [target];

    if (deleteChildSlots) {
      for (const sl of childSlots) {
        deletedIds.add(sl.id);
        deletedExams.push(sl);
      }
    }

    let detachedSlots = 0;
    const nextExams = currentExams
      .filter((e) => !deletedIds.has(e.id))
      .map((e) => {
        if (!deleteChildSlots && isChildSlot(e)) {
          detachedSlots += 1;
          return {
            ...e,
            parentPaperId: undefined,
            updatedAt: new Date().toISOString(),
          };
        }
        return e;
      });

    const deletedSlugs = new Set(deletedExams.map((e) => e.slug));
    const submissions = readSubmissions().filter((s) => !deletedIds.has(s.examId));
    writeExams(nextExams);
    writeSubmissions(submissions);

    try {
      const cache = readSharedPaperCache();
      let cacheChanged = false;
      for (const [slugKey, cachedPaper] of Object.entries(cache)) {
        if (deletedSlugs.has(slugKey) || (cachedPaper && deletedIds.has(cachedPaper.id))) {
          delete cache[slugKey];
          cacheChanged = true;
        }
      }
      if (cacheChanged) {
        localStorage.setItem(SHARED_PAPER_CACHE_KEY, JSON.stringify(cache));
      }
    } catch {
      // ignore cache cleanup error
    }

    return { deletedExams, detachedSlots };
  },

  getExamResults(examId: string) {
    const exam = this.getAdminExam(examId);
    const submissions = readSubmissions()
      .filter((s) => s.examId === examId && isSubmissionCountedAsOfficial(s, exam))
      .sort(
        (a, b) =>
          new Date(b.submittedAt || b.lastSyncedAt || b.startedAt).getTime() -
          new Date(a.submittedAt || a.lastSyncedAt || a.startedAt).getTime()
      );
    const statistics = computeExamStatistics(exam, submissions);
    return { exam, submissions, statistics };
  },

  getLiveQuizParticipants(examId: string) {
    const exam = this.getAdminExam(examId);
    const rosterClanByReg = new Map<string, string>();
    const rosterClanByEmail = new Map<string, string>();
    for (const st of exam.allowedStudents || []) {
      if (!st.clanName?.trim()) continue;
      if (st.registerNumber) rosterClanByReg.set(st.registerNumber.trim().toLowerCase(), st.clanName.trim());
      if (st.email) rosterClanByEmail.set(st.email.trim().toLowerCase(), st.clanName.trim());
    }
    const participants = readSubmissions()
      .filter((s) => s.examId === examId)
      .map((s) => {
        const clan =
          (s.clanName || '').trim() ||
          rosterClanByReg.get(s.registerNumber.trim().toLowerCase()) ||
          (s.studentEmail ? rosterClanByEmail.get(s.studentEmail.trim().toLowerCase()) : '') ||
          '';
        return clan && clan !== s.clanName ? { ...s, clanName: clan } : s;
      })
      .sort((a, b) => {
        if (b.totalMarksObtained !== a.totalMarksObtained) {
          return b.totalMarksObtained - a.totalMarksObtained;
        }
        return (a.totalTimeSpentSeconds || 0) - (b.totalTimeSpentSeconds || 0);
      });
    return { exam, participants };
  },

  evaluateSubmission(
    submissionId: string,
    grades: Record<string, { marksAwarded: number; evaluatorNote?: string }>
  ) {
    const submissions = readSubmissions();
    const idx = submissions.findIndex((s) => s.id === submissionId);
    if (idx === -1) throw new Error('Submission not found.');

    const exam = this.getAdminExam(submissions[idx].examId);
    const updatedSub = applyManualGradesToSubmission(exam, submissions[idx], grades);
    submissions[idx] = updatedSub;
    writeSubmissions(submissions);

    const submittedForExam = submissions.filter(
      (s) => s.examId === exam.id && isSubmissionCountedAsOfficial(s, exam)
    );
    const statistics = computeExamStatistics(exam, submittedForExam);
    return { submission: updatedSub, statistics };
  },

  importRemoteSubmission(examId: string, rawPayload: unknown) {
    const exam = this.getAdminExam(examId);
    if (!rawPayload || typeof rawPayload !== 'object') {
      throw new Error('Invalid submission receipt file.');
    }
    const candidate = ((rawPayload as { submission?: Submission }).submission ||
      rawPayload) as Partial<Submission>;

    if (
      !candidate.studentName ||
      !candidate.registerNumber ||
      !candidate.answers ||
      typeof candidate.answers !== 'object'
    ) {
      throw new Error('This file does not look like a valid Talent-IQ submission receipt.');
    }

    if (candidate.examId && candidate.examId !== exam.id) {
      throw new Error(
        'This submission belongs to a different examination and cannot be imported here.'
      );
    }

    const submissions = readSubmissions();
    const regLower = candidate.registerNumber.trim().toLowerCase();
    const existingIdx = submissions.findIndex(
      (s) => s.examId === exam.id && s.registerNumber.trim().toLowerCase() === regLower
    );

    const baseSub: Submission = {
      id: candidate.id || crypto.randomUUID(),
      examId: exam.id,
      studentName: candidate.studentName.trim(),
      registerNumber: candidate.registerNumber.trim(),
      studentEmail: candidate.studentEmail?.trim(),
      studentPhone: candidate.studentPhone?.trim(),
      status: 'submitted',
      evaluationStatus: 'auto_graded',
      startedAt: candidate.startedAt || new Date().toISOString(),
      submittedAt: candidate.submittedAt || new Date().toISOString(),
      totalTimeSpentSeconds: Number(candidate.totalTimeSpentSeconds) || 0,
      answers: candidate.answers as Record<string, QuestionResponseRecord>,
      totalMarksObtained: 0,
      maxMarks: exam.totalMarks,
      percentage: 0,
      passed: false,
      source: 'remote_import',
    };

    const evaluated = evaluateSubmissionAgainstExam(exam, baseSub);

    if (existingIdx >= 0) {
      submissions[existingIdx] = evaluated;
    } else {
      submissions.push(evaluated);
    }
    writeSubmissions(submissions);

    const submittedForExam = submissions.filter(
      (s) => s.examId === exam.id && isSubmissionCountedAsOfficial(s, exam)
    );
    const statistics = computeExamStatistics(exam, submittedForExam);
    return { submission: evaluated, statistics };
  },

  getPublicOverview() {
    const exams = readExams();
    const submissions = readSubmissions();
    const slotParentIds = new Set(
      exams
        .filter((e) => e.paperRole === 'slot' && e.parentPaperId)
        .map((e) => e.parentPaperId as string)
    );
    const slotParentCodes = new Set(
      exams
        .filter((e) => e.paperRole === 'slot' && e.parentPaperTestCode)
        .map((e) => (e.parentPaperTestCode as string).trim().toLowerCase())
    );

    const mapOverviewItem = (e: Exam) => {
      const effectiveQCount =
        typeof e.randomQuestionLimit === 'number' &&
        e.randomQuestionLimit >= 1 &&
        e.randomQuestionLimit < e.questions.length
          ? Math.floor(e.randomQuestionLimit)
          : e.questions.length;
      return {
        id: e.id,
        slug: e.slug,
        testCode: e.testCode,
        title: e.title,
        subject: e.subject,
        description: e.description,
        durationMinutes: e.durationMinutes,
        totalMarks: getEffectiveExamTotalMarks(e),
        questionCount: effectiveQCount,
        paperRole: (e.paperRole === 'slot' ? 'slot' : 'paper') as 'paper' | 'slot',
        slotName: e.slotName,
        parentPaperTitle: e.parentPaperTitle,
        examDate: e.examDate,
        scheduleWindow:
          e.windowStart && e.windowEnd ? `${e.windowStart} - ${e.windowEnd}` : undefined,
      };
    };

    const examPapers = exams
      .filter((e) => e.paperRole !== 'slot')
      .map(mapOverviewItem);

    const examSessions = exams
      .filter((e) => {
        if (e.paperRole === 'slot') return e.status === 'open';
        const hasSlots =
          slotParentIds.has(e.id) ||
          Boolean(e.testCode && slotParentCodes.has(e.testCode.trim().toLowerCase()));
        return !hasSlots && e.status === 'open';
      })
      .map(mapOverviewItem);

    const openExams = examSessions;

    const examById = new Map(exams.map((e) => [e.id, e]));
    return {
      openExams,
      examPapers,
      examSessions,
      stats: {
        totalExams: exams.length,
        openExamCount: openExams.length,
        totalSubmissions: submissions.filter((s) =>
          isSubmissionCountedAsOfficial(s, examById.get(s.examId))
        ).length,
        totalPapers: examPapers.length,
        totalSessions: exams.filter((e) => e.paperRole === 'slot').length || examSessions.length,
      },
    };
  },

  async resolvePublicExamBySlug(slug: string): Promise<PublicExam> {
    // 1. Check URL hash (#paper=...) first for portable static cross-device links
    const hashPaper = parseSharedPaperFromLocation();
    if (hashPaper && hashPaper.slug === slug) {
      return hashPaper;
    }

    // 2. Check local exams created in this browser
    const localExam = readExams().find((e) => e.slug === slug);
    if (localExam) {
      return toPublicExam(localExam, true);
    }

    // 3. Check cached shared papers from previous hash visits
    const cached = readSharedPaperCache()[slug];
    if (cached) {
      return cached;
    }

    throw new Error(
      'Examination not found in this browser. Ask your instructor for the full share link or import the exam file.'
    );
  },

  async startStudentAttempt(
    slug: string,
    studentName: string,
    registerNumber: string,
    studentEmail?: string,
    studentPhone?: string
  ): Promise<{ submission: Submission; resumed: boolean }> {
    const publicExam = await this.resolvePublicExamBySlug(slug);
    if (publicExam.status !== 'open') {
      throw new Error('This examination is not currently open.');
    }

    const cleanName = studentName.trim();
    const cleanReg = registerNumber.trim();
    const cleanEmail = (studentEmail || '').trim().toLowerCase();
    const cleanPhone = (studentPhone || '').trim();

    if (!cleanName || !cleanReg) {
      throw new Error('Full Name and Register Number are required.');
    }

    // Roster verification (checks local authoritative roster OR SHA-256 hashes inside portable static link)
    const localExam = readExams().find((e) => e.id === publicExam.id);
    if (localExam?.allowedStudents && localExam.allowedStudents.length > 0) {
      if (!cleanEmail) {
        throw new Error(
          'Full Name, Register Number, and Email are required to verify your eligibility.'
        );
      }
      const matched = localExam.allowedStudents.find(
        (s) =>
          normalizeTextForMatch(s.name) === normalizeTextForMatch(cleanName) &&
          s.registerNumber.trim().toLowerCase() === cleanReg.toLowerCase() &&
          s.email.trim().toLowerCase() === cleanEmail &&
          (!s.phoneNumber.trim() ||
            normalizePhoneForMatch(s.phoneNumber) === normalizePhoneForMatch(cleanPhone))
      );
      if (!matched) {
        throw new Error(
          'Your Name, Register Number, Email, or Phone Number does not match the authorized student roster for this examination.'
        );
      }
    } else if (publicExam.requiresRosterMatch && publicExam.rosterHashes?.length) {
      if (!cleanEmail) {
        throw new Error(
          'Full Name, Register Number, and Email are required to verify your eligibility.'
        );
      }
      const candidateHash = await hashStudentIdentity(cleanName, cleanReg, cleanEmail, cleanPhone);
      if (!publicExam.rosterHashes.includes(candidateHash)) {
        throw new Error(
          'Your Name, Register Number, Email, or Phone Number does not match the authorized student roster for this examination.'
        );
      }
    }

    const submissions = readSubmissions();
    const regLower = cleanReg.toLowerCase();
    const existing = submissions.find(
      (s) => s.examId === publicExam.id && s.registerNumber.trim().toLowerCase() === regLower
    );

    if (existing) {
      if (existing.status === 'submitted') {
        throw new Error(
          `Register Number "${cleanReg}" has already submitted this examination.`
        );
      }
      return { submission: existing, resumed: true };
    }

    let servedQuestions = publicExam.questions;
    if (
      typeof publicExam.randomQuestionLimit === 'number' &&
      publicExam.randomQuestionLimit >= 1 &&
      publicExam.randomQuestionLimit < publicExam.questions.length
    ) {
      const copy = [...publicExam.questions];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      servedQuestions = copy.slice(0, Math.floor(publicExam.randomQuestionLimit));
    }

    const initialAnswers: Record<string, QuestionResponseRecord> = {};
    let attemptMaxMarks = 0;
    for (const q of servedQuestions) {
      attemptMaxMarks += Number(q.marks) || 0;
      initialAnswers[q.id] = {
        questionId: q.id,
        selectedOptionIds: [],
        textAnswer: '',
        timeSpentSeconds: 0,
        flagged: false,
        marksAwarded: null,
        isCorrect: null,
        evaluationState: 'unanswered',
      };
    }

    const submission: Submission = {
      id: crypto.randomUUID(),
      examId: publicExam.id,
      studentName: cleanName,
      registerNumber: cleanReg,
      studentEmail: cleanEmail || undefined,
      studentPhone: cleanPhone || undefined,
      status: 'in_progress',
      evaluationStatus: 'auto_graded',
      startedAt: new Date().toISOString(),
      totalTimeSpentSeconds: 0,
      answers: initialAnswers,
      totalMarksObtained: 0,
      maxMarks: attemptMaxMarks > 0 ? attemptMaxMarks : publicExam.totalMarks,
      percentage: 0,
      passed: false,
      source: 'local',
    };

    writeSubmissions([...submissions, submission]);
    return { submission, resumed: false };
  },

  getSubmissionById(submissionId: string): Submission {
    const sub = readSubmissions().find((s) => s.id === submissionId);
    if (!sub) throw new Error('Submission session not found.');
    return sub;
  },

  autosaveSubmission(
    submissionId: string,
    answers: Record<
      string,
      {
        selectedOptionIds?: string[];
        textAnswer?: string;
        timeSpentSeconds?: number;
        flagged?: boolean;
      }
    >
  ): { ok: boolean; savedAt: string } {
    const submissions = readSubmissions();
    const idx = submissions.findIndex((s) => s.id === submissionId);
    if (idx === -1) throw new Error('Submission not found.');
    const current = submissions[idx];
    if (current.status === 'submitted') {
      return { ok: true, savedAt: current.submittedAt || new Date().toISOString() };
    }

    const merged: Record<string, QuestionResponseRecord> = { ...current.answers };
    for (const [qId, incoming] of Object.entries(answers || {})) {
      const prev = merged[qId];
      merged[qId] = {
        questionId: qId,
        selectedOptionIds: Array.isArray(incoming.selectedOptionIds)
          ? incoming.selectedOptionIds
          : prev?.selectedOptionIds || [],
        textAnswer:
          typeof incoming.textAnswer === 'string'
            ? incoming.textAnswer
            : prev?.textAnswer || '',
        timeSpentSeconds: Math.max(
          prev?.timeSpentSeconds || 0,
          Number(incoming.timeSpentSeconds) || 0
        ),
        flagged:
          typeof incoming.flagged === 'boolean' ? incoming.flagged : Boolean(prev?.flagged),
        marksAwarded: prev?.marksAwarded ?? null,
        isCorrect: prev?.isCorrect ?? null,
        evaluationState: prev?.evaluationState || 'unanswered',
      };
    }

    const totalTime = Object.values(merged).reduce(
      (sum, rec) => sum + (rec.timeSpentSeconds || 0),
      0
    );

    submissions[idx] = {
      ...current,
      answers: merged,
      totalTimeSpentSeconds: totalTime,
    };
    writeSubmissions(submissions);
    return { ok: true, savedAt: new Date().toISOString() };
  },

  submitStudentAttempt(
    submissionId: string,
    answers: Record<
      string,
      {
        selectedOptionIds?: string[];
        textAnswer?: string;
        timeSpentSeconds?: number;
        flagged?: boolean;
      }
    >
  ) {
    this.autosaveSubmission(submissionId, answers);
    const submissions = readSubmissions();
    const idx = submissions.findIndex((s) => s.id === submissionId);
    if (idx === -1) throw new Error('Submission not found.');

    const current = submissions[idx];
    const now = new Date().toISOString();
    const localExam = readExams().find((e) => e.id === current.examId);
    const sharedPaper = Object.values(readSharedPaperCache()).find(
      (p) => p.id === current.examId
    );

    let finalized: Submission = {
      ...current,
      status: 'submitted',
      submittedAt: now,
    };

    const showResultToStudent = localExam
      ? localExam.showResultToStudent
      : sharedPaper
        ? sharedPaper.showResultToStudent
        : false;

    const answeredKeysCount = Object.keys(finalized.answers).length;
    const totalQuestionsCount =
      answeredKeysCount > 0
        ? answeredKeysCount
        : localExam
          ? typeof localExam.randomQuestionLimit === 'number' &&
            localExam.randomQuestionLimit >= 1 &&
            localExam.randomQuestionLimit < localExam.questions.length
            ? Math.floor(localExam.randomQuestionLimit)
            : localExam.questions.length
          : sharedPaper
            ? typeof sharedPaper.randomQuestionLimit === 'number' &&
              sharedPaper.randomQuestionLimit >= 1 &&
              sharedPaper.randomQuestionLimit < sharedPaper.questions.length
              ? Math.floor(sharedPaper.randomQuestionLimit)
              : sharedPaper.questions.length
            : 0;

    if (localExam) {
      finalized = evaluateSubmissionAgainstExam(localExam, finalized);
    } else {
      // Remote cross-device attempt (no answer key in student browser): mark as pending instructor evaluation
      const totalTime = Object.values(finalized.answers).reduce(
        (sum, rec) => sum + (rec.timeSpentSeconds || 0),
        0
      );
      finalized = {
        ...finalized,
        totalTimeSpentSeconds: totalTime,
        evaluationStatus: 'pending_manual',
      };
    }

    submissions[idx] = finalized;
    writeSubmissions(submissions);

    const answeredCount = Object.values(finalized.answers).filter(
      (rec) => (rec.selectedOptionIds?.length || 0) > 0 || Boolean(rec.textAnswer?.trim())
    ).length;

    return {
      submission: {
        id: finalized.id,
        examId: finalized.examId,
        studentName: finalized.studentName,
        registerNumber: finalized.registerNumber,
        startedAt: finalized.startedAt,
        submittedAt: finalized.submittedAt || now,
        totalTimeSpentSeconds: finalized.totalTimeSpentSeconds,
        totalMarksObtained:
          showResultToStudent && localExam ? finalized.totalMarksObtained : null,
        maxMarks: finalized.maxMarks,
        percentage: showResultToStudent && localExam ? finalized.percentage : null,
        passed: showResultToStudent && localExam ? finalized.passed : null,
        answeredCount,
        totalQuestionsCount,
        evaluationStatus: finalized.evaluationStatus,
        isRemotePaper: !localExam,
      },
      receiptPayload: finalized,
      showResultToStudent: Boolean(showResultToStudent && localExam),
    };
  },

  markSubmissionSyncStatus(
    submissionId: string,
    syncStatus: 'confirmed' | 'pending_sync' | 'local_only'
  ): void {
    const submissions = readSubmissions();
    const idx = submissions.findIndex((s) => s.id === submissionId);
    if (idx === -1) return;
    submissions[idx] = {
      ...submissions[idx],
      syncStatus,
      syncedAt: syncStatus === 'confirmed' ? new Date().toISOString() : submissions[idx].syncedAt,
    };
    writeSubmissions(submissions);
  },

  getAllLocalData(): { exams: Exam[]; submissions: Submission[] } {
    return {
      exams: readExams(),
      submissions: readSubmissions(),
    };
  },

  mergeRemoteSheetSubmissions(
    examId: string,
    rawRows: SheetResultRow[],
    sheetFound = true,
    rosterRows?: SheetResultRow[]
  ): {
    importedCount: number;
    updatedCount: number;
    removedCount: number;
    submissions: Submission[];
    statistics: ReturnType<typeof computeExamStatistics>;
  } {
    const exam = this.getAdminExam(examId);
    const directorySourceRows =
      Array.isArray(rosterRows) && rosterRows.length > 0 ? rosterRows : rawRows || [];
    if (directorySourceRows.length > 0) {
      cacheSheetRosterRowsIntoDirectory(exam, directorySourceRows);
    }
    const rows = (rawRows || []).filter(isSheetRowAttended);
    const submissions = readSubmissions();
    let importedCount = 0;
    let updatedCount = 0;
    let removedCount = 0;

    if (!sheetFound) {
      const shouldPreserveExistingOnMissingTab =
        exam.subSheetDatabaseMode === 'continue_old_rename' ||
        exam.subSheetSyncStatus === 'pending' ||
        (Number(exam.logbookAttended) || 0) > 0;
      const kept = shouldPreserveExistingOnMissingTab
        ? submissions
        : submissions.filter((s) => {
            if (s.examId === exam.id && s.syncStatus !== 'pending_sync') {
              removedCount += 1;
              return false;
            }
            return true;
          });
      if (removedCount > 0) {
        writeSubmissions(kept);
      }
      const exSubs = kept.filter(
        (s) => s.examId === exam.id && isSubmissionCountedAsOfficial(s, exam)
      );
      return {
        importedCount: 0,
        updatedCount: 0,
        removedCount,
        submissions: exSubs,
        statistics: computeExamStatistics(exam, exSubs),
      };
    }

    const canonicalizeId = (val: string | undefined | null) =>
      String(val || '')
        .trim()
        .replace(/[\s_-]+/g, '')
        .toLowerCase();

    const activeRowIds = new Set<string>();
    const activeCanonicalIds = new Set<string>();
    const activeRowMails = new Set<string>();
    for (const row of rows) {
      const reg = (row.studentId || row.studentMail || row.studentName || '').trim().toLowerCase();
      const canon = canonicalizeId(row.studentId);
      const mail = (row.studentMail || '').trim().toLowerCase();
      if (reg) activeRowIds.add(reg);
      if (canon) activeCanonicalIds.add(canon);
      if (mail) activeRowMails.add(mail);
    }

    for (let i = submissions.length - 1; i >= 0; i--) {
      const s = submissions[i];
      if (s.examId !== exam.id || s.syncStatus === 'pending_sync') continue;
      const sReg = s.registerNumber.trim().toLowerCase();
      const sCanon = canonicalizeId(s.registerNumber);
      const sMail = (s.studentEmail || '').trim().toLowerCase();
      const matchesRow =
        (sReg && activeRowIds.has(sReg)) ||
        (sCanon && activeCanonicalIds.has(sCanon)) ||
        (sMail && activeRowMails.has(sMail));
      if (!matchesRow) {
        submissions.splice(i, 1);
        removedCount += 1;
      }
    }

    const rosterClanByReg = new Map<string, string>();
    const rosterClanByEmail = new Map<string, string>();
    for (const st of exam.allowedStudents || []) {
      if (!st.clanName?.trim()) continue;
      if (st.registerNumber) {
        rosterClanByReg.set(st.registerNumber.trim().toLowerCase(), st.clanName.trim());
        rosterClanByReg.set(canonicalizeId(st.registerNumber), st.clanName.trim());
      }
      if (st.email) rosterClanByEmail.set(st.email.trim().toLowerCase(), st.clanName.trim());
    }

    const maxRowTotalMark = rows.reduce(
      (maxVal, r) => Math.max(maxVal, Number(r.totalMark) || 0),
      0
    );
    const examQuestionMarksSum = exam.questions.reduce(
      (sum, q) => sum + (Number(q.marks) || 0),
      0
    );
    const effectiveExamTotal = getEffectiveExamTotalMarks(exam);
    const sharedFallbackMaxMarks =
      effectiveExamTotal > 0
        ? effectiveExamTotal
        : examQuestionMarksSum > 0
          ? examQuestionMarksSum
          : maxRowTotalMark;

    for (const row of rows) {
      const reg = (row.studentId || row.studentMail || row.studentName || '').trim();
      if (!reg) continue;
      const regLower = reg.toLowerCase();
      const regCanon = canonicalizeId(reg);
      const mailLower = (row.studentMail || '').trim().toLowerCase();

      const existingIdx = submissions.findIndex(
        (s) =>
          s.examId === exam.id &&
          (s.registerNumber.trim().toLowerCase() === regLower ||
            (regCanon && canonicalizeId(s.registerNumber) === regCanon) ||
            (mailLower && (s.studentEmail || '').trim().toLowerCase() === mailLower))
      );
      const existingSub = existingIdx >= 0 ? submissions[existingIdx] : undefined;

      // Build QuestionResponseRecord mapped by Q01..Qnn (or Q1..Qn) -> exam.questions[i].id
      const mappedAnswers: Record<string, QuestionResponseRecord> = {};
      if (exam.questions.length > 0) {
        exam.questions.forEach((q, idx) => {
          const prevManual = getSubmissionAnswerForQuestion(existingSub, q, idx);
          const paddedId = `Q${String(idx + 1).padStart(2, '0')}`;
          const unpaddedId = `Q${idx + 1}`;
          const findVal = <T,>(rec?: Record<string, T>): T | undefined => {
            if (!rec) return undefined;
            if (rec[paddedId] !== undefined) return rec[paddedId];
            if (rec[unpaddedId] !== undefined) return rec[unpaddedId];
            const matchKey = Object.keys(rec).find((k) =>
              new RegExp(`^q0*${idx + 1}$`, 'i').test(k.trim())
            );
            return matchKey ? rec[matchKey] : undefined;
          };

          const rawAns = String(findVal(row.answers) ?? '').trim();
          const qTime = Math.max(0, Number(findVal(row.questionTimes)) || 0);
          const qTopic = String(
            findVal(row.questionTypes) || q.topic || prevManual?.topic || exam.subject || 'General'
          ).trim();
          const rawLower = rawAns.toLowerCase();

          if (rawLower === 'not served' || rawLower === 'not_served' || rawLower === 'n/a') {
            return;
          }

          // Preserve manual evaluation saved in Review & Grade
          if (
            prevManual?.evaluationState === 'manual_graded' &&
            typeof prevManual.marksAwarded === 'number' &&
            (!rawAns ||
              prevManual.textAnswer.trim() === rawAns ||
              (q.type !== 'short_answer' && q.type !== 'descriptive'))
          ) {
            mappedAnswers[q.id] = {
              ...prevManual,
              topic: qTopic,
              timeSpentSeconds: qTime || prevManual.timeSpentSeconds,
            };
            return;
          }

          if (!rawAns || rawLower === 'unanswered' || rawLower === 'skipped' || rawLower === '-') {
            mappedAnswers[q.id] = {
              questionId: q.id,
              topic: qTopic,
              selectedOptionIds: [],
              textAnswer: '',
              timeSpentSeconds: qTime,
              flagged: false,
              marksAwarded: 0,
              isCorrect: false,
              evaluationState: 'unanswered',
            };
            return;
          }

          if (q.type === 'short_answer' || q.type === 'descriptive') {
            mappedAnswers[q.id] = {
              questionId: q.id,
              topic: qTopic,
              selectedOptionIds: [],
              textAnswer: rawAns,
              timeSpentSeconds: qTime,
              flagged: false,
              marksAwarded: null,
              isCorrect: null,
              evaluationState: 'pending_manual',
            };
            return;
          }

          // Support offline HTML / live quiz markers ("Correct", "Correct (A)", "Wrong", "Wrong (B)")
          const markerMatch = rawAns.match(/^(correct|wrong|incorrect)(?:\s*\(([^)]+)\))?$/i);
          if (markerMatch) {
            const markerKind = markerMatch[1].toLowerCase();
            const optTokenRaw = (markerMatch[2] || '').trim();
            const parsedOptionIds: string[] = [];
            if (optTokenRaw) {
              for (const tok of optTokenRaw.split(/[;,]/).map((t) => t.trim()).filter(Boolean)) {
                const byId = q.options.find((o) => o.id.toUpperCase() === tok.toUpperCase());
                if (byId) {
                  parsedOptionIds.push(byId.id);
                } else if (/^[A-Za-z]$/.test(tok)) {
                  const optIdx = tok.toUpperCase().charCodeAt(0) - 65;
                  if (q.options[optIdx]) parsedOptionIds.push(q.options[optIdx].id);
                }
              }
            }
            if (markerKind === 'correct') {
              const validCorrectIds =
                parsedOptionIds.length > 0
                  ? parsedOptionIds
                  : (q.correctOptionIds || []).filter((cid) =>
                      q.options.some((o) => o.id === cid)
                    );
              mappedAnswers[q.id] = {
                questionId: q.id,
                topic: qTopic,
                selectedOptionIds: validCorrectIds,
                textAnswer: optTokenRaw ? `Option ${optTokenRaw}` : '',
                timeSpentSeconds: qTime,
                flagged: false,
                marksAwarded: q.marks,
                isCorrect: true,
                evaluationState: 'auto_correct',
              };
              return;
            }
            mappedAnswers[q.id] = {
              questionId: q.id,
              topic: qTopic,
              selectedOptionIds: parsedOptionIds,
              textAnswer: optTokenRaw ? `Option ${optTokenRaw}` : '',
              timeSpentSeconds: qTime,
              flagged: false,
              marksAwarded: -Math.abs(q.negativeMarks || 0),
              isCorrect: false,
              evaluationState: 'auto_incorrect',
            };
            return;
          }

          const tokens = rawAns
            .split(/[;,]/)
            .map((t) => t.trim())
            .filter(Boolean);
          const selectedOptionIds: string[] = [];

          for (const token of tokens) {
            if (/^[A-Za-z]$/.test(token)) {
              const optIdx = token.toUpperCase().charCodeAt(0) - 65;
              if (q.options[optIdx]) {
                selectedOptionIds.push(q.options[optIdx].id);
                continue;
              }
            }
            const prefixed = token.match(/^([A-Za-z])[\.\)]\s*(.+)$/);
            if (prefixed) {
              const optIdx = prefixed[1].toUpperCase().charCodeAt(0) - 65;
              if (q.options[optIdx]) {
                selectedOptionIds.push(q.options[optIdx].id);
                continue;
              }
              const strippedText = prefixed[2].trim().toLowerCase();
              const byStripped = q.options.find(
                (o) => o.text.trim().toLowerCase() === strippedText
              );
              if (byStripped) {
                selectedOptionIds.push(byStripped.id);
                continue;
              }
            }
            const byId = q.options.find((o) => o.id === token);
            if (byId) {
              selectedOptionIds.push(byId.id);
              continue;
            }
            const byText = q.options.find(
              (o) => o.text.trim().toLowerCase() === token.toLowerCase()
            );
            if (byText) {
              selectedOptionIds.push(byText.id);
            }
          }

          mappedAnswers[q.id] = {
            questionId: q.id,
            topic: qTopic,
            selectedOptionIds: Array.from(new Set(selectedOptionIds)),
            textAnswer: selectedOptionIds.length === 0 ? rawAns : '',
            timeSpentSeconds: qTime,
            flagged: false,
            marksAwarded: null,
            isCorrect: null,
            evaluationState: selectedOptionIds.length > 0 ? 'auto_incorrect' : 'unanswered',
          };
        });
      } else {
        // Fallback when questions haven't been hydrated: preserve all sheet Q01..Qnn entries
        const sheetKeys = Array.from(
          new Set([
            ...Object.keys(row.answers || {}),
            ...Object.keys(row.questionTimes || {}),
            ...Object.keys(row.questionTypes || {}),
          ])
        )
          .map((k) => k.trim().toUpperCase())
          .filter((k) => /^Q\d+$/i.test(k))
          .sort((a, b) => {
            const na = Number(a.replace(/\D+/g, '')) || 0;
            const nb = Number(b.replace(/\D+/g, '')) || 0;
            return na - nb || a.localeCompare(b);
          });
        const servedSheetKeys = sheetKeys.filter((qKey) => {
          const v = String(row.answers?.[qKey] ?? '').trim().toLowerCase();
          return v !== 'not served' && v !== 'not_served' && v !== 'n/a';
        });
        const expectedServedCount =
          typeof exam.randomQuestionLimit === 'number' &&
          exam.randomQuestionLimit >= 1 &&
          exam.randomQuestionLimit < sheetKeys.length
            ? Math.floor(exam.randomQuestionLimit)
            : servedSheetKeys.length || sheetKeys.length;
        const inferredPerQMarks =
          expectedServedCount > 0 && sharedFallbackMaxMarks > 0
            ? Number((sharedFallbackMaxMarks / expectedServedCount).toFixed(2))
            : 1;

        for (const qKey of sheetKeys) {
          const prevManual = existingSub?.answers[qKey];
          const rawAns = String(row.answers?.[qKey] ?? '').trim();
          const qTime = Math.max(0, Number(row.questionTimes?.[qKey]) || 0);
          const qTopic = String(
            row.questionTypes?.[qKey] || prevManual?.topic || exam.subject || 'General'
          ).trim();
          const rawLower = rawAns.toLowerCase();

          if (rawLower === 'not served' || rawLower === 'not_served' || rawLower === 'n/a') {
            continue;
          }

          if (
            prevManual?.evaluationState === 'manual_graded' &&
            typeof prevManual.marksAwarded === 'number'
          ) {
            mappedAnswers[qKey] = {
              ...prevManual,
              topic: qTopic,
              timeSpentSeconds: qTime || prevManual.timeSpentSeconds,
            };
            continue;
          }

          const unhydratedMarkerMatch = rawAns.match(
            /^(correct|wrong|incorrect)(?:\s*\(([^)]+)\))?$/i
          );
          if (!rawAns || rawLower === 'unanswered' || rawLower === 'skipped' || rawLower === '-') {
            mappedAnswers[qKey] = {
              questionId: qKey,
              topic: qTopic,
              selectedOptionIds: [],
              textAnswer: '',
              timeSpentSeconds: qTime,
              flagged: false,
              marksAwarded: 0,
              isCorrect: false,
              evaluationState: 'unanswered',
            };
          } else if (unhydratedMarkerMatch && unhydratedMarkerMatch[1].toLowerCase() === 'correct') {
            const optLabel = (unhydratedMarkerMatch[2] || '').trim();
            mappedAnswers[qKey] = {
              questionId: qKey,
              topic: qTopic,
              selectedOptionIds: optLabel ? [optLabel] : [],
              textAnswer: optLabel ? `Option ${optLabel} (Correct)` : 'Marked Correct in DataBase',
              timeSpentSeconds: qTime,
              flagged: false,
              marksAwarded: inferredPerQMarks,
              isCorrect: true,
              evaluationState: 'auto_correct',
            };
          } else if (unhydratedMarkerMatch) {
            const optLabel = (unhydratedMarkerMatch[2] || '').trim();
            mappedAnswers[qKey] = {
              questionId: qKey,
              topic: qTopic,
              selectedOptionIds: optLabel ? [optLabel] : [],
              textAnswer: optLabel ? `Option ${optLabel} (Wrong)` : 'Wrong (Marked Wrong in DataBase)',
              timeSpentSeconds: qTime,
              flagged: false,
              marksAwarded: 0,
              isCorrect: false,
              evaluationState: 'auto_incorrect',
            };
          } else {
            mappedAnswers[qKey] = {
              questionId: qKey,
              topic: qTopic,
              selectedOptionIds: [],
              textAnswer: rawAns,
              timeSpentSeconds: qTime,
              flagged: false,
              marksAwarded: null,
              isCorrect: null,
              evaluationState: 'pending_manual',
            };
          }
        }
      }

      const sheetTotalMark = Number(row.totalMark);
      const questionTimeSum = Object.values(mappedAnswers).reduce(
        (sum, r) => sum + (r.timeSpentSeconds || 0),
        0
      );

      const rawLiveStatus = (row.liveStatus || '').trim().toLowerCase();
      const isRowInProgress =
        rawLiveStatus === 'in progress' ||
        rawLiveStatus === 'in_progress' ||
        (!rawLiveStatus && !row.endTime && exam.sessionMode === 'live_quiz');
      const resolvedClan =
        (row.clanName || '').trim() ||
        rosterClanByReg.get(regLower) ||
        (mailLower ? rosterClanByEmail.get(mailLower) : '') ||
        existingSub?.clanName ||
        '';

      const baseSub: Submission = {
        id: existingSub ? existingSub.id : crypto.randomUUID(),
        examId: exam.id,
        testCode: exam.testCode,
        studentName: row.studentName?.trim() || reg,
        registerNumber: reg,
        studentEmail: row.studentMail?.trim().toLowerCase() || undefined,
        ...(resolvedClan ? { clanName: resolvedClan } : {}),
        status: isRowInProgress ? 'in_progress' : 'submitted',
        liveStatus: isRowInProgress ? 'in_progress' : 'submitted',
        syncSeq: row.syncSeq,
        lastSyncedAt: row.lastSyncedAt || new Date().toISOString(),
        evaluationStatus: 'auto_graded',
        syncStatus: 'confirmed',
        syncedAt: new Date().toISOString(),
        startedAt: row.startTime || new Date().toISOString(),
        submittedAt: isRowInProgress ? undefined : row.endTime || new Date().toISOString(),
        totalTimeSpentSeconds:
          Number(row.timeTaken) > 0 ? Number(row.timeTaken) : questionTimeSum,
        answers: mappedAnswers,
        totalMarksObtained: Number.isFinite(sheetTotalMark) ? sheetTotalMark : 0,
        maxMarks: sharedFallbackMaxMarks,
        percentage: 0,
        passed: false,
        source: 'sheet_sync',
        deviceName: row.deviceName || undefined,
        browserName: row.browserName || undefined,
        proctoringStatus: row.proctoringStatus || undefined,
        sheetRank: row.rank || undefined,
      };

      const evaluated =
        exam.questions.length > 0 ? evaluateSubmissionAgainstExam(exam, baseSub) : baseSub;

      evaluated.status = baseSub.status;
      evaluated.liveStatus = baseSub.liveStatus;
      evaluated.submittedAt = baseSub.submittedAt;
      evaluated.clanName = baseSub.clanName;
      evaluated.syncSeq = baseSub.syncSeq;
      evaluated.lastSyncedAt = baseSub.lastSyncedAt;

      evaluated.maxMarks =
        evaluated.maxMarks > 0 ? evaluated.maxMarks : sharedFallbackMaxMarks;

      const hasManualGrades = Object.values(evaluated.answers).some(
        (rec) => rec.evaluationState === 'manual_graded'
      );

      const positiveCorrectMarksSum = Object.values(evaluated.answers).reduce(
        (sum, rec) =>
          rec.evaluationState === 'auto_correct' &&
          typeof rec.marksAwarded === 'number' &&
          rec.marksAwarded > 0
            ? sum + rec.marksAwarded
            : sum,
        0
      );

      if (exam.sessionMode === 'live_quiz' && !hasManualGrades) {
        const bestLiveMark = Math.max(
          Number.isFinite(sheetTotalMark) ? sheetTotalMark : 0,
          evaluated.totalMarksObtained,
          positiveCorrectMarksSum
        );
        evaluated.totalMarksObtained = Number(bestLiveMark.toFixed(2));
        if (exam.questions.length === 0 && evaluated.evaluationStatus === 'pending_manual') {
          const anyPending = Object.values(evaluated.answers).some(
            (r) => r.evaluationState === 'pending_manual'
          );
          if (!anyPending) {
            evaluated.evaluationStatus = 'auto_graded';
          }
        }
      } else {
        // Honor the authoritative Google Sheet Total Mark when questions are unhydrated or sheet marks differ (unless locally manually graded)
        const shouldPreserveSheetTotal =
          !hasManualGrades &&
          Number.isFinite(sheetTotalMark) &&
          (sheetTotalMark > 0 || positiveCorrectMarksSum === 0) &&
          (exam.questions.length === 0 ||
            (sheetTotalMark > 0 && evaluated.totalMarksObtained === 0) ||
            (evaluated.evaluationStatus !== 'pending_manual' &&
              Math.abs(evaluated.totalMarksObtained - sheetTotalMark) > 0.001));

        if (shouldPreserveSheetTotal) {
          evaluated.totalMarksObtained = Number(sheetTotalMark.toFixed(2));
          if (exam.questions.length === 0 && evaluated.evaluationStatus === 'pending_manual') {
            const anyPending = Object.values(evaluated.answers).some(
              (r) => r.evaluationState === 'pending_manual'
            );
            if (!anyPending) {
              evaluated.evaluationStatus = 'auto_graded';
            }
          }
        } else if (!hasManualGrades && evaluated.totalMarksObtained <= 0 && positiveCorrectMarksSum > 0) {
          evaluated.totalMarksObtained = Number(positiveCorrectMarksSum.toFixed(2));
        }
      }

      if (
        evaluated.evaluationStatus === 'auto_graded' &&
        hasManualGrades
      ) {
        evaluated.evaluationStatus = 'evaluated';
      }

      evaluated.percentage =
        evaluated.maxMarks > 0
          ? Number(
              Math.max(0, (evaluated.totalMarksObtained / evaluated.maxMarks) * 100).toFixed(2)
            )
          : 0;
      evaluated.passed = evaluated.percentage >= exam.passingPercentage;

      if (existingIdx >= 0) {
        submissions[existingIdx] = {
          ...submissions[existingIdx],
          ...evaluated,
          syncStatus: 'confirmed',
          syncedAt: new Date().toISOString(),
        };
        updatedCount += 1;
      } else {
        submissions.push(evaluated);
        importedCount += 1;
      }
    }

    writeSubmissions(submissions);
    const exSubs = submissions
      .filter((s) => s.examId === exam.id && isSubmissionCountedAsOfficial(s, exam))
      .sort(
        (a, b) =>
          new Date(b.submittedAt || b.lastSyncedAt || b.startedAt).getTime() -
          new Date(a.submittedAt || a.lastSyncedAt || a.startedAt).getTime()
      );
    const statistics = computeExamStatistics(exam, exSubs);
    return { importedCount, updatedCount, removedCount, submissions: exSubs, statistics };
  },

  hydrateExamFromDriveConfig(
    entry: LogbookEntry,
    configPayload?: Record<string, unknown> | null,
    options?: {
      googleDocText?: string;
      forceRefreshQuestions?: boolean;
    }
  ): { exam: Exam; created: boolean } {
    const exams = readExams();
    const targetCode = (entry.testCode || '').trim().toLowerCase();
    const targetTab = (entry.resultTabName || '').trim().toLowerCase();

    const existingIdx = exams.findIndex(
      (ex) =>
        (targetTab &&
          ((ex.subSheetName || '').trim().toLowerCase() === targetTab ||
            (ex.previousSubSheetName || '').trim().toLowerCase() === targetTab)) ||
        (targetCode && (ex.testCode || '').trim().toLowerCase() === targetCode)
    );

    const parseGoogleDocData = (
      docText: string
    ): {
      questions: Question[];
      allowedStudents: AllowedStudent[];
    } => {
      if (!docText || !docText.trim()) {
        return { questions: [], allowedStudents: [] };
      }

      const lines = docText.split(/\r?\n/).map((l) => l.trim());
      const docQuestions: Question[] = [];
      const docStudents: AllowedStudent[] = [];
      let currentQ: {
        prompt: string;
        topic: string;
        type: Question['type'];
        marks: number;
        locked: boolean;
        options: Array<{ id: string; letter: string; text: string; isCorrect: boolean }>;
        correctTextAnswer: string;
        explanation: string;
      } | null = null;
      let inRosterSection = false;

      const flushQuestion = () => {
        if (!currentQ) return;
        const validOpts = currentQ.options.map((o) => ({ id: o.id, text: o.text }));
        const correctIds = currentQ.options.filter((o) => o.isCorrect).map((o) => o.id);
        let inferredType = currentQ.type;
        if (inferredType === 'single_choice' && correctIds.length > 1) {
          inferredType = 'multiple_choice';
        }
        docQuestions.push({
          id: crypto.randomUUID(),
          type: inferredType,
          topic: currentQ.topic || 'General',
          prompt: currentQ.prompt,
          options: validOpts,
          correctOptionIds: correctIds,
          correctTextAnswer: currentQ.correctTextAnswer,
          gradingRubric:
            inferredType === 'descriptive' ? currentQ.correctTextAnswer : '',
          explanation: currentQ.explanation,
          marks: currentQ.marks,
          negativeMarks: 0,
          order: docQuestions.length + 1,
          locked: currentQ.locked || undefined,
        });
        currentQ = null;
      };

      const validTypes = new Set<Question['type']>([
        'single_choice',
        'multiple_choice',
        'true_false',
        'short_answer',
        'descriptive',
      ]);

      for (const line of lines) {
        if (!line) continue;

        if (/^authorized student roster/i.test(line)) {
          flushQuestion();
          inRosterSection = true;
          continue;
        }

        if (inRosterSection) {
          const stuMatch = line.match(
            /^\d+\.\s*(.+?)\s*\|\s*ID:\s*([^|]*)\|\s*Email:\s*([^|]*)(?:\|\s*Phone:\s*([^|]*))?(?:\|\s*Clan:\s*(.*))?$/i
          );
          if (stuMatch) {
            const clanText = (stuMatch[5] || '').trim();
            docStudents.push({
              id: crypto.randomUUID(),
              name: stuMatch[1].trim(),
              registerNumber: stuMatch[2].trim(),
              email: stuMatch[3].trim(),
              phoneNumber: (stuMatch[4] || '0000000000').trim() || '0000000000',
              ...(clanText ? { clanName: clanText } : {}),
            });
          }
          continue;
        }

        const qMatch = line.match(
          /^(Q\d+)\s*(?:\[(.*?)\])?\s*(?:\((\d+(?:\.\d+)?)\s*marks?\))?\s*(\[LOCKED\])?\s*:\s*(.+)$/i
        );
        if (qMatch) {
          flushQuestion();
          const bracket = (qMatch[2] || '').trim();
          const parts = bracket
            .split(/[·|]/)
            .map((p) => p.trim())
            .filter(Boolean);
          let parsedType: Question['type'] = 'single_choice';
          let parsedTopic = 'General';
          if (parts.length > 0) {
            const maybeType = parts[parts.length - 1] as Question['type'];
            if (validTypes.has(maybeType)) {
              parsedType = maybeType;
              parsedTopic = parts.slice(0, -1).join(' · ') || 'General';
            } else {
              parsedTopic = parts.join(' · ');
            }
          }
          currentQ = {
            prompt: qMatch[5].trim(),
            topic: parsedTopic,
            type: parsedType,
            marks: Math.max(0, Number(qMatch[3]) || 1),
            locked: Boolean(qMatch[4]),
            options: [],
            correctTextAnswer: '',
            explanation: '',
          };
          continue;
        }

        if (!currentQ) continue;

        const optMatch = line.match(/^(?:[•*\-]\s*)?([A-Z])[\.\)]\s+(.+)$/i);
        if (optMatch) {
          const letter = optMatch[1].toUpperCase();
          let rawText = optMatch[2].trim();
          const hasCorrectTag =
            /(\[CORRECT\]|\(CORRECT\)|✔)\s*$/i.test(rawText) ||
            /\[CORRECT\]/i.test(rawText);
          rawText = rawText
            .replace(/\s*(\[CORRECT\]|\(CORRECT\)|✔)\s*/gi, ' ')
            .trim();
          currentQ.options.push({
            id: crypto.randomUUID(),
            letter,
            text: rawText,
            isCorrect: hasCorrectTag,
          });
          continue;
        }

        const expectedMatch = line.match(/^Expected Answer\s*(?:\/\s*Rubric)?\s*:\s*(.+)$/i);
        if (expectedMatch) {
          currentQ.correctTextAnswer = expectedMatch[1].trim();
          continue;
        }

        const expMatch = line.match(/^Explanation\s*:\s*(.+)$/i);
        if (expMatch) {
          currentQ.explanation = expMatch[1].trim();
          continue;
        }

        // Continuation of previous prompt if options haven't started yet
        if (currentQ.options.length === 0 && !currentQ.explanation && !currentQ.correctTextAnswer) {
          currentQ.prompt = `${currentQ.prompt}\n${line}`;
        }
      }

      flushQuestion();
      return {
        questions: docQuestions,
        allowedStudents: sanitizeAllowedStudents(docStudents),
      };
    };

    const docParsed = parseGoogleDocData(options?.googleDocText || '');
    const cfg = (configPayload || {}) as Record<string, unknown>;
    const rawQuestions = Array.isArray(cfg.questions) ? cfg.questions : [];
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

    const parsedQuestionsFromCfg: Question[] = rawQuestions.map((rq, idx) => {
      const item = (rq || {}) as Record<string, unknown>;
      const rawOpts = Array.isArray(item.options) ? item.options : [];
      const optMeta = rawOpts.map((ro, oi) => {
        if (typeof ro === 'string') {
          const clean = ro.replace(/^[A-Z][\.\)]\s*/i, '').trim();
          const letter = letters[oi] || String(oi + 1);
          return {
            id: crypto.randomUUID(),
            rawId: '',
            shortId: letter,
            letter,
            text: clean,
          };
        }
        const opt = (ro || {}) as Record<string, unknown>;
        const letter = letters[oi] || String(oi + 1);
        const rawId = opt.rawId ? String(opt.rawId).trim() : '';
        const shortId = opt.id ? String(opt.id).trim() : letter;
        const resolvedId = rawId || shortId || crypto.randomUUID();
        return {
          id: resolvedId,
          rawId,
          shortId,
          letter,
          text: String(opt.text || ''),
        };
      });

      const options = optMeta.map(({ id, text }) => ({ id, text }));

      const matchOptionToken = (token: string): string | null => {
        const clean = token.trim();
        if (!clean) return null;
        const byExact = optMeta.find(
          (o) =>
            o.id === clean ||
            (o.rawId && o.rawId === clean) ||
            o.shortId.toUpperCase() === clean.toUpperCase()
        );
        if (byExact) return byExact.id;
        if (/^[A-Za-z]$/.test(clean)) {
          const oi = clean.toUpperCase().charCodeAt(0) - 65;
          if (optMeta[oi]) return optMeta[oi].id;
        }
        const byText = optMeta.find(
          (o) => o.text.trim().toLowerCase() === clean.toLowerCase()
        );
        return byText ? byText.id : null;
      };

      const cfgExplicitIds: string[] = [];
      if (Array.isArray(item.correctOptionIds)) {
        for (const cid of item.correctOptionIds) {
          const matched = matchOptionToken(String(cid || ''));
          if (matched && !cfgExplicitIds.includes(matched)) {
            cfgExplicitIds.push(matched);
          }
        }
      }

      const cfgLetterIds: string[] = [];
      const rawCorrectStr = String(
        item.correctOption || item.correctAnswer || ''
      ).trim();
      if (rawCorrectStr) {
        for (const tok of rawCorrectStr.split(/[;,]/)) {
          const matched = matchOptionToken(tok);
          if (matched && !cfgLetterIds.includes(matched)) {
            cfgLetterIds.push(matched);
          }
        }
      }

      // Cross-check with Google Doc `[CORRECT]` markers
      const docQ = docParsed.questions[idx];
      const docCorrectIds: string[] = [];
      if (docQ && docQ.correctOptionIds.length > 0) {
        docQ.options.forEach((docOpt, docOptIdx) => {
          if (!docQ.correctOptionIds.includes(docOpt.id)) return;
          const byText = optMeta.find(
            (o) => o.text.trim().toLowerCase() === docOpt.text.trim().toLowerCase()
          );
          if (byText && !docCorrectIds.includes(byText.id)) {
            docCorrectIds.push(byText.id);
          } else if (optMeta[docOptIdx] && !docCorrectIds.includes(optMeta[docOptIdx].id)) {
            docCorrectIds.push(optMeta[docOptIdx].id);
          }
        });
      }

      const qTypeRaw = String(
        item.type || docQ?.type || 'single_choice'
      ) as Question['type'];
      const validType: Question['type'] =
        qTypeRaw === 'multiple_choice' ||
        qTypeRaw === 'true_false' ||
        qTypeRaw === 'short_answer' ||
        qTypeRaw === 'descriptive'
          ? qTypeRaw
          : 'single_choice';

      let correctOptionIds: string[] = [];
      if (validType === 'single_choice' || validType === 'true_false') {
        if (docCorrectIds.length === 1) {
          correctOptionIds = docCorrectIds;
        } else if (cfgExplicitIds.length > 0) {
          correctOptionIds = [cfgExplicitIds[0]];
        } else if (docCorrectIds.length > 0) {
          correctOptionIds = [docCorrectIds[0]];
        } else if (cfgLetterIds.length > 0) {
          correctOptionIds = [cfgLetterIds[0]];
        }
      } else if (validType === 'multiple_choice') {
        if (docCorrectIds.length > 0 && (cfgExplicitIds.length === 0 || docCorrectIds.length !== cfgExplicitIds.length)) {
          correctOptionIds = docCorrectIds;
        } else if (cfgExplicitIds.length > 0) {
          correctOptionIds = cfgExplicitIds;
        } else if (docCorrectIds.length > 0) {
          correctOptionIds = docCorrectIds;
        } else {
          correctOptionIds = cfgLetterIds;
        }
      }

      const imgSrc = item.imageDataUri || item.imageUrl;
      return {
        id: String(item.rawId || item.id || crypto.randomUUID()),
        type: validType,
        topic: String(item.topic || item.typeOf || docQ?.topic || cfg.subject || 'General'),
        prompt: String(item.prompt || item.question || docQ?.prompt || `Question ${idx + 1}`),
        imageUrl: imgSrc ? String(imgSrc) : undefined,
        imageName: item.imageName ? String(item.imageName) : undefined,
        options,
        correctOptionIds,
        correctTextAnswer: item.correctTextAnswer
          ? String(item.correctTextAnswer)
          : docQ?.correctTextAnswer || '',
        gradingRubric: item.gradingRubric
          ? String(item.gradingRubric)
          : docQ?.gradingRubric || '',
        explanation: item.explanation
          ? String(item.explanation)
          : docQ?.explanation || '',
        marks: Math.max(0, Number(item.marks) || docQ?.marks || 1),
        negativeMarks: Math.max(0, Number(item.negativeMarks) || 0),
        order: idx + 1,
        locked: Boolean(item.locked || docQ?.locked) || undefined,
        lockedAt: item.lockedAt ? String(item.lockedAt) : undefined,
      };
    });

    const parsedQuestions: Question[] =
      parsedQuestionsFromCfg.length > 0 ? parsedQuestionsFromCfg : docParsed.questions;

    const rawStudents = Array.isArray(cfg.allowedStudents) ? cfg.allowedStudents : [];
    const parsedStudentsFromCfg: AllowedStudent[] = sanitizeAllowedStudents(
      rawStudents.map((rs) => {
        const s = (rs || {}) as Record<string, unknown>;
        const clanText = String(s.clanName || s.clan || s.team || s.house || '').trim();
        return {
          name: String(s.name || ''),
          registerNumber: String(s.registerNumber || s.studentId || ''),
          email: String(s.email || ''),
          phoneNumber: String(s.phone || s.phoneNumber || '0000000000'),
          ...(clanText ? { clanName: clanText } : {}),
        };
      })
    );
    const parsedStudents =
      parsedStudentsFromCfg.length > 0 ? parsedStudentsFromCfg : docParsed.allowedStudents;

    const hasBrokenCorrectAnswers = (qs: Question[]) =>
      qs.some(
        (q) =>
          (q.type === 'single_choice' ||
            q.type === 'multiple_choice' ||
            q.type === 'true_false') &&
          q.options.length > 0 &&
          (!Array.isArray(q.correctOptionIds) ||
            q.correctOptionIds.length === 0 ||
            !q.correctOptionIds.some((cid) => q.options.some((o) => o.id === cid)))
      );

    if (existingIdx >= 0) {
      const cur = exams[existingIdx];
      const curBroken = hasBrokenCorrectAnswers(cur.questions);
      const metadataMismatch =
        parsedQuestions.length > 0 &&
        (cur.questions.length !== parsedQuestions.length ||
          parsedQuestions.some((pq, i) => {
            const cq = cur.questions[i];
            if (!cq) return true;
            return (
              cq.marks !== pq.marks ||
              cq.options.length !== pq.options.length ||
              (pq.topic && cq.topic !== pq.topic) ||
              cq.type !== pq.type ||
              Boolean(cq.locked) !== Boolean(pq.locked)
            );
          }));
      const docHasOverrides = docParsed.questions.some((dq, i) => {
        const cq = cur.questions[i];
        if (!cq || dq.correctOptionIds.length === 0) return false;
        const cqTexts = cq.correctOptionIds
          .map((cid) => cq.options.find((o) => o.id === cid)?.text.trim().toLowerCase() || '')
          .filter(Boolean)
          .sort();
        const dqTexts = dq.correctOptionIds
          .map((cid) => dq.options.find((o) => o.id === cid)?.text.trim().toLowerCase() || '')
          .filter(Boolean)
          .sort();
        return dqTexts.length > 0 && JSON.stringify(cqTexts) !== JSON.stringify(dqTexts);
      });

      const allowRemoteQuestionOverwrite =
        cur.questions.length === 0 || curBroken || options?.forceRefreshQuestions !== false;

      const shouldUpdateQuestions =
        parsedQuestions.length > 0 &&
        (cur.questions.length === 0 ||
          curBroken ||
          (allowRemoteQuestionOverwrite &&
            (docHasOverrides ||
              Boolean(options?.forceRefreshQuestions) ||
              metadataMismatch)));

      // Preserve locally locked questions if remote isn't explicitly overriding broken answers, preserve local images, and keep stable question/option IDs
      const nextQuestions = shouldUpdateQuestions
        ? parsedQuestions.map((pq, i) => {
            const curQ = cur.questions[i];
            if (curQ?.locked && !pq.locked && !hasBrokenCorrectAnswers([curQ])) {
              return curQ;
            }
            const stableQuestionId = curQ?.id || pq.id;
            let stableOptions = pq.options;
            let stableCorrectIds = pq.correctOptionIds;
            if (curQ && curQ.options.length === pq.options.length && curQ.options.length > 0) {
              const oldToNewOptId = new Map<string, string>();
              stableOptions = pq.options.map((po, oi) => {
                const existingOptId = curQ.options[oi]?.id || po.id;
                oldToNewOptId.set(po.id, existingOptId);
                return {
                  ...po,
                  id: existingOptId,
                };
              });
              stableCorrectIds = (pq.correctOptionIds || []).map(
                (cid) => oldToNewOptId.get(cid) || cid
              );
            }
            const mergedQ: Question = {
              ...pq,
              id: stableQuestionId,
              options: stableOptions,
              correctOptionIds: stableCorrectIds,
            };
            if (!mergedQ.imageUrl && curQ?.imageUrl && curQ.prompt === mergedQ.prompt) {
              return { ...mergedQ, imageUrl: curQ.imageUrl, imageName: curQ.imageName };
            }
            return mergedQ;
          })
        : cur.questions;

      const nextStudents =
        parsedStudents.length > 0 &&
        (!cur.allowedStudents || cur.allowedStudents.length === 0 || options?.forceRefreshQuestions)
          ? parsedStudents
          : cur.allowedStudents;

      const cfgSubject = typeof cfg.subject === 'string' && cfg.subject.trim() ? cfg.subject.trim() : '';
      const cfgPass =
        typeof cfg.passingPercentage === 'number' && Number.isFinite(cfg.passingPercentage)
          ? Math.min(100, Math.max(0, cfg.passingPercentage))
          : undefined;
      const cfgDuration =
        typeof cfg.durationMinutes === 'number' && Number.isFinite(cfg.durationMinutes)
          ? Math.max(1, cfg.durationMinutes)
          : undefined;

      const cfgPaperRole: 'paper' | 'slot' | undefined =
        cfg.paperRole === 'slot' || entry.paperRole === 'slot'
          ? 'slot'
          : cfg.paperRole === 'paper' || entry.paperRole === 'paper'
            ? 'paper'
            : undefined;
      const hasConductedOrSessionEvidence =
        Boolean((entry.resultTabName || '').trim()) ||
        (entry.attended || 0) > 0 ||
        (entry.eligibleStudents || 0) > 0 ||
        cfg.sessionMode === 'live_quiz' ||
        entry.sessionMode === 'live_quiz' ||
        Boolean(entry.geoLockEnabled || cfg.geoLockEnabled) ||
        Boolean(entry.passcodeLockEnabled || cfg.passcodeLockEnabled);
      const cfgParentCode =
        (typeof cfg.parentPaperTestCode === 'string' && cfg.parentPaperTestCode.trim()) ||
        entry.parentPaperTestCode ||
        cur.parentPaperTestCode;
      const cfgParentId =
        (typeof cfg.parentPaperId === 'string' && cfg.parentPaperId.trim()) ||
        cur.parentPaperId ||
        (cfgParentCode
          ? exams.find(
              (ex) =>
                ex.paperRole !== 'slot' &&
                (ex.testCode || '').trim().toLowerCase() === cfgParentCode.trim().toLowerCase()
            )?.id
          : undefined);

      // If this local exam was recently time-edited/renamed and Exam_Logbook still has the old resultTabName, preserve the local subSheetName and schedule
      const logbookHasOldTabName =
        Boolean(cur.previousSubSheetName) &&
        Boolean(targetTab) &&
        cur.previousSubSheetName!.trim().toLowerCase() === targetTab &&
        (cur.subSheetName || '').trim().toLowerCase() !== targetTab;

      const resolvedPatchedRole: 'paper' | 'slot' =
        cfgPaperRole === 'slot' || cur.paperRole === 'slot'
          ? 'slot'
          : cfgPaperRole === 'paper'
            ? 'paper'
            : hasConductedOrSessionEvidence
              ? 'slot'
              : cur.paperRole || 'paper';
      const patched: Exam = {
        ...cur,
        testCode: cur.testCode || entry.testCode,
        title: entry.examName || cur.title,
        subject: cfgSubject || cur.subject,
        passingPercentage: cfgPass !== undefined ? cfgPass : cur.passingPercentage,
        durationMinutes: cfgDuration !== undefined ? cfgDuration : cur.durationMinutes,
        examDate: logbookHasOldTabName
          ? cur.examDate || entry.examDate
          : entry.examDate || cur.examDate,
        googleDocName: entry.googleDocName || cur.googleDocName,
        googleDocId: entry.googleDocId || cur.googleDocId,
        googleDocUrl:
          (entry.googleDocId
            ? `https://docs.google.com/document/d/${entry.googleDocId}/edit`
            : undefined) || cur.googleDocUrl,
        configFileId: entry.configFileId || cur.configFileId,
        driveFolderId: entry.driveFolderId || cur.driveFolderId,
        subSheetName:
          resolvedPatchedRole === 'paper'
            ? undefined
            : logbookHasOldTabName
              ? cur.subSheetName || entry.resultTabName
              : cur.subSheetName || entry.resultTabName,
        spreadsheetId:
          (typeof cfg.spreadsheetId === 'string' && cfg.spreadsheetId.trim()) ||
          cur.spreadsheetId,
        department:
          (typeof cfg.department === 'string' && cfg.department.trim()) || cur.department,
        logbookSyncedAt: cur.logbookSyncedAt || new Date().toISOString(),
        logbookAttended:
          typeof entry.attended === 'number' && Number.isFinite(entry.attended)
            ? Math.max(0, entry.attended)
            : cur.logbookAttended,
        logbookAverageMark:
          typeof entry.averageMark === 'number' && Number.isFinite(entry.averageMark)
            ? entry.averageMark
            : cur.logbookAverageMark,
        logbookHighestMark:
          typeof entry.highestMark === 'number' && Number.isFinite(entry.highestMark)
            ? entry.highestMark
            : cur.logbookHighestMark,
        logbookEligibleStudents:
          typeof entry.eligibleStudents === 'number' && Number.isFinite(entry.eligibleStudents)
            ? Math.max(0, entry.eligibleStudents)
            : cur.logbookEligibleStudents,
        distributionType: 'html',
        randomQuestionLimit:
          typeof cfg.randomQuestionLimit === 'number' &&
          Number.isFinite(cfg.randomQuestionLimit) &&
          cfg.randomQuestionLimit >= 1
            ? Math.floor(cfg.randomQuestionLimit)
            : cur.randomQuestionLimit,
        paperRole: resolvedPatchedRole,
        sessionMode:
          cfg.sessionMode === 'live_quiz' || entry.sessionMode === 'live_quiz'
            ? 'live_quiz'
            : cur.sessionMode || 'exam',
        parentPaperId: cfgParentId,
        parentPaperTestCode: cfgParentCode,
        parentPaperTitle:
          (typeof cfg.parentPaperTitle === 'string' && cfg.parentPaperTitle.trim()) ||
          cur.parentPaperTitle,
        slotName:
          (typeof cfg.slotName === 'string' && cfg.slotName.trim()) ||
          entry.slotName ||
          cur.slotName,
        questionsSyncedAt:
          (typeof cfg.questionsSyncedAt === 'string' && cfg.questionsSyncedAt.trim()) ||
          cur.questionsSyncedAt,
        questionsUpdatedAt:
          (typeof cfg.questionsUpdatedAt === 'string' && cfg.questionsUpdatedAt.trim()) ||
          cur.questionsUpdatedAt,
        questions: nextQuestions,
        allowedStudents: nextStudents,
        totalMarks:
          nextQuestions.length > 0
            ? calculateExamTotalMarks(nextQuestions)
            : Number(entry.totalMarks) || Number(cfg.totalMarks) || cur.totalMarks,
      };
      exams[existingIdx] = patched;
      writeExams(exams);

      // Re-normalize any existing submissions for this exam when questions are newly hydrated or updated
      if (shouldUpdateQuestions && nextQuestions.length > 0) {
        const allSubs = readSubmissions();
        let subsChanged = false;
        const nextSubs = allSubs.map((sub) => {
          if (sub.examId !== patched.id) return sub;
          const prevSheetTotal = sub.totalMarksObtained;
          const hasManual = Object.values(sub.answers || {}).some(
            (r) => r.evaluationState === 'manual_graded'
          );
          const reEvaluated = evaluateSubmissionAgainstExam(patched, sub);
          reEvaluated.status = sub.status;
          reEvaluated.liveStatus = sub.liveStatus;
          reEvaluated.submittedAt = sub.submittedAt;
          reEvaluated.clanName = sub.clanName;
          reEvaluated.syncSeq = sub.syncSeq;
          reEvaluated.lastSyncedAt = sub.lastSyncedAt;
          if (
            sub.source === 'sheet_sync' &&
            !hasManual &&
            prevSheetTotal > 0 &&
            reEvaluated.totalMarksObtained === 0
          ) {
            reEvaluated.totalMarksObtained = prevSheetTotal;
            reEvaluated.percentage =
              reEvaluated.maxMarks > 0
                ? Number(
                    Math.max(0, (reEvaluated.totalMarksObtained / reEvaluated.maxMarks) * 100).toFixed(2)
                  )
                : 0;
            reEvaluated.passed = reEvaluated.percentage >= patched.passingPercentage;
          }
          subsChanged = true;
          return reEvaluated;
        });
        if (subsChanged) {
          writeSubmissions(nextSubs);
        }
      }

      return { exam: patched, created: false };
    }

    const questions = parsedQuestions;
    const allowedStudents = parsedStudents;

    const scheduleParts = String(entry.scheduleWindow || '09:00 - 11:00')
      .split('-')
      .map((s) => s.trim());
    const now = new Date().toISOString();

    const hydratedHasSessionEvidence =
      Boolean((entry.resultTabName || '').trim()) ||
      (entry.attended || 0) > 0 ||
      (entry.eligibleStudents || 0) > 0 ||
      cfg.sessionMode === 'live_quiz' ||
      entry.sessionMode === 'live_quiz' ||
      Boolean(entry.geoLockEnabled || cfg.geoLockEnabled) ||
      Boolean(entry.passcodeLockEnabled || cfg.passcodeLockEnabled);

    const hydratedPaperRole: 'paper' | 'slot' =
      cfg.paperRole === 'slot' || entry.paperRole === 'slot'
        ? 'slot'
        : cfg.paperRole === 'paper' || entry.paperRole === 'paper'
          ? 'paper'
          : hydratedHasSessionEvidence
            ? 'slot'
            : 'paper';

    const hydrated: Exam = {
      id: crypto.randomUUID(),
      slug: slugify(entry.examName || entry.testCode || 'exam'),
      testCode: entry.testCode || String(cfg.testCode || ''),
      title: entry.examName || String(cfg.examName || 'Imported Examination'),
      subject: String(cfg.subject || 'General Assessment'),
      description: String(cfg.description || ''),
      instructions: String(
        cfg.instructions ||
          'Read each question carefully. Your answers auto-save periodically. Click Submit when finished.'
      ),
      durationMinutes: Math.max(1, Number(cfg.durationMinutes) || 30),
      passingPercentage: Math.min(100, Math.max(0, Number(cfg.passingPercentage) || 40)),
      status: questions.length > 0 ? 'open' : 'draft',
      distributionType: 'html',
      shuffleQuestions: cfg.shuffleQuestions !== false,
      randomQuestionLimit:
        typeof cfg.randomQuestionLimit === 'number' &&
        Number.isFinite(cfg.randomQuestionLimit) &&
        cfg.randomQuestionLimit >= 1
          ? Math.floor(cfg.randomQuestionLimit)
          : undefined,
      randomizeOptions: cfg.randomizeOptions !== false,
      showResultToStudent: cfg.showResultToStudent !== false,
      showTopicToStudent: cfg.showTopicToStudent !== false,
      examDate: entry.examDate || now.slice(0, 10),
      windowStart: String(cfg.windowStart || scheduleParts[0] || '09:00'),
      windowEnd: String(cfg.windowEnd || scheduleParts[1] || '11:00'),
      department: String(cfg.department || DEFAULT_DEPARTMENT_SHEET.department),
      facultyId: entry.facultyId || String(cfg.facultyId || 'FAC01'),
      subSheetName:
        hydratedPaperRole === 'slot'
          ? entry.resultTabName ||
            (typeof cfg.subSheetName === 'string' && cfg.subSheetName.trim()
              ? cfg.subSheetName.trim()
              : undefined)
          : undefined,
      spreadsheetId: String(cfg.spreadsheetId || DEFAULT_DEPARTMENT_SHEET.spreadsheetId),
      scriptUrl: DEFAULT_DEPARTMENT_SHEET.scriptUrl,
      deploymentId: DEFAULT_DEPARTMENT_SHEET.deploymentId,
      subSheetSyncStatus: 'created',
      driveFolderId: entry.driveFolderId,
      googleDocName: entry.googleDocName,
      googleDocId: entry.googleDocId,
      googleDocUrl: entry.googleDocId
        ? `https://docs.google.com/document/d/${entry.googleDocId}/edit`
        : undefined,
      configFileId: entry.configFileId,
      logbookSyncedAt: now,
      logbookAttended:
        typeof entry.attended === 'number' && Number.isFinite(entry.attended)
          ? Math.max(0, entry.attended)
          : 0,
      logbookAverageMark:
        typeof entry.averageMark === 'number' && Number.isFinite(entry.averageMark)
          ? entry.averageMark
          : 0,
      logbookHighestMark:
        typeof entry.highestMark === 'number' && Number.isFinite(entry.highestMark)
          ? entry.highestMark
          : 0,
      logbookEligibleStudents:
        typeof entry.eligibleStudents === 'number' && Number.isFinite(entry.eligibleStudents)
          ? Math.max(0, entry.eligibleStudents)
          : 0,
      allowedStudents,
      timeLockEnabled:
        typeof cfg.timeLockEnabled === 'boolean'
          ? cfg.timeLockEnabled
          : entry.timeLockEnabled !== false,
      geoLockEnabled:
        typeof cfg.geoLockEnabled === 'boolean'
          ? cfg.geoLockEnabled
          : Boolean(entry.geoLockEnabled),
      geoLatitude:
        typeof cfg.geoLatitude === 'number' && Number.isFinite(cfg.geoLatitude)
          ? cfg.geoLatitude
          : typeof entry.geoLatitude === 'number' && Number.isFinite(entry.geoLatitude)
            ? entry.geoLatitude
            : undefined,
      geoLongitude:
        typeof cfg.geoLongitude === 'number' && Number.isFinite(cfg.geoLongitude)
          ? cfg.geoLongitude
          : typeof entry.geoLongitude === 'number' && Number.isFinite(entry.geoLongitude)
            ? entry.geoLongitude
            : undefined,
      geoRadiusMeters:
        typeof cfg.geoRadiusMeters === 'number' && Number.isFinite(cfg.geoRadiusMeters)
          ? Math.min(300, Math.max(100, Math.round(cfg.geoRadiusMeters)))
          : typeof entry.geoRadiusMeters === 'number' && Number.isFinite(entry.geoRadiusMeters)
            ? Math.min(300, Math.max(100, Math.round(entry.geoRadiusMeters)))
            : 200,
      passcodeLockEnabled:
        typeof cfg.passcodeLockEnabled === 'boolean'
          ? cfg.passcodeLockEnabled
          : Boolean(entry.passcodeLockEnabled),
      examPasscode:
        typeof cfg.examPasscode === 'string' && cfg.examPasscode.trim()
          ? cfg.examPasscode.trim()
          : typeof entry.examPasscode === 'string' && entry.examPasscode.trim()
            ? entry.examPasscode.trim()
            : undefined,
      questions,
      totalMarks:
        questions.length > 0
          ? calculateExamTotalMarks(questions)
          : Number(entry.totalMarks) || 0,
      paperRole: hydratedPaperRole,
      sessionMode:
        cfg.sessionMode === 'live_quiz' || entry.sessionMode === 'live_quiz' ? 'live_quiz' : 'exam',
      parentPaperId:
        (typeof cfg.parentPaperId === 'string' && cfg.parentPaperId.trim()) ||
        (() => {
          const pc =
            (typeof cfg.parentPaperTestCode === 'string' && cfg.parentPaperTestCode.trim()) ||
            entry.parentPaperTestCode;
          return pc
            ? exams.find(
                (ex) =>
                  ex.paperRole !== 'slot' &&
                  (ex.testCode || '').trim().toLowerCase() === pc.trim().toLowerCase()
              )?.id
            : undefined;
        })(),
      parentPaperTestCode:
        (typeof cfg.parentPaperTestCode === 'string' && cfg.parentPaperTestCode.trim()) ||
        entry.parentPaperTestCode ||
        undefined,
      parentPaperTitle:
        (typeof cfg.parentPaperTitle === 'string' && cfg.parentPaperTitle.trim()) || undefined,
      slotName:
        (typeof cfg.slotName === 'string' && cfg.slotName.trim()) ||
        entry.slotName ||
        undefined,
      questionsSyncedAt:
        (typeof cfg.questionsSyncedAt === 'string' && cfg.questionsSyncedAt.trim()) || undefined,
      questionsUpdatedAt:
        (typeof cfg.questionsUpdatedAt === 'string' && cfg.questionsUpdatedAt.trim()) || now,
      createdByEmail: '',
      createdByName: entry.facultyName || 'Faculty',
      createdAt: entry.createdDate || now,
      updatedAt: now,
    };

    writeExams([hydrated, ...exams]);
    return { exam: hydrated, created: true };
  },

  reconcileExamsWithLogbook(entries: LogbookEntry[]): { removedCount: number } {
    const activeTabs = new Set(
      entries
        .map((e) => (e.resultTabName || '').trim().toLowerCase())
        .filter(Boolean)
    );
    const activeCodes = new Set(
      entries
        .map((e) => (e.testCode || '').trim().toLowerCase())
        .filter(Boolean)
    );

    const exams = readExams();
    const keptIds = new Set<string>();
    const keptExams = exams.filter((ex) => {
      const tab = (ex.subSheetName || '').trim().toLowerCase();
      const prevTab = (ex.previousSubSheetName || '').trim().toLowerCase();
      const code = (ex.testCode || '').trim().toLowerCase();
      const isPendingFirstSync = ex.subSheetSyncStatus === 'pending' || !ex.logbookSyncedAt;
      const existsInLogbook =
        isPendingFirstSync ||
        (tab && activeTabs.has(tab)) ||
        (prevTab && activeTabs.has(prevTab)) ||
        (code && activeCodes.has(code));
      if (existsInLogbook) {
        keptIds.add(ex.id);
      }
      return existsInLogbook;
    });

    const removedCount = exams.length - keptExams.length;
    if (removedCount > 0) {
      writeExams(keptExams);
      const submissions = readSubmissions().filter((s) => keptIds.has(s.examId));
      writeSubmissions(submissions);
    }
    return { removedCount };
  },

  getPublicOverviewFromLogbook(entries: LogbookEntry[]) {
    this.reconcileExamsWithLogbook(entries);
    const exams = readExams();
    const slotParentCodes = new Set(
      entries
        .filter((e) => e.paperRole === 'slot' && e.parentPaperTestCode)
        .map((e) => (e.parentPaperTestCode as string).trim().toLowerCase())
    );
    const slotParentIds = new Set(
      exams
        .filter((e) => e.paperRole === 'slot' && e.parentPaperId)
        .map((e) => e.parentPaperId as string)
    );

    const mappedItems = entries.map((entry) => {
      const targetTab = (entry.resultTabName || '').trim().toLowerCase();
      const targetCode = (entry.testCode || '').trim().toLowerCase();
      const matched = exams.find(
        (ex) =>
          (targetTab && (ex.subSheetName || '').trim().toLowerCase() === targetTab) ||
          (targetCode && (ex.testCode || '').trim().toLowerCase() === targetCode)
      );
      const effectiveMatchedQCount = matched
        ? typeof matched.randomQuestionLimit === 'number' &&
          matched.randomQuestionLimit >= 1 &&
          matched.randomQuestionLimit < matched.questions.length
          ? Math.floor(matched.randomQuestionLimit)
          : matched.questions.length
        : 0;
      const role: 'paper' | 'slot' =
        entry.paperRole === 'slot' || matched?.paperRole === 'slot' ? 'slot' : 'paper';
      return {
        matched,
        item: {
          id: matched?.id || entry.testCode || entry.resultTabName || entry.examName,
          slug: matched?.slug || entry.testCode || entry.resultTabName || 'exam',
          testCode: entry.testCode || matched?.testCode,
          title: entry.examName || matched?.title || 'Examination',
          subject:
            matched?.subject ||
            (entry.facultyName ? `Faculty: ${entry.facultyName}` : 'General Assessment'),
          description: matched?.description || '',
          durationMinutes: matched?.durationMinutes || 30,
          totalMarks:
            Number(entry.totalMarks) || (matched ? getEffectiveExamTotalMarks(matched) : 0),
          questionCount: effectiveMatchedQCount,
          paperRole: role,
          sessionMode:
            entry.sessionMode === 'live_quiz' || matched?.sessionMode === 'live_quiz'
              ? ('live_quiz' as SessionMode)
              : ('exam' as SessionMode),
          slotName: entry.slotName || matched?.slotName,
          parentPaperTitle: matched?.parentPaperTitle,
          examDate: entry.examDate || matched?.examDate,
          scheduleWindow: entry.scheduleWindow,
        },
      };
    });

    const examPapers = mappedItems
      .filter(({ item }) => item.paperRole !== 'slot')
      .map(({ item }) => item);

    const examSessions = mappedItems
      .filter(({ item, matched }) => {
        if (item.paperRole === 'slot') return true;
        const hasChildSlots =
          (item.testCode && slotParentCodes.has(item.testCode.trim().toLowerCase())) ||
          (matched && slotParentIds.has(matched.id));
        return !hasChildSlots;
      })
      .map(({ item }) => item);

    const openExams = examSessions;

    const totalSubmissions = entries.reduce(
      (sum, entry) => sum + (Number(entry.attended) || 0),
      0
    );

    return {
      openExams,
      examPapers,
      examSessions,
      stats: {
        totalExams: entries.length,
        openExamCount: openExams.length,
        totalSubmissions,
        totalPapers: examPapers.length,
        totalSessions:
          mappedItems.filter(({ item }) => item.paperRole === 'slot').length || examSessions.length,
      },
    };
  },

  listHistoricalStudents(): HistoricalStudentSuggestion[] {
    return buildHistoricalStudentSuggestions({
      exams: readExams(),
      submissions: readSubmissions(),
      sheetDirectory: readSheetStudentDirectory(),
    });
  },
};
