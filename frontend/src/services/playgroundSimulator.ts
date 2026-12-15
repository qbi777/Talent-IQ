import type {
  AllowedStudent,
  DeletionLogEntry,
  Exam,
  LogbookEntry,
  Question,
  QuestionResponseRecord,
  Submission,
} from '../types';
import {
  evaluateSubmissionAgainstExam,
  getEffectiveExamTotalMarks,
  isSubmissionCountedAsOfficial,
} from './evaluationEngine';

export interface PlaygroundSheetResultRow {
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
  rank?: string;
  answers: Record<string, string>;
  questionTypes?: Record<string, string>;
  questionTimes: Record<string, number>;
}

interface FakeStudentProfile {
  name: string;
  registerNumber: string;
  email: string;
  clanName: string;
  accuracy: number;
  deviceName: string;
  browserName: string;
  proctoringNote: string;
}

const DEFAULT_FAKE_STUDENTS: FakeStudentProfile[] = [
  {
    name: 'Aarav Sharma',
    registerNumber: '24CS101',
    email: 'aarav.sharma@talentiq.edu',
    clanName: 'Alpha Hawks',
    accuracy: 0.92,
    deviceName: 'MacBook Pro · macOS',
    browserName: 'Chrome 132',
    proctoringNote: 'Normal',
  },
  {
    name: 'Diya Nair',
    registerNumber: '24CS102',
    email: 'diya.nair@talentiq.edu',
    clanName: 'Nova Titans',
    accuracy: 0.88,
    deviceName: 'Windows 11 · Laptop',
    browserName: 'Edge 131',
    proctoringNote: 'Normal',
  },
  {
    name: 'Rohan Kulkarni',
    registerNumber: '24CS103',
    email: 'rohan.k@talentiq.edu',
    clanName: 'Quantum Owls',
    accuracy: 0.78,
    deviceName: 'Ubuntu Linux · Desktop',
    browserName: 'Chrome 132',
    proctoringNote: 'Normal',
  },
  {
    name: 'Ananya Iyer',
    registerNumber: '24CS104',
    email: 'ananya.iyer@talentiq.edu',
    clanName: 'Cyber Wolves',
    accuracy: 0.84,
    deviceName: 'iPad Air · iPadOS',
    browserName: 'Safari 18',
    proctoringNote: 'Normal',
  },
  {
    name: 'Vikramaditya Rao',
    registerNumber: '24CS105',
    email: 'vikram.rao@talentiq.edu',
    clanName: 'Alpha Hawks',
    accuracy: 0.65,
    deviceName: 'Windows 11 · Desktop',
    browserName: 'Chrome 131',
    proctoringNote: 'Tab Switch (1)',
  },
  {
    name: 'Meera Krishnan',
    registerNumber: '24CS106',
    email: 'meera.k@talentiq.edu',
    clanName: 'Nova Titans',
    accuracy: 0.74,
    deviceName: 'MacBook Air · macOS',
    browserName: 'Safari 18',
    proctoringNote: 'Normal',
  },
  {
    name: 'Siddharth Verma',
    registerNumber: '24CS107',
    email: 'siddharth.v@talentiq.edu',
    clanName: 'Quantum Owls',
    accuracy: 0.56,
    deviceName: 'Android Tablet',
    browserName: 'Chrome Mobile',
    proctoringNote: 'Normal',
  },
  {
    name: 'Kavya Menon',
    registerNumber: '24CS108',
    email: 'kavya.m@talentiq.edu',
    clanName: 'Cyber Wolves',
    accuracy: 0.95,
    deviceName: 'Windows 11 · Laptop',
    browserName: 'Firefox 134',
    proctoringNote: 'Normal',
  },
  {
    name: 'Arjun Deshmukh',
    registerNumber: '24CS109',
    email: 'arjun.d@talentiq.edu',
    clanName: 'Alpha Hawks',
    accuracy: 0.61,
    deviceName: 'Chromebook',
    browserName: 'Chrome 132',
    proctoringNote: 'Normal',
  },
  {
    name: 'Priya Venkatesh',
    registerNumber: '24CS110',
    email: 'priya.v@talentiq.edu',
    clanName: 'Nova Titans',
    accuracy: 0.81,
    deviceName: 'MacBook Pro · macOS',
    browserName: 'Chrome 132',
    proctoringNote: 'Normal',
  },
];

