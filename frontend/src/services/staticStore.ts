import type {
  AllowedStudent,
  Exam,
  ExamStatus,
  LogbookEntry,
  PublicExam,
  PublicQuestion,
  Question,
  QuestionResponseRecord,
  Submission,
} from '../types';
import { getCurrentAdmin } from './authSession';
import {
  applyManualGradesToSubmission,
  computeExamStatistics,
  evaluateSubmissionAgainstExam,
} from './evaluationEngine';
import {
  buildSubSheetName,
  DEFAULT_DEPARTMENT_SHEET,
  generateTestCode,
  getDepartmentSheetConfig,
  isLegacyScriptUrl,
  resolveActiveDeploymentId,
  resolveActiveScriptUrl,
  type SheetResultRow,
} from './googleSheetsService';

const EXAMS_STORAGE_KEY = 'talent_iq_static_exams_v1';
const SUBMISSIONS_STORAGE_KEY = 'talent_iq_static_submissions_v1';
const SHARED_PAPER_CACHE_KEY = 'talent_iq_static_shared_papers_v1';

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

    if (!name || !registerNumber || !email || !phoneNumber) continue;
    const regKey = registerNumber.toLowerCase();
    if (seenRegs.has(regKey)) continue;
    seenRegs.add(regKey);

    result.push({
      id: raw.id && typeof raw.id === 'string' ? raw.id : crypto.randomUUID(),
      name,
      registerNumber,
      email,
      phoneNumber,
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
    totalMarks: exam.totalMarks,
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
      const exSubs = submissions.filter((s) => s.examId === ex.id && s.status === 'submitted');
      return {
        ...ex,
        submissionCount: exSubs.length,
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
    const subSheetName =
      (data.subSheetName || '').trim() ||
      buildSubSheetName({
        examTitle: title,
        examDate,
        windowStart,
        windowEnd,
        facultyId,
      });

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
      allowedStudents: sanitizeAllowedStudents(data.allowedStudents),
      questions: Array.isArray(data.questions) ? data.questions : [],
      totalMarks: calculateExamTotalMarks(Array.isArray(data.questions) ? data.questions : []),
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

    const scheduleChanged =
      nextTitle !== current.title ||
      nextExamDate !== current.examDate ||
      nextWindowStart !== current.windowStart ||
      nextWindowEnd !== current.windowEnd ||
      nextFacultyId !== current.facultyId ||
      !current.subSheetName;

    const nextSubSheetName =
      typeof data.subSheetName === 'string' && data.subSheetName.trim()
        ? data.subSheetName.trim()
        : scheduleChanged
          ? buildSubSheetName({
              examTitle: nextTitle,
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
      questions: nextQuestions.map((q, qIdx) => ({ ...q, order: qIdx + 1 })),
      totalMarks: calculateExamTotalMarks(nextQuestions),
      updatedAt: new Date().toISOString(),
    };

    exams[idx] = updated;
    writeExams(exams);
    return updated;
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

  deleteExam(id: string): void {
    const exams = readExams().filter((e) => e.id !== id);
    const submissions = readSubmissions().filter((s) => s.examId !== id);
    writeExams(exams);
    writeSubmissions(submissions);
  },

  getExamResults(examId: string) {
    const exam = this.getAdminExam(examId);
    const submissions = readSubmissions()
      .filter((s) => s.examId === examId && s.status === 'submitted')
      .sort(
        (a, b) =>
          new Date(b.submittedAt || b.startedAt).getTime() -
          new Date(a.submittedAt || a.startedAt).getTime()
      );
    const statistics = computeExamStatistics(exam, submissions);
    return { exam, submissions, statistics };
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
      (s) => s.examId === exam.id && s.status === 'submitted'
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
      (s) => s.examId === exam.id && s.status === 'submitted'
    );
    const statistics = computeExamStatistics(exam, submittedForExam);
    return { submission: evaluated, statistics };
  },

  getPublicOverview() {
    const exams = readExams();
    const submissions = readSubmissions();
    const openExams = exams
      .filter((e) => e.status === 'open')
      .map((e) => ({
        id: e.id,
        slug: e.slug,
        title: e.title,
        subject: e.subject,
        description: e.description,
        durationMinutes: e.durationMinutes,
        totalMarks: e.totalMarks,
        questionCount: e.questions.length,
      }));

    return {
      openExams,
      stats: {
        totalExams: exams.length,
        openExamCount: openExams.length,
        totalSubmissions: submissions.filter((s) => s.status === 'submitted').length,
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
      if (!cleanEmail || !cleanPhone) {
        throw new Error(
          'Full Name, Register Number, Email, and Phone Number are required to verify your eligibility.'
        );
      }
      const matched = localExam.allowedStudents.find(
        (s) =>
          normalizeTextForMatch(s.name) === normalizeTextForMatch(cleanName) &&
          s.registerNumber.trim().toLowerCase() === cleanReg.toLowerCase() &&
          s.email.trim().toLowerCase() === cleanEmail &&
          normalizePhoneForMatch(s.phoneNumber) === normalizePhoneForMatch(cleanPhone)
      );
      if (!matched) {
        throw new Error(
          'Your Name, Register Number, Email, or Phone Number does not match the authorized student roster for this examination.'
        );
      }
    } else if (publicExam.requiresRosterMatch && publicExam.rosterHashes?.length) {
      if (!cleanEmail || !cleanPhone) {
        throw new Error(
          'Full Name, Register Number, Email, and Phone Number are required to verify your eligibility.'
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

    const initialAnswers: Record<string, QuestionResponseRecord> = {};
    for (const q of publicExam.questions) {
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
      maxMarks: publicExam.totalMarks,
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

    const totalQuestionsCount = localExam
      ? localExam.questions.length
      : sharedPaper
        ? sharedPaper.questions.length
        : Object.keys(finalized.answers).length;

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
    rows: SheetResultRow[],
    sheetFound = true
  ): {
    importedCount: number;
    updatedCount: number;
    removedCount: number;
    submissions: Submission[];
    statistics: ReturnType<typeof computeExamStatistics>;
  } {
    const exam = this.getAdminExam(examId);
    const submissions = readSubmissions();
    let importedCount = 0;
    let updatedCount = 0;
    let removedCount = 0;

    if (!sheetFound) {
      const kept = submissions.filter((s) => {
        if (s.examId === exam.id && s.syncStatus !== 'pending_sync') {
          removedCount += 1;
          return false;
        }
        return true;
      });
      if (removedCount > 0) {
        writeSubmissions(kept);
      }
      const exSubs = kept.filter((s) => s.examId === exam.id && s.status === 'submitted');
      return {
        importedCount: 0,
        updatedCount: 0,
        removedCount,
        submissions: exSubs,
        statistics: computeExamStatistics(exam, exSubs),
      };
    }

    const activeRowIds = new Set<string>();
    const activeRowMails = new Set<string>();
    for (const row of rows) {
      const reg = (row.studentId || row.studentMail || row.studentName || '').trim().toLowerCase();
      const mail = (row.studentMail || '').trim().toLowerCase();
      if (reg) activeRowIds.add(reg);
      if (mail) activeRowMails.add(mail);
    }

    for (let i = submissions.length - 1; i >= 0; i--) {
      const s = submissions[i];
      if (s.examId !== exam.id || s.syncStatus === 'pending_sync') continue;
      const sReg = s.registerNumber.trim().toLowerCase();
      const sMail = (s.studentEmail || '').trim().toLowerCase();
      const matchesRow =
        (sReg && activeRowIds.has(sReg)) || (sMail && activeRowMails.has(sMail));
      if (!matchesRow) {
        submissions.splice(i, 1);
        removedCount += 1;
      }
    }

    for (const row of rows) {
      const reg = (row.studentId || row.studentMail || row.studentName || '').trim();
      if (!reg) continue;
      const regLower = reg.toLowerCase();
      const mailLower = (row.studentMail || '').trim().toLowerCase();

      const existingIdx = submissions.findIndex(
        (s) =>
          s.examId === exam.id &&
          (s.registerNumber.trim().toLowerCase() === regLower ||
            (mailLower && (s.studentEmail || '').trim().toLowerCase() === mailLower))
      );

      // Build QuestionResponseRecord mapped by Q01..Qnn -> exam.questions[i].id
      const mappedAnswers: Record<string, QuestionResponseRecord> = {};
      exam.questions.forEach((q, idx) => {
        const canonicalId = `Q${String(idx + 1).padStart(2, '0')}`;
        const rawAns = String(row.answers?.[canonicalId] ?? '').trim();
        const qTime = Math.max(0, Number(row.questionTimes?.[canonicalId]) || 0);

        if (!rawAns || rawAns.toLowerCase() === 'unanswered') {
          mappedAnswers[q.id] = {
            questionId: q.id,
            selectedOptionIds: [],
            textAnswer: '',
            timeSpentSeconds: qTime,
            flagged: false,
            marksAwarded: 0,
            isCorrect: null,
            evaluationState: 'unanswered',
          };
          return;
        }

        if (q.type === 'short_answer' || q.type === 'descriptive') {
          mappedAnswers[q.id] = {
            questionId: q.id,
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

        const tokens = rawAns
          .split(';')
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
          selectedOptionIds: Array.from(new Set(selectedOptionIds)),
          textAnswer: '',
          timeSpentSeconds: qTime,
          flagged: false,
          marksAwarded: null,
          isCorrect: null,
          evaluationState: selectedOptionIds.length > 0 ? 'auto_incorrect' : 'unanswered',
        };
      });

      const baseSub: Submission = {
        id: existingIdx >= 0 ? submissions[existingIdx].id : crypto.randomUUID(),
        examId: exam.id,
        testCode: exam.testCode,
        studentName: row.studentName?.trim() || reg,
        registerNumber: reg,
        studentEmail: row.studentMail?.trim().toLowerCase() || undefined,
        status: 'submitted',
        evaluationStatus: 'auto_graded',
        syncStatus: 'confirmed',
        syncedAt: new Date().toISOString(),
        startedAt: row.startTime || new Date().toISOString(),
        submittedAt: row.endTime || new Date().toISOString(),
        totalTimeSpentSeconds:
          Number(row.timeTaken) ||
          Object.values(mappedAnswers).reduce((sum, r) => sum + (r.timeSpentSeconds || 0), 0),
        answers: mappedAnswers,
        totalMarksObtained: Number(row.totalMark) || 0,
        maxMarks: exam.totalMarks || Number(row.totalMark) || 0,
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

      // Preserve authoritative Google Sheet total mark if external offline HTML scored differently
      if (exam.questions.length === 0 && Number.isFinite(row.totalMark)) {
        evaluated.totalMarksObtained = Number(row.totalMark);
        evaluated.percentage =
          evaluated.maxMarks > 0
            ? Number(((evaluated.totalMarksObtained / evaluated.maxMarks) * 100).toFixed(1))
            : 0;
        evaluated.passed = evaluated.percentage >= exam.passingPercentage;
      }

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
    const exSubs = submissions.filter((s) => s.examId === exam.id && s.status === 'submitted');
    const statistics = computeExamStatistics(exam, exSubs);
    return { importedCount, updatedCount, removedCount, submissions: exSubs, statistics };
  },

  hydrateExamFromDriveConfig(
    entry: LogbookEntry,
    configPayload?: Record<string, unknown> | null
  ): { exam: Exam; created: boolean } {
    const exams = readExams();
    const targetCode = (entry.testCode || '').trim().toLowerCase();
    const targetTab = (entry.resultTabName || '').trim().toLowerCase();

    const existingIdx = exams.findIndex(
      (ex) =>
        (targetTab && (ex.subSheetName || '').trim().toLowerCase() === targetTab) ||
        (targetCode && (ex.testCode || '').trim().toLowerCase() === targetCode)
    );

    const cfg = (configPayload || {}) as Record<string, unknown>;
    const rawQuestions = Array.isArray(cfg.questions) ? cfg.questions : [];
    const parsedQuestions: Question[] = rawQuestions.map((rq, idx) => {
      const item = (rq || {}) as Record<string, unknown>;
      const rawOpts = Array.isArray(item.options) ? item.options : [];
      const options = rawOpts.map((ro) => {
        const opt = (ro || {}) as Record<string, unknown>;
        return {
          id: String(opt.rawId || opt.id || crypto.randomUUID()),
          text: String(opt.text || ''),
        };
      });
      const correctLetter = String(item.correctOption || 'A').trim();
      const letterIdx = /^[A-Z]$/i.test(correctLetter)
        ? correctLetter.toUpperCase().charCodeAt(0) - 65
        : 0;
      const correctOptionIds = Array.isArray(item.correctOptionIds)
        ? item.correctOptionIds.map(String)
        : options[letterIdx]
          ? [options[letterIdx].id]
          : [];

      const qTypeRaw = String(item.type || 'single_choice') as Question['type'];
      const validType: Question['type'] =
        qTypeRaw === 'multiple_choice' ||
        qTypeRaw === 'true_false' ||
        qTypeRaw === 'short_answer' ||
        qTypeRaw === 'descriptive'
          ? qTypeRaw
          : 'single_choice';

      const imgSrc = item.imageDataUri || item.imageUrl;
      return {
        id: String(item.rawId || item.id || crypto.randomUUID()),
        type: validType,
        topic: String(item.topic || item.typeOf || cfg.subject || 'General'),
        prompt: String(item.prompt || item.question || `Question ${idx + 1}`),
        imageUrl: imgSrc ? String(imgSrc) : undefined,
        imageName: item.imageName ? String(item.imageName) : undefined,
        options,
        correctOptionIds,
        correctTextAnswer: item.correctTextAnswer ? String(item.correctTextAnswer) : '',
        gradingRubric: item.gradingRubric ? String(item.gradingRubric) : '',
        explanation: item.explanation ? String(item.explanation) : '',
        marks: Math.max(0, Number(item.marks) || 1),
        negativeMarks: Math.max(0, Number(item.negativeMarks) || 0),
        order: idx + 1,
      };
    });

    const rawStudents = Array.isArray(cfg.allowedStudents) ? cfg.allowedStudents : [];
    const parsedStudents: AllowedStudent[] = sanitizeAllowedStudents(
      rawStudents.map((rs) => {
        const s = (rs || {}) as Record<string, unknown>;
        return {
          name: String(s.name || ''),
          registerNumber: String(s.registerNumber || s.studentId || ''),
          email: String(s.email || ''),
          phoneNumber: String(s.phone || s.phoneNumber || '0000000000'),
        };
      })
    );

    if (existingIdx >= 0) {
      const cur = exams[existingIdx];
      const nextQuestions =
        cur.questions.length === 0 && parsedQuestions.length > 0 ? parsedQuestions : cur.questions;
      const nextStudents =
        (!cur.allowedStudents || cur.allowedStudents.length === 0) && parsedStudents.length > 0
          ? parsedStudents
          : cur.allowedStudents;
      const patched: Exam = {
        ...cur,
        testCode: cur.testCode || entry.testCode,
        googleDocName: cur.googleDocName || entry.googleDocName,
        googleDocId: cur.googleDocId || entry.googleDocId,
        googleDocUrl:
          cur.googleDocUrl ||
          (entry.googleDocId
            ? `https://docs.google.com/document/d/${entry.googleDocId}/edit`
            : undefined),
        configFileId: cur.configFileId || entry.configFileId,
        driveFolderId: cur.driveFolderId || entry.driveFolderId,
        subSheetName: cur.subSheetName || entry.resultTabName,
        logbookSyncedAt: cur.logbookSyncedAt || new Date().toISOString(),
        distributionType: 'html',
        questions: nextQuestions,
        allowedStudents: nextStudents,
        totalMarks:
          nextQuestions.length > 0 ? calculateExamTotalMarks(nextQuestions) : cur.totalMarks,
      };
      exams[existingIdx] = patched;
      writeExams(exams);
      return { exam: patched, created: false };
    }

    const questions = parsedQuestions;
    const allowedStudents = parsedStudents;

    const scheduleParts = String(entry.scheduleWindow || '09:00 - 11:00')
      .split('-')
      .map((s) => s.trim());
    const now = new Date().toISOString();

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
      randomizeOptions: cfg.randomizeOptions !== false,
      showResultToStudent: cfg.showResultToStudent !== false,
      showTopicToStudent: cfg.showTopicToStudent !== false,
      examDate: entry.examDate || now.slice(0, 10),
      windowStart: String(cfg.windowStart || scheduleParts[0] || '09:00'),
      windowEnd: String(cfg.windowEnd || scheduleParts[1] || '11:00'),
      department: String(cfg.department || DEFAULT_DEPARTMENT_SHEET.department),
      facultyId: entry.facultyId || String(cfg.facultyId || 'FAC01'),
      subSheetName: entry.resultTabName,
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
      allowedStudents,
      questions,
      totalMarks:
        questions.length > 0
          ? calculateExamTotalMarks(questions)
          : Number(entry.totalMarks) || 0,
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
      const code = (ex.testCode || '').trim().toLowerCase();
      const existsInLogbook =
        (tab && activeTabs.has(tab)) || (code && activeCodes.has(code));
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
    const openExams = entries.map((entry) => {
      const targetTab = (entry.resultTabName || '').trim().toLowerCase();
      const targetCode = (entry.testCode || '').trim().toLowerCase();
      const matched = exams.find(
        (ex) =>
          (targetTab && (ex.subSheetName || '').trim().toLowerCase() === targetTab) ||
          (targetCode && (ex.testCode || '').trim().toLowerCase() === targetCode)
      );
      return {
        id: matched?.id || entry.testCode || entry.resultTabName || entry.examName,
        slug: matched?.slug || entry.testCode || entry.resultTabName || 'exam',
        title: entry.examName || matched?.title || 'Examination',
        subject: matched?.subject || (entry.facultyName ? `Faculty: ${entry.facultyName}` : 'General Assessment'),
        description: matched?.description || '',
        durationMinutes: matched?.durationMinutes || 30,
        totalMarks: Number(entry.totalMarks) || matched?.totalMarks || 0,
        questionCount: matched?.questions.length || 0,
      };
    });

    const totalSubmissions = entries.reduce(
      (sum, entry) => sum + (Number(entry.attended) || 0),
      0
    );

    return {
      openExams,
      stats: {
        totalExams: entries.length,
        openExamCount: openExams.length,
        totalSubmissions,
      },
    };
  },
};