const CLAN_FALLBACKS = ['Alpha Hawks', 'Nova Titans', 'Quantum Owls', 'Cyber Wolves'];

interface SimulatedStudentState {
  profile: FakeStudentProfile;
  submissionId: string;
  joinDelaySteps: number;
  joinedAtMs: number;
  answeredIndices: number[];
  answerRecords: Record<string, QuestionResponseRecord>;
  submittedAtMs: number | null;
  syncSeq: number;
  lastUpdatedAtMs: number;
}

interface SimulatedExamSession {
  exam: Exam;
  startedAtMs: number;
  lastStepAtMs: number;
  students: SimulatedStudentState[];
  timerId: ReturnType<typeof setInterval> | null;
  active: boolean;
}

// Ephemeral in-memory playground state (cleared automatically on page refresh)
const simulatedSessions = new Map<string, SimulatedExamSession>();
const playgroundExamIds = new Set<string>();
const dirtyExamIds = new Set<string>();
const dirtyTestCodes = new Set<string>();
const logbookOverlay = new Map<string, LogbookEntry>();
const deletedTestCodes = new Set<string>();
const deletedTabNames = new Set<string>();
const simulatedDeletionLogs: DeletionLogEntry[] = [];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function seededUnit(seed: string): number {
  const h = hashSeed(seed);
  return (h % 10000) / 10000;
}

function buildProfilesForExam(exam: Exam): FakeStudentProfile[] {
  const roster = exam.allowedStudents || [];
  if (roster.length > 0) {
    return roster.slice(0, 12).map((stu: AllowedStudent, idx: number) => {
      const fallback = DEFAULT_FAKE_STUDENTS[idx % DEFAULT_FAKE_STUDENTS.length];
      return {
        name: stu.name || fallback.name,
        registerNumber: stu.registerNumber || fallback.registerNumber,
        email: stu.email || fallback.email,
        clanName: (stu.clanName || '').trim() || CLAN_FALLBACKS[idx % CLAN_FALLBACKS.length],
        accuracy: 0.52 + ((hashSeed(`${exam.id}:${stu.registerNumber}:${idx}`) % 45) / 100),
        deviceName: fallback.deviceName,
        browserName: fallback.browserName,
        proctoringNote: idx === 4 ? 'Tab Switch (1)' : 'Normal',
      };
    });
  }
  return DEFAULT_FAKE_STUDENTS.slice(0, 8);
}

function getTargetQuestionIndices(exam: Exam): number[] {
  const total = exam.questions.length;
  if (total === 0) return [];
  const limit =
    typeof exam.randomQuestionLimit === 'number' &&
    exam.randomQuestionLimit >= 1 &&
    exam.randomQuestionLimit < total
      ? Math.floor(exam.randomQuestionLimit)
      : total;
  return Array.from({ length: limit }, (_, idx) => idx);
}

function buildSimulatedAnswer(
  exam: Exam,
  question: Question,
  student: FakeStudentProfile,
  qIdx: number
): QuestionResponseRecord {
  const seed = `${exam.id}:${student.registerNumber}:${question.id}:${qIdx}`;
  const roll = seededUnit(seed);
  const shouldGetRight = roll <= student.accuracy;
  const timeSpentSeconds = 4 + (hashSeed(`${seed}:time`) % 15);
  const topic = (question.topic || exam.subject || 'General').trim();

  if (question.type === 'short_answer') {
    const expected = (question.correctTextAnswer || '').trim();
    const textAnswer = shouldGetRight && expected
      ? expected
      : expected
        ? `${expected.split(/\s+/)[0]} concept`
        : `Key concept response for Q${qIdx + 1}`;
    return {
      questionId: question.id,
      topic,
      selectedOptionIds: [],
      textAnswer,
      timeSpentSeconds,
      flagged: false,
      marksAwarded: null,
      isCorrect: null,
      evaluationState: 'pending_manual',
    };
  }

  if (question.type === 'descriptive') {
    const rubric = (question.gradingRubric || question.correctTextAnswer || '').trim();
    const textAnswer = rubric
      ? `Explanation covering ${rubric.slice(0, 90)}${rubric.length > 90 ? '...' : ''}`
      : `Detailed structured answer explaining ${topic} principles and practical application.`;
    return {
      questionId: question.id,
      topic,
      selectedOptionIds: [],
      textAnswer,
      timeSpentSeconds,
      flagged: false,
      marksAwarded: null,
      isCorrect: null,
      evaluationState: 'pending_manual',
    };
  }

  if (question.type === 'multiple_choice') {
    const correctIds = (question.correctOptionIds || []).filter((id) =>
      question.options.some((o) => o.id === id)
    );
    if (shouldGetRight && correctIds.length > 0) {
      return {
        questionId: question.id,
        topic,
        selectedOptionIds: [...correctIds],
        textAnswer: '',
        timeSpentSeconds,
        flagged: false,
        marksAwarded: null,
        isCorrect: null,
        evaluationState: 'unanswered',
      };
    }
    const wrongOpts = question.options.filter((o) => !correctIds.includes(o.id));
    const chosen =
      wrongOpts.length > 0
        ? [wrongOpts[hashSeed(seed) % wrongOpts.length].id]
        : question.options[0]
          ? [question.options[0].id]
          : [];
    return {
      questionId: question.id,
      topic,
      selectedOptionIds: chosen,
      textAnswer: '',
      timeSpentSeconds,
      flagged: false,
      marksAwarded: null,
      isCorrect: null,
      evaluationState: 'unanswered',
    };
  }

  // single_choice or true_false
  const correctIds = (question.correctOptionIds || []).filter((id) =>
    question.options.some((o) => o.id === id)
  );
  let chosenId = '';
  if (shouldGetRight && correctIds.length > 0) {
    chosenId = correctIds[0];
  } else {
    const wrongOpts = question.options.filter((o) => !correctIds.includes(o.id));
    if (wrongOpts.length > 0) {
      chosenId = wrongOpts[hashSeed(seed) % wrongOpts.length].id;
    } else if (question.options.length > 0) {
      chosenId = question.options[0].id;
    }
  }

  return {
    questionId: question.id,
    topic,
    selectedOptionIds: chosenId ? [chosenId] : [],
    textAnswer: '',
    timeSpentSeconds,
    flagged: false,
    marksAwarded: null,
    isCorrect: null,
    evaluationState: 'unanswered',
  };
}

function advanceSessionStep(session: SimulatedExamSession, forceCompleteCount = 0): void {
  const { exam } = session;
  const targetIndices = getTargetQuestionIndices(exam);
  if (targetIndices.length === 0) return;

  const nowMs = Date.now();
  const elapsedSteps = Math.max(1, Math.floor((nowMs - session.startedAtMs) / 1400));

  let anyRemaining = false;
  session.students.forEach((stu, idx) => {
    if (stu.submittedAtMs !== null) return;

    const effectiveElapsed = Math.max(0, elapsedSteps - stu.joinDelaySteps);
    if (effectiveElapsed === 0 && idx >= 3 && forceCompleteCount === 0) {
      anyRemaining = true;
      return;
    }

    if (stu.joinedAtMs === 0) {
      stu.joinedAtMs = nowMs;
    }

    // Answer next 1 question per tick (or up to forceCompleteCount initially)
    const desiredAnswered = Math.min(
      targetIndices.length,
      Math.max(
        stu.answeredIndices.length + (effectiveElapsed > 0 ? 1 : 0),
        forceCompleteCount > 0 && idx < forceCompleteCount
          ? targetIndices.length
          : idx < 3
            ? Math.min(targetIndices.length, 2 + effectiveElapsed)
            : Math.min(targetIndices.length, 1 + effectiveElapsed)
      )
    );

    while (stu.answeredIndices.length < desiredAnswered) {
      const nextPos = stu.answeredIndices.length;
      const qIdx = targetIndices[nextPos];
      const q = exam.questions[qIdx];
      if (!q) break;
      stu.answeredIndices.push(qIdx);
      stu.answerRecords[q.id] = buildSimulatedAnswer(exam, q, stu.profile, qIdx);
      stu.syncSeq += 1;
      stu.lastUpdatedAtMs = nowMs;
    }

    if (stu.answeredIndices.length >= targetIndices.length) {
      stu.submittedAtMs = nowMs;
      stu.syncSeq += 1;
      stu.lastUpdatedAtMs = nowMs;
    } else {
      anyRemaining = true;
    }
  });

  session.lastStepAtMs = nowMs;
  refreshSimulatedLogbookMetrics(session);

  if (!anyRemaining && session.timerId) {
    clearInterval(session.timerId);
    session.timerId = null;
    session.active = false;
  }
}

function buildSubmissionFromStudentState(
  exam: Exam,
  stu: SimulatedStudentState
): Submission | null {
  if (stu.joinedAtMs === 0 && stu.answeredIndices.length === 0) {
    return null;
  }

  const totalTime = Object.values(stu.answerRecords).reduce(
    (sum, r) => sum + (Number(r.timeSpentSeconds) || 0),
    0
  );
  const startedIso = new Date(stu.joinedAtMs || Date.now()).toISOString();
  const isFinished = stu.submittedAtMs !== null;
  const endIso = isFinished ? new Date(stu.submittedAtMs as number).toISOString() : undefined;

  const base: Submission = {
    id: stu.submissionId,
    examId: exam.id,
    studentName: stu.profile.name,
    registerNumber: stu.profile.registerNumber,
    studentEmail: stu.profile.email,
    clanName: stu.profile.clanName,
    status: isFinished ? 'submitted' : 'in_progress',
    liveStatus: isFinished ? 'submitted' : 'in_progress',
    evaluationStatus: 'auto_graded',
    startedAt: startedIso,
    submittedAt: endIso,
    lastSyncedAt: new Date(stu.lastUpdatedAtMs || Date.now()).toISOString(),
    syncSeq: stu.syncSeq,
    totalTimeSpentSeconds: totalTime,
    answers: { ...stu.answerRecords },
    totalMarksObtained: 0,
    maxMarks: getEffectiveExamTotalMarks(exam) || exam.totalMarks || 0,
    percentage: 0,
    passed: false,
    source: 'sheet_sync',
    syncStatus: 'confirmed',
    syncedAt: new Date(stu.lastUpdatedAtMs || Date.now()).toISOString(),
    deviceName: stu.profile.deviceName,
    browserName: stu.profile.browserName,
    proctoringStatus: stu.profile.proctoringNote,
  };

  const evaluated = evaluateSubmissionAgainstExam(exam, base);
  return {
    ...evaluated,
    status: base.status,
    liveStatus: base.liveStatus,
    submittedAt: base.submittedAt,
    clanName: base.clanName,
    syncSeq: base.syncSeq,
    lastSyncedAt: base.lastSyncedAt,
    syncStatus: 'confirmed',
    syncedAt: base.syncedAt,
    source: 'sheet_sync',
    deviceName: base.deviceName,
    browserName: base.browserName,
    proctoringStatus: base.proctoringStatus,
  };
}

function refreshSimulatedLogbookMetrics(session: SimulatedExamSession): void {
  const { exam } = session;
  const subs = session.students
    .map((s) => buildSubmissionFromStudentState(exam, s))
    .filter((s): s is Submission => Boolean(s));
  const official = subs.filter((s) => isSubmissionCountedAsOfficial(s, exam));
  const attended = subs.length;
  const eligible = Math.max(exam.allowedStudents?.length || 0, session.students.length, attended);
  const scores = official.map((s) => s.totalMarksObtained);
  const avg =
    scores.length > 0
      ? Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2))
      : 0;
  const high = scores.length > 0 ? Math.max(...scores) : 0;

  upsertSimulatedLogbookEntry(exam, {
    attended,
    eligibleStudents: eligible,
    notAppeared: Math.max(0, eligible - attended),
    averageMark: avg,
    highestMark: high,
  });
}

function getLogbookOverlayKey(exam: Pick<Exam, 'id' | 'testCode' | 'subSheetName'>): string {
  const code = (exam.testCode || '').trim().toLowerCase();
  const tab = (exam.subSheetName || '').trim().toLowerCase();
  return code ? `code:${code}` : tab ? `tab:${tab}` : `id:${exam.id}`;
}

export function upsertSimulatedLogbookEntry(
  exam: Exam,
  metrics?: Partial<
    Pick<
      LogbookEntry,
      'attended' | 'eligibleStudents' | 'notAppeared' | 'averageMark' | 'highestMark'
    >
  >
): LogbookEntry {
  const key = getLogbookOverlayKey(exam);
  const existing = logbookOverlay.get(key);
  const attended = metrics?.attended ?? existing?.attended ?? exam.logbookAttended ?? 0;
  const eligibleStudents =
    metrics?.eligibleStudents ??
    existing?.eligibleStudents ??
    Math.max(exam.allowedStudents?.length || 0, attended);
  const entry: LogbookEntry = {
    testCode: (exam.testCode || existing?.testCode || '').trim(),
    examName: exam.title,
    facultyId: exam.facultyId || existing?.facultyId || 'FAC01',
    facultyName: exam.createdByName || existing?.facultyName || 'Faculty',
    createdDate: (exam.createdAt || new Date().toISOString()).slice(0, 10),
    examDate: exam.examDate || new Date().toISOString().slice(0, 10),
    scheduleWindow: `${exam.windowStart || '09:00'} - ${exam.windowEnd || '11:00'}`,
    totalMarks: getEffectiveExamTotalMarks(exam) || exam.totalMarks || 0,
    eligibleStudents,
    attended,
    notAppeared: metrics?.notAppeared ?? Math.max(0, eligibleStudents - attended),
    averageMark: metrics?.averageMark ?? existing?.averageMark ?? exam.logbookAverageMark ?? 0,
    highestMark: metrics?.highestMark ?? existing?.highestMark ?? exam.logbookHighestMark ?? 0,
    googleDocName: exam.googleDocName || `${exam.title}_PlaygroundDoc`,
    googleDocId: exam.googleDocId || `playground-doc-${exam.id.slice(0, 8)}`,
    configFileId: exam.configFileId || `playground-cfg-${exam.id.slice(0, 8)}`,
    resultTabName: exam.paperRole === 'slot' ? exam.subSheetName || exam.title : '',
    distributionType: 'HTML (Playground)',
    driveFolderId: exam.driveFolderId || 'playground-folder',
    paperRole: exam.paperRole || 'paper',
    parentPaperTestCode: exam.parentPaperTestCode,
    slotName: exam.slotName,
    sessionMode: exam.sessionMode || 'exam',
    timeLockEnabled: exam.timeLockEnabled,
    geoLockEnabled: exam.geoLockEnabled,
    geoLatitude: exam.geoLatitude,
    geoLongitude: exam.geoLongitude,
    geoRadiusMeters: exam.geoRadiusMeters,
    passcodeLockEnabled: exam.passcodeLockEnabled,
    examPasscode: exam.examPasscode,
  };

  logbookOverlay.set(key, entry);
  if (entry.testCode) {
    deletedTestCodes.delete(entry.testCode.toLowerCase());
  }
  if (entry.resultTabName) {
    deletedTabNames.delete(entry.resultTabName.toLowerCase());
  }
  return entry;
}

export function markExamPlaygroundDirty(exam: Exam): void {
  dirtyExamIds.add(exam.id);
  if (exam.testCode?.trim()) {
    dirtyTestCodes.add(exam.testCode.trim().toLowerCase());
  }
}

export function isExamPlaygroundDirty(params: {
  testCode?: string;
  configFileId?: string;
  googleDocId?: string;
}): boolean {
  if (params.configFileId?.startsWith('playground-cfg-')) return true;
  if (params.googleDocId?.startsWith('playground-doc-')) return true;
  const tc = (params.testCode || '').trim().toLowerCase();
  if (tc && dirtyTestCodes.has(tc)) return true;
  return false;
}

export function registerPlaygroundExam(exam: Exam, startLiveSim = true): void {
  playgroundExamIds.add(exam.id);
  markExamPlaygroundDirty(exam);
  upsertSimulatedLogbookEntry(exam);

  if (startLiveSim && exam.questions.length > 0 && exam.paperRole === 'slot') {
    startOrEnsureLiveSimulation(exam);
  } else if (startLiveSim && exam.questions.length > 0 && exam.sessionMode === 'live_quiz') {
    startOrEnsureLiveSimulation(exam);
  } else if (startLiveSim && exam.questions.length > 0) {
    // Also simulate for newly created standalone papers so users immediately see live students/marks
    startOrEnsureLiveSimulation(exam);
  }
}

export function syncSimulatorWithExamUpdate(exam: Exam): void {
  markExamPlaygroundDirty(exam);
  const existing = simulatedSessions.get(exam.id);
  if (existing) {
    existing.exam = exam;
    if (exam.questions.length > 0 && !existing.timerId && typeof window !== 'undefined') {
      startOrEnsureLiveSimulation(exam);
    } else {
      refreshSimulatedLogbookMetrics(existing);
    }
    return;
  }

  if (playgroundExamIds.has(exam.id)) {
    upsertSimulatedLogbookEntry(exam);
    if (exam.questions.length > 0) {
      startOrEnsureLiveSimulation(exam);
    }
  }
}

export function startOrEnsureLiveSimulation(exam: Exam, forceRestart = false): SimulatedExamSession | null {
  if (exam.questions.length === 0) return null;

  const existing = simulatedSessions.get(exam.id);
  if (existing && !forceRestart) {
    existing.exam = exam;
    return existing;
  }

  if (existing?.timerId) {
    clearInterval(existing.timerId);
  }

  const profiles = buildProfilesForExam(exam);
  const nowMs = Date.now();
  const students: SimulatedStudentState[] = profiles.map((profile, idx) => ({
    profile,
    submissionId: `pg-sub-${exam.id.slice(0, 8)}-${idx + 1}`,
    joinDelaySteps: idx < 3 ? 0 : idx < 6 ? idx - 1 : idx,
    joinedAtMs: idx < 3 ? nowMs - (3 - idx) * 2000 : 0,
    answeredIndices: [],
    answerRecords: {},
    submittedAtMs: null,
    syncSeq: 0,
    lastUpdatedAtMs: nowMs,
  }));

  const session: SimulatedExamSession = {
    exam,
    startedAtMs: nowMs - 2000,
    lastStepAtMs: nowMs,
    students,
    timerId: null,
    active: true,
  };

  playgroundExamIds.add(exam.id);
  markExamPlaygroundDirty(exam);

  // Immediately populate initial 2 finished/progress students so Results & Leaderboard aren't empty on first frame
  advanceSessionStep(session, 2);

  if (typeof window !== 'undefined') {
    session.timerId = setInterval(() => {
      advanceSessionStep(session, 0);
    }, 1500);
  }

  simulatedSessions.set(exam.id, session);
  return session;
}

export function stopAndDeletePlaygroundExam(exam: Exam, reason?: string): DeletionLogEntry {
  const session = simulatedSessions.get(exam.id);
  if (session?.timerId) {
    clearInterval(session.timerId);
    session.timerId = null;
  }
  simulatedSessions.delete(exam.id);
  playgroundExamIds.delete(exam.id);
  dirtyExamIds.add(exam.id);

  const tcLower = (exam.testCode || '').trim().toLowerCase();
  const tabLower = (exam.subSheetName || '').trim().toLowerCase();
  if (tcLower) {
    deletedTestCodes.add(tcLower);
    dirtyTestCodes.add(tcLower);
  }
  if (tabLower) {
    deletedTabNames.add(tabLower);
  }

  for (const [k, entry] of logbookOverlay.entries()) {
    if (
      (tcLower && entry.testCode.trim().toLowerCase() === tcLower) ||
      (tabLower && entry.resultTabName.trim().toLowerCase() === tabLower) ||
      k === `id:${exam.id}`
    ) {
      logbookOverlay.delete(k);
    }
  }

  const deletionEntry: DeletionLogEntry = {
    deletedAt: new Date().toISOString(),
    entityType:
      exam.sessionMode === 'live_quiz'
        ? 'LiveQuiz'
        : exam.paperRole === 'slot'
          ? 'Session'
          : 'Paper',
    testCode: exam.testCode || '',
    examTitle: exam.title,
    slotName: exam.slotName,
    parentTestCode: exam.parentPaperTestCode,
    deletedByName: exam.createdByName || 'Faculty',
    deletedById: exam.facultyId || 'FAC01',
    deletedByEmail: exam.createdByEmail || '',
    deletedByRole: 'faculty',
    department: exam.department || 'DemoDepartmentName01',
    resultTabName: exam.subSheetName || '',
    eligibleStudents: exam.allowedStudents?.length || 0,
    attended: exam.logbookAttended || 0,
    driveCleaned: 'Playground Simulated',
    note: reason || 'Deleted in Playground Session (No Google Sheet Changes)',
  };
  simulatedDeletionLogs.unshift(deletionEntry);
  return deletionEntry;
}

export function isExamSimulatedInPlayground(examId: string): boolean {
  return simulatedSessions.has(examId) || playgroundExamIds.has(examId);
}

export function isSimulationActivelyTicking(examId: string): boolean {
  return Boolean(simulatedSessions.get(examId)?.active);
}

export function getSimulatedSubmissionsForExam(exam: Exam): Submission[] {
  const session = simulatedSessions.get(exam.id);
  if (!session) return [];
  session.exam = exam;
  advanceSessionStep(session, 0);
  return session.students
    .map((s) => buildSubmissionFromStudentState(exam, s))
    .filter((s): s is Submission => Boolean(s));
}

export function applyManualGradeToSimulator(updatedSub: Submission): void {
  const session = simulatedSessions.get(updatedSub.examId);
  if (!session) return;
  const student = session.students.find((s) => s.submissionId === updatedSub.id);
  if (!student) return;
  for (const [qid, rec] of Object.entries(updatedSub.answers || {})) {
    if (rec.evaluationState === 'manual_graded') {
      student.answerRecords[qid] = { ...rec };
    }
  }
  refreshSimulatedLogbookMetrics(session);
}

export function mergeSimulatedSubmissionsIntoList(
  exam: Exam,
  currentSubs: Submission[]
): Submission[] {
  const session = simulatedSessions.get(exam.id);
  if (!session) return currentSubs;
  const simSubs = getSimulatedSubmissionsForExam(exam);
  if (simSubs.length === 0) return currentSubs;

  const existingById = new Map(currentSubs.map((s) => [s.id, s]));
  const simIds = new Set(simSubs.map((s) => s.id));
  const nonSim = currentSubs.filter((s) => s.examId !== exam.id || !simIds.has(s.id));

  const mergedSim = simSubs.map((sim) => {
    const existing = existingById.get(sim.id);
    if (!existing) return sim;
    let hasManual = false;
    const nextAnswers: Record<string, QuestionResponseRecord> = { ...sim.answers };
    for (const [qid, rec] of Object.entries(existing.answers || {})) {
      if (rec.evaluationState === 'manual_graded') {
        nextAnswers[qid] = { ...rec };
        hasManual = true;
      }
    }
    if (!hasManual) return sim;
    const reEval = evaluateSubmissionAgainstExam(exam, {
      ...sim,
      answers: nextAnswers,
    });
    return {
      ...reEval,
      status: sim.status,
      liveStatus: sim.liveStatus,
      submittedAt: sim.submittedAt,
      clanName: sim.clanName,
      syncSeq: sim.syncSeq,
      lastSyncedAt: sim.lastSyncedAt,
      syncStatus: 'confirmed' as const,
      source: 'sheet_sync' as const,
    };
  });

  return [...nonSim, ...mergedSim];
}

export function getSimulatedSheetRowsForExam(exam: Exam): PlaygroundSheetResultRow[] | null {
  const session = simulatedSessions.get(exam.id);
  if (!session) return null;
  session.exam = exam;
  advanceSessionStep(session, 0);

  const subs = session.students
    .map((s, idx) => ({
      state: s,
      sub: buildSubmissionFromStudentState(exam, s),
      rowNumber: idx + 2,
    }))
    .filter((item): item is { state: SimulatedStudentState; sub: Submission; rowNumber: number } =>
      Boolean(item.sub)
    );

  // Rank descending by totalMarksObtained, then ascending by timeTaken
  const ranked = [...subs].sort(
    (a, b) =>
      b.sub.totalMarksObtained - a.sub.totalMarksObtained ||
      a.sub.totalTimeSpentSeconds - b.sub.totalTimeSpentSeconds
  );
  const rankMap = new Map<string, string>();
  ranked.forEach((item, idx) => {
    rankMap.set(item.sub.id, String(idx + 1));
  });

  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  return subs.map(({ state, sub, rowNumber }) => {
    const answers: Record<string, string> = {};
    const questionTypes: Record<string, string> = {};
    const questionTimes: Record<string, number> = {};

    exam.questions.forEach((q, qIdx) => {
      const qKey = `Q${String(qIdx + 1).padStart(2, '0')}`;
      const rec = sub.answers[q.id];
      questionTypes[qKey] = (q.topic || q.type || 'General').trim();
      questionTimes[qKey] = rec?.timeSpentSeconds ?? 0;

      if (!rec) {
        answers[qKey] = state.submittedAtMs !== null ? 'Not Served' : 'Unanswered';
        return;
      }

      if (q.type === 'short_answer' || q.type === 'descriptive') {
        answers[qKey] = rec.textAnswer?.trim() || 'Unanswered';
        return;
      }

      const selectedLabels = (rec.selectedOptionIds || []).map((optId) => {
        const oi = q.options.findIndex((o) => o.id === optId);
        return oi >= 0 ? letters[oi] || optId : optId;
      });
      if (selectedLabels.length === 0) {
        answers[qKey] = 'Unanswered';
      } else if (rec.isCorrect === true) {
        answers[qKey] = `Correct (${selectedLabels.join(';')})`;
      } else if (rec.isCorrect === false) {
        answers[qKey] = `Wrong (${selectedLabels.join(';')})`;
      } else {
        answers[qKey] = selectedLabels.join(';');
      }
    });

    return {
      rowNumber,
      studentName: sub.studentName,
      studentMail: sub.studentEmail || '',
      studentId: sub.registerNumber,
      clanName: sub.clanName || '',
      totalMark: sub.totalMarksObtained,
      timeTaken: sub.totalTimeSpentSeconds,
      startTime: sub.startedAt,
      endTime: sub.submittedAt || '',
      deviceName: sub.deviceName || 'Web',
      browserName: sub.browserName || 'Chrome',
      proctoringStatus: sub.proctoringStatus || 'Normal',
      liveStatus: sub.liveStatus || (sub.status === 'submitted' ? 'Submitted' : 'In Progress'),
      syncSeq: sub.syncSeq || 1,
      lastSyncedAt: sub.lastSyncedAt || new Date().toISOString(),
      rank: rankMap.get(sub.id) || '',
      answers,
      questionTypes,
      questionTimes,
    };
  });
}

export function mergePlaygroundLogbookEntries(remoteEntries: LogbookEntry[]): LogbookEntry[] {
  const filteredRemote = remoteEntries.filter((entry) => {
    const tc = (entry.testCode || '').trim().toLowerCase();
    const tab = (entry.resultTabName || '').trim().toLowerCase();
    if (tc && deletedTestCodes.has(tc)) return false;
    if (tab && deletedTabNames.has(tab)) return false;
    return true;
  });

  // Update active simulation metrics before reading overlay
  for (const session of simulatedSessions.values()) {
    refreshSimulatedLogbookMetrics(session);
  }

  const byKey = new Map<string, LogbookEntry>();
  const keyFor = (e: LogbookEntry) => {
    const tc = (e.testCode || '').trim().toLowerCase();
    const tab = (e.resultTabName || '').trim().toLowerCase();
    return tc ? `code:${tc}` : tab ? `tab:${tab}` : `name:${e.examName.toLowerCase()}`;
  };

  for (const entry of filteredRemote) {
    byKey.set(keyFor(entry), entry);
  }

  for (const overlay of logbookOverlay.values()) {
    const k = keyFor(overlay);
    const existing = byKey.get(k);
    byKey.set(k, existing ? { ...existing, ...overlay } : overlay);
  }

  return Array.from(byKey.values());
}

export function mergePlaygroundDeletionLogs(remoteLogs: DeletionLogEntry[]): DeletionLogEntry[] {
  return [...simulatedDeletionLogs, ...remoteLogs];
}
