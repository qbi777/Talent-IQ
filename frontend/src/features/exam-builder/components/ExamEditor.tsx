import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileDown,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GitBranch,
  Globe,
  ImagePlus,
  Layers,
  LayoutDashboard,
  Loader2,
  Lock,
  Mail,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Settings2,
  ShieldCheck,
  Trash2,
  Trophy,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { adminApi } from '../../../services/api';
import type { DocumentQuestionParseResult } from '../../question-bank/parsers/documentQuestionParser';
import { downloadExamJson, downloadExamPaperHtml } from '../services/exportBundle';
import {
  buildSubSheetName,
  deleteExamFromLogbookAndSheet,
  ensureDepartmentSubSheet,
  fetchExamConfigFromDrive,
  generateTestCode,
  getDepartmentSheetConfig,
  saveDepartmentSheetConfig,
  syncExamToDriveAndLogbook,
  syncRosterToGoogleSheet,
} from '../../../services/integrations/googleSheetsService';
import { downloadEncryptedOfflineExamHtml } from '../services/offlineExamBuilder';
import { compareMasterAndSlotQuestions } from '../../../services/storage/staticStore';
import type { AllowedStudent, DistributionType, Exam, Question, QuestionType } from '../../../types';
import { ConfirmModal } from '../../../shared/components/modals/ConfirmModal';
import { ExamDocumentImportPanel, type DocumentImportMode } from '../../question-bank/components/ExamDocumentImportPanel';
import { GeoSecurityCard } from './GeoSecurityCard';
import { PasscodeSecurityCard } from './PasscodeSecurityCard';
import { ShareExamModal } from './ShareExamModal';
import { StudentRosterManager } from '../../students/components/StudentRosterManager';

interface ExamEditorProps {
  exam: Exam;
  onExamUpdated: (updated: Exam) => void;
  onBack: () => void;
  onDeleted?: (deletedExam: Exam, statusMessage?: string) => void;
  onOpenResults: (examId: string) => void;
  onOpenDashboard?: (examId: string) => void;
  onOpenLiveQuizLeaderboard?: (quizId: string) => void;
  onOpenExamById?: (examId: string) => void;
  onCreateExamFromPaper?: (paperId: string) => void;
  initialShowSlotCreator?: boolean;
  initialShowConvertQuiz?: boolean;
}

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: 'Single Choice',
  multiple_choice: 'Multiple Choice',
  true_false: 'True / False',
  short_answer: 'Short Answer',
  descriptive: 'Descriptive',
};

function createBlankQuestion(type: QuestionType, order: number): Question {
  const optA = { id: crypto.randomUUID(), text: type === 'true_false' ? 'True' : 'Option A' };
  const optB = { id: crypto.randomUUID(), text: type === 'true_false' ? 'False' : 'Option B' };
  const optC = { id: crypto.randomUUID(), text: 'Option C' };
  const optD = { id: crypto.randomUUID(), text: 'Option D' };

  const options =
    type === 'true_false'
      ? [optA, optB]
      : type === 'short_answer' || type === 'descriptive'
        ? []
        : [optA, optB, optC, optD];

  return {
    id: crypto.randomUUID(),
    type,
    prompt: '',
    options,
    correctOptionIds: options.length > 0 ? [options[0].id] : [],
    correctTextAnswer: '',
    gradingRubric: '',
    marks: type === 'descriptive' ? 5 : 2,
    negativeMarks: 0,
    explanation: '',
    order,
  };
}

function buildNextSectionSubSheetName(
  baseName: string,
  existingExams: Array<{ subSheetName?: string }>
): string {
  const cleanBase =
    baseName
      .trim()
      .replace(/_S\d+$/i, '')
      .slice(0, 92) || 'Examination';
  const used = new Set(
    existingExams.map((e) => (e.subSheetName || '').trim().toLowerCase()).filter(Boolean)
  );
  used.add(baseName.trim().toLowerCase());
  for (let counter = 2; counter < 100; counter += 1) {
    const candidate = `${cleanBase}_S${counter}`.slice(0, 99);
    if (!used.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return `${cleanBase}_${Date.now().toString().slice(-4)}`.slice(0, 99);
}

export const ExamEditor: React.FC<ExamEditorProps> = ({
  exam: initialExam,
  onExamUpdated,
  onBack,
  onDeleted,
  onOpenResults,
  onOpenDashboard,
  onOpenLiveQuizLeaderboard,
  onOpenExamById,
  onCreateExamFromPaper,
  initialShowSlotCreator = false,
  initialShowConvertQuiz = false,
}) => {
  const [exam, setExam] = useState<Exam>(initialExam);
  const [allExams, setAllExams] = useState<Exam[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isTogglingStatus, setIsTogglingStatus] = useState(false);
  const [uploadingQuestionId, setUploadingQuestionId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const isInitialSession =
    initialExam.paperRole === 'slot' || initialExam.sessionMode === 'live_quiz';
  const [settingsExpanded, setSettingsExpanded] = useState(
    isInitialSession || initialExam.questions.length === 0
  );
  const [sheetConfigExpanded, setSheetConfigExpanded] = useState(false);
  const [rosterExpanded, setRosterExpanded] = useState(isInitialSession);
  const [questionsExpanded, setQuestionsExpanded] = useState(!isInitialSession);
  const [showDocumentImport, setShowDocumentImport] = useState(false);
  const [lockingQuestionId, setLockingQuestionId] = useState<string | null>(null);
  const [bulkLockAction, setBulkLockAction] = useState<'lock' | 'unlock' | null>(null);
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [isSyncingDriveLogbook, setIsSyncingDriveLogbook] = useState(false);
  const [isReloadingFromDrive, setIsReloadingFromDrive] = useState(false);
  const [isExportingOfflineHtml, setIsExportingOfflineHtml] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);

  // Slot management & Master sync states
  const [slotsExpanded, setSlotsExpanded] = useState(Boolean(initialShowSlotCreator));
  const [showSlotCreator, setShowSlotCreator] = useState(Boolean(initialShowSlotCreator));
  const [slotNameInput, setSlotNameInput] = useState('Slot1');
  const [slotCustomTabInput, setSlotCustomTabInput] = useState('');
  const [slotTestCodeInput, setSlotTestCodeInput] = useState('');
  const [slotExamDate, setSlotExamDate] = useState(
    () => initialExam.examDate || new Date().toISOString().slice(0, 10)
  );
  const [slotStartTime, setSlotStartTime] = useState(() => initialExam.windowStart || '09:00');
  const [slotEndTime, setSlotEndTime] = useState(() => initialExam.windowEnd || '11:00');
  const [slotDuration, setSlotDuration] = useState(() => initialExam.durationMinutes || 30);
  const [slotPassingPct, setSlotPassingPct] = useState(() => initialExam.passingPercentage ?? 40);
  const [slotTimeLockEnabled, setSlotTimeLockEnabled] = useState(
    () => initialExam.timeLockEnabled !== false
  );
  const [slotGeoLockEnabled, setSlotGeoLockEnabled] = useState(false);
  const [slotGeoLatitude, setSlotGeoLatitude] = useState<number | undefined>(undefined);
  const [slotGeoLongitude, setSlotGeoLongitude] = useState<number | undefined>(undefined);
  const [slotGeoRadiusMeters, setSlotGeoRadiusMeters] = useState(200);
  const [slotPasscodeLockEnabled, setSlotPasscodeLockEnabled] = useState(false);
  const [slotExamPasscode, setSlotExamPasscode] = useState('');
  const [slotRandomLimitEnabled, setSlotRandomLimitEnabled] = useState(() =>
    Boolean(initialExam.randomQuestionLimit && initialExam.randomQuestionLimit > 0)
  );
  const [slotRandomQuestionLimit, setSlotRandomQuestionLimit] = useState(() =>
    initialExam.randomQuestionLimit && initialExam.randomQuestionLimit > 0
      ? initialExam.randomQuestionLimit
      : 25
  );
  const [slotRoster, setSlotRoster] = useState<AllowedStudent[]>([]);
  const [isCreatingSlot, setIsCreatingSlot] = useState(false);
  const [syncingSlotId, setSyncingSlotId] = useState<string | null>(null);
  const [showMasterDiffDetails, setShowMasterDiffDetails] = useState(true);
  const [slotCustomTabOverride, setSlotCustomTabOverride] = useState('');
  const [slotCustomTabEnabled, setSlotCustomTabEnabled] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<
    { kind: 'current' } | { kind: 'slot'; slot: Exam } | null
  >(null);
  const [cascadeDeleteSlots, setCascadeDeleteSlots] = useState(false);
  const [isDeletingTarget, setIsDeletingTarget] = useState(false);
  const [questionPendingDelete, setQuestionPendingDelete] = useState<{
    id: string;
    number: number;
    prompt: string;
    marks: number;
  } | null>(null);

  // Convert to Live Quiz modal states
  const [showConvertQuizModal, setShowConvertQuizModal] = useState(false);
  const [quizSlotNameInput, setQuizSlotNameInput] = useState('LiveQuiz');
  const [quizTestCodeInput, setQuizTestCodeInput] = useState('');
  const [quizCustomTabInput, setQuizCustomTabInput] = useState('');
  const [quizExamDate, setQuizExamDate] = useState(
    () => initialExam.examDate || new Date().toISOString().slice(0, 10)
  );
  const [quizStartTime, setQuizStartTime] = useState(() => initialExam.windowStart || '09:00');
  const [quizEndTime, setQuizEndTime] = useState(() => initialExam.windowEnd || '11:00');
  const [quizDuration, setQuizDuration] = useState(() => initialExam.durationMinutes || 30);
  const [quizPassingPct, setQuizPassingPct] = useState(() => initialExam.passingPercentage ?? 40);
  const [quizTimeLockEnabled, setQuizTimeLockEnabled] = useState(
    () => initialExam.timeLockEnabled !== false
  );
  const [quizGeoLockEnabled, setQuizGeoLockEnabled] = useState(false);
  const [quizGeoLatitude, setQuizGeoLatitude] = useState<number | undefined>(undefined);
  const [quizGeoLongitude, setQuizGeoLongitude] = useState<number | undefined>(undefined);
  const [quizGeoRadiusMeters, setQuizGeoRadiusMeters] = useState(200);
  const [quizPasscodeLockEnabled, setQuizPasscodeLockEnabled] = useState(false);
  const [quizExamPasscode, setQuizExamPasscode] = useState('');
  const [quizRandomLimitEnabled, setQuizRandomLimitEnabled] = useState(() =>
    Boolean(initialExam.randomQuestionLimit && initialExam.randomQuestionLimit > 0)
  );
  const [quizRandomQuestionLimit, setQuizRandomQuestionLimit] = useState(() =>
    initialExam.randomQuestionLimit && initialExam.randomQuestionLimit > 0
      ? initialExam.randomQuestionLimit
      : 25
  );
  const [quizRoster, setQuizRoster] = useState<AllowedStudent[]>(
    () => initialExam.allowedStudents || []
  );
  const [quizOpenLeaderboardAfter, setQuizOpenLeaderboardAfter] = useState(true);
  const [isCreatingLiveQuiz, setIsCreatingLiveQuiz] = useState(false);
  const [isBranchingSession, setIsBranchingSession] = useState(false);

  // Track persisted schedule & sub-sheet baseline to detect time changes that alter the sub-sheet name
  const [persistedBaseline, setPersistedBaseline] = useState<{
    examDate: string;
    windowStart: string;
    windowEnd: string;
    subSheetName: string;
    timeLockEnabled: boolean;
    geoLockEnabled: boolean;
    geoLatitude?: number;
    geoLongitude?: number;
    geoRadiusMeters: number;
    passcodeLockEnabled: boolean;
    examPasscode: string;
    rosterSignature: string;
    allowedStudents: AllowedStudent[];
  }>(() => {
    const baseDate = initialExam.examDate || new Date().toISOString().slice(0, 10);
    const baseStart = initialExam.windowStart || '09:00';
    const baseEnd = initialExam.windowEnd || '11:00';
    const baseFaculty = initialExam.facultyId || 'FAC01';
    const isSessionLike =
      initialExam.paperRole === 'slot' ||
      initialExam.sessionMode === 'live_quiz' ||
      Boolean((initialExam.subSheetName || '').trim());
    const baseSheet =
      (initialExam.subSheetName || '').trim() ||
      (isSessionLike
        ? buildSubSheetName({
            examTitle: initialExam.title,
            slotName: initialExam.slotName,
            examDate: baseDate,
            windowStart: baseStart,
            windowEnd: baseEnd,
            facultyId: baseFaculty,
          })
        : '');
    const initialRoster = initialExam.allowedStudents || [];
    return {
      examDate: baseDate,
      windowStart: baseStart,
      windowEnd: baseEnd,
      subSheetName: baseSheet,
      timeLockEnabled: initialExam.timeLockEnabled !== false,
      geoLockEnabled: Boolean(initialExam.geoLockEnabled),
      geoLatitude: initialExam.geoLatitude,
      geoLongitude: initialExam.geoLongitude,
      geoRadiusMeters: initialExam.geoRadiusMeters ?? 200,
      passcodeLockEnabled: Boolean(initialExam.passcodeLockEnabled),
      examPasscode: (initialExam.examPasscode || '').trim(),
      rosterSignature: JSON.stringify(
        initialRoster.map((s) => [s.name, s.registerNumber, s.email, s.phoneNumber, s.clanName || ''])
      ),
      allowedStudents: initialRoster,
    };
  });
  const [scheduleDbChoice, setScheduleDbChoice] = useState<
    'continue_old_rename' | 'create_new_sheet'
  >('continue_old_rename');
  const [pendingSchedulePrompt, setPendingSchedulePrompt] = useState<{
    oldDate: string;
    oldStart: string;
    oldEnd: string;
    newDate: string;
    newStart: string;
    newEnd: string;
    oldSubSheetName: string;
    newSubSheetName: string;
    scheduleChanged: boolean;
    resolve: (choice: 'continue_old_rename' | 'create_new_sheet' | null) => void;
  } | null>(null);

  const refreshAllExams = React.useCallback(async () => {
    try {
      const res = await adminApi.listExams();
      setAllExams(res.exams);
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    setExam(initialExam);
  }, [initialExam]);

  useEffect(() => {
    refreshAllExams();
  }, [refreshAllExams, initialExam.id, initialExam.updatedAt]);

  useEffect(() => {
    const isSession =
      initialExam.paperRole === 'slot' ||
      initialExam.sessionMode === 'live_quiz' ||
      Boolean((initialExam.subSheetName || '').trim());
    setSettingsExpanded(isSession || initialExam.questions.length === 0);
    setRosterExpanded(isSession);
    setQuestionsExpanded(!isSession);
    setShowDocumentImport(false);
    const baseDate = initialExam.examDate || new Date().toISOString().slice(0, 10);
    const baseStart = initialExam.windowStart || '09:00';
    const baseEnd = initialExam.windowEnd || '11:00';
    const baseFaculty = initialExam.facultyId || 'FAC01';
    const baseAutoTab = buildSubSheetName({
      examTitle: initialExam.title,
      slotName: initialExam.slotName,
      examDate: baseDate,
      windowStart: baseStart,
      windowEnd: baseEnd,
      facultyId: baseFaculty,
    });
    const existingSubTab = (initialExam.subSheetName || '').trim();
    const isCustomTab =
      isSession &&
      Boolean(existingSubTab) &&
      existingSubTab.toLowerCase() !== baseAutoTab.toLowerCase();
    setSlotCustomTabEnabled(isCustomTab);
    setSlotCustomTabOverride(existingSubTab || baseAutoTab);
    const baseSheet =
      existingSubTab || (isSession ? baseAutoTab : '');
    const initialRoster = initialExam.allowedStudents || [];
    setPersistedBaseline({
      examDate: baseDate,
      windowStart: baseStart,
      windowEnd: baseEnd,
      subSheetName: baseSheet,
      timeLockEnabled: initialExam.timeLockEnabled !== false,
      geoLockEnabled: Boolean(initialExam.geoLockEnabled),
      geoLatitude: initialExam.geoLatitude,
      geoLongitude: initialExam.geoLongitude,
      geoRadiusMeters: initialExam.geoRadiusMeters ?? 200,
      passcodeLockEnabled: Boolean(initialExam.passcodeLockEnabled),
      examPasscode: (initialExam.examPasscode || '').trim(),
      rosterSignature: JSON.stringify(
        initialRoster.map((s) => [s.name, s.registerNumber, s.email, s.phoneNumber, s.clanName || ''])
      ),
      allowedStudents: initialRoster,
    });
    setScheduleDbChoice('continue_old_rename');
    setSlotNameInput('Slot1');
    setSlotTestCodeInput(
      initialExam.testCode
        ? `${initialExam.testCode}-S1`
        : generateTestCode(allExams.length + 1)
    );
    setSlotExamDate(initialExam.examDate || new Date().toISOString().slice(0, 10));
    setSlotStartTime(initialExam.windowStart || '09:00');
    setSlotEndTime(initialExam.windowEnd || '11:00');
    setSlotDuration(initialExam.durationMinutes || 30);
    setSlotPassingPct(initialExam.passingPercentage ?? 40);
    setSlotTimeLockEnabled(initialExam.timeLockEnabled !== false);
    setSlotGeoLockEnabled(false);
    setSlotGeoLatitude(undefined);
    setSlotGeoLongitude(undefined);
    setSlotGeoRadiusMeters(200);
    setSlotPasscodeLockEnabled(false);
    setSlotExamPasscode('');
    setSlotRandomLimitEnabled(
      Boolean(initialExam.randomQuestionLimit && initialExam.randomQuestionLimit > 0)
    );
    setSlotRandomQuestionLimit(
      initialExam.randomQuestionLimit && initialExam.randomQuestionLimit > 0
        ? initialExam.randomQuestionLimit
        : initialExam.questions.length > 0
          ? Math.min(25, initialExam.questions.length)
          : 25
    );
    setSlotRoster([]);
    if (initialShowSlotCreator) {
      setSlotsExpanded(true);
      setShowSlotCreator(true);
    }
    if (initialShowConvertQuiz) {
      const baseCode = (initialExam.testCode || 'TIQ').trim();
      setQuizSlotNameInput('LiveQuiz');
      setQuizTestCodeInput(`${baseCode}-LQ1`);
      setQuizCustomTabInput('');
      setQuizExamDate(initialExam.examDate || new Date().toISOString().slice(0, 10));
      setQuizStartTime(initialExam.windowStart || '09:00');
      setQuizEndTime(initialExam.windowEnd || '11:00');
      setQuizDuration(initialExam.durationMinutes || 30);
      setQuizTimeLockEnabled(initialExam.timeLockEnabled !== false);
      const hasLimit = Boolean(
        initialExam.randomQuestionLimit && initialExam.randomQuestionLimit > 0
      );
      setQuizRandomLimitEnabled(hasLimit);
      setQuizRandomQuestionLimit(
        hasLimit
           ? Math.max(1, Math.floor(initialExam.randomQuestionLimit!))
           : initialExam.questions.length > 0
             ? Math.min(25, initialExam.questions.length)
             : 25
      );
      setQuizRoster([...(initialExam.allowedStudents || [])]);
      setShowConvertQuizModal(true);
    }
  }, [initialExam.id, initialShowSlotCreator, initialShowConvertQuiz]);

  const isSlotExam = exam.paperRole === 'slot';
  const isSessionStudio =
    isSlotExam ||
    exam.sessionMode === 'live_quiz' ||
    Boolean((exam.subSheetName || '').trim());

  const masterPaper = React.useMemo(() => {
    if (!isSlotExam) return null;
    return (
      allExams.find((e) => exam.parentPaperId && e.id === exam.parentPaperId) ||
      allExams.find(
        (e) =>
          e.paperRole !== 'slot' &&
          exam.parentPaperTestCode &&
          (e.testCode || '').trim().toLowerCase() ===
            exam.parentPaperTestCode.trim().toLowerCase()
      ) ||
      null
    );
  }, [isSlotExam, allExams, exam.parentPaperId, exam.parentPaperTestCode]);

  const masterDiff = React.useMemo(() => {
    if (!isSlotExam || !masterPaper) return null;
    return compareMasterAndSlotQuestions(masterPaper.questions, exam.questions);
  }, [isSlotExam, masterPaper, exam.questions]);

  const childSlots = React.useMemo(() => {
    if (isSlotExam) return [];
    const examCode = (exam.testCode || '').trim().toLowerCase();
    return allExams.filter(
      (e) =>
        e.paperRole === 'slot' &&
        (e.parentPaperId === exam.id ||
          (Boolean(examCode) &&
            (e.parentPaperTestCode || '').trim().toLowerCase() === examCode))
    );
  }, [isSlotExam, allExams, exam.id, exam.testCode]);

  useEffect(() => {
    if (!isSlotExam && childSlots.length > 0) {
      setSlotsExpanded(true);
    }
  }, [isSlotExam, childSlots.length]);

  const randomLimitActive =
    typeof exam.randomQuestionLimit === 'number' && exam.randomQuestionLimit > 0;
  const effectiveRandomLimit = randomLimitActive
    ? Math.max(1, Math.floor(exam.randomQuestionLimit!))
    : 25;
  const totalMarks = exam.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
  const lockedQuestionsCount = exam.questions.filter((q) => Boolean(q.locked)).length;
  const resolvedDeptConfig = getDepartmentSheetConfig(exam.department);
  const effectiveDepartment = exam.department || resolvedDeptConfig.department;
  const effectiveFacultyId = exam.facultyId || 'FAC01';
  const effectiveDate = exam.examDate || new Date().toISOString().slice(0, 10);
  const effectiveStart = exam.windowStart || '09:00';
  const effectiveEnd = exam.windowEnd || '11:00';
  const autoComputedSubSheetName = buildSubSheetName({
    examTitle: exam.title,
    slotName: exam.slotName,
    examDate: effectiveDate,
    windowStart: effectiveStart,
    windowEnd: effectiveEnd,
    facultyId: effectiveFacultyId,
  });
  const computedSubSheetName =
    isSessionStudio && slotCustomTabEnabled && slotCustomTabOverride.trim()
      ? slotCustomTabOverride.trim()
      : autoComputedSubSheetName;
  const newSectionTargetSubSheetName =
    persistedBaseline.subSheetName.trim() &&
    computedSubSheetName.trim().toLowerCase() ===
      persistedBaseline.subSheetName.trim().toLowerCase()
      ? buildNextSectionSubSheetName(persistedBaseline.subSheetName, allExams)
      : computedSubSheetName;

  const currentRosterSignature = JSON.stringify(
    (exam.allowedStudents || []).map((s) => [
      s.name,
      s.registerNumber,
      s.email,
      s.phoneNumber,
      s.clanName || '',
    ])
  );
  const masterHasScheduleOrSecurityEdit =
    !isSlotExam &&
    exam.sessionMode !== 'live_quiz' &&
    (effectiveDate !== persistedBaseline.examDate ||
      effectiveStart !== persistedBaseline.windowStart ||
      effectiveEnd !== persistedBaseline.windowEnd ||
      (exam.timeLockEnabled !== false) !== persistedBaseline.timeLockEnabled ||
      Boolean(exam.geoLockEnabled) !== persistedBaseline.geoLockEnabled ||
      exam.geoLatitude !== persistedBaseline.geoLatitude ||
      exam.geoLongitude !== persistedBaseline.geoLongitude ||
      (exam.geoRadiusMeters ?? 200) !== persistedBaseline.geoRadiusMeters ||
      Boolean(exam.passcodeLockEnabled) !== persistedBaseline.passcodeLockEnabled ||
      (exam.examPasscode || '').trim() !== persistedBaseline.examPasscode);
  const masterHasRosterConfigured =
    !isSlotExam &&
    exam.sessionMode !== 'live_quiz' &&
    ((exam.allowedStudents?.length || 0) > 0 ||
      currentRosterSignature !== persistedBaseline.rosterSignature);
  const masterShouldBranchSession =
    !isSlotExam &&
    exam.sessionMode !== 'live_quiz' &&
    (masterHasScheduleOrSecurityEdit || masterHasRosterConfigured);

  const hasScheduleSubSheetChange =
    (isSlotExam || exam.sessionMode === 'live_quiz' || Boolean(exam.subSheetName)) &&
    Boolean(persistedBaseline.subSheetName.trim()) &&
    persistedBaseline.subSheetName.trim().toLowerCase() !==
      computedSubSheetName.trim().toLowerCase();

  const requestScheduleDatabaseChoice = (params: {
    oldDate: string;
    oldStart: string;
    oldEnd: string;
    newDate: string;
    newStart: string;
    newEnd: string;
    oldSubSheetName: string;
    newSubSheetName: string;
    scheduleChanged: boolean;
  }): Promise<'continue_old_rename' | 'create_new_sheet' | null> => {
    return new Promise((resolve) => {
      setPendingSchedulePrompt({
        ...params,
        resolve,
      });
    });
  };

  const slotCreatorPreviewTab =
    slotCustomTabInput.trim() ||
    buildSubSheetName({
      examTitle: exam.title,
      slotName: slotNameInput.trim() || `Slot-${childSlots.length + 1}`,
      examDate: slotExamDate,
      windowStart: slotStartTime,
      windowEnd: slotEndTime,
      facultyId: effectiveFacultyId,
    });

  const liveQuizCreatorPreviewTab =
    quizCustomTabInput.trim() ||
    buildSubSheetName({
      examTitle: exam.title,
      slotName: quizSlotNameInput.trim() || 'Live Quiz',
      examDate: quizExamDate,
      windowStart: quizStartTime,
      windowEnd: quizEndTime,
      facultyId: effectiveFacultyId,
    });

  const persistExam = async (
    examToSave: Exam = exam,
    options?: { promptDbSectionOnSave?: boolean }
  ): Promise<Exam> => {
    setFeedback(null);
    const targetDepartment =
      (examToSave.department || resolvedDeptConfig.department).trim() ||
      resolvedDeptConfig.department;
    const targetFaculty = (examToSave.facultyId || 'FAC01').trim() || 'FAC01';
    const targetDate = (examToSave.examDate || effectiveDate).trim() || effectiveDate;
    const targetStart = (examToSave.windowStart || effectiveStart).trim() || effectiveStart;
    const targetEnd = (examToSave.windowEnd || effectiveEnd).trim() || effectiveEnd;
    const isSessionLikeSave =
      examToSave.paperRole === 'slot' ||
      examToSave.sessionMode === 'live_quiz' ||
      (examToSave.allowedStudents?.length || 0) > 0 ||
      Boolean((examToSave.subSheetName || '').trim());
    const autoSubSheet = buildSubSheetName({
      examTitle: examToSave.title,
      slotName: examToSave.slotName,
      examDate: targetDate,
      windowStart: targetStart,
      windowEnd: targetEnd,
      facultyId: targetFaculty,
    });
    const baseTargetSubSheet = isSessionLikeSave
      ? slotCustomTabEnabled && slotCustomTabOverride.trim()
        ? slotCustomTabOverride.trim()
        : autoSubSheet
      : undefined;

    const oldSubSheetName = (
      persistedBaseline.subSheetName ||
      examToSave.subSheetName ||
      ''
    ).trim();
    const isSubSheetDifferent =
      isSessionLikeSave &&
      Boolean(baseTargetSubSheet) &&
      Boolean(oldSubSheetName) &&
      oldSubSheetName.toLowerCase() !== (baseTargetSubSheet || '').toLowerCase();

    const shouldAskDbTarget =
      isSessionLikeSave &&
      Boolean(oldSubSheetName) &&
      (isSubSheetDifferent || Boolean(options?.promptDbSectionOnSave));

    const proposedNewSectionSheet = isSessionLikeSave
      ? isSubSheetDifferent && baseTargetSubSheet
        ? baseTargetSubSheet
        : oldSubSheetName
          ? buildNextSectionSubSheetName(oldSubSheetName, allExams)
          : baseTargetSubSheet
      : undefined;

    let chosenDbMode: 'continue_old_rename' | 'create_new_sheet' = scheduleDbChoice;
    if (shouldAskDbTarget && proposedNewSectionSheet) {
      const userChoice = await requestScheduleDatabaseChoice({
        oldDate: persistedBaseline.examDate,
        oldStart: persistedBaseline.windowStart,
        oldEnd: persistedBaseline.windowEnd,
        newDate: targetDate,
        newStart: targetStart,
        newEnd: targetEnd,
        oldSubSheetName,
        newSubSheetName: proposedNewSectionSheet,
        scheduleChanged: isSubSheetDifferent,
      });
      if (!userChoice) {
        throw new Error('__TIQ_SCHEDULE_PROMPT_CANCELLED__');
      }
      chosenDbMode = userChoice;
      setScheduleDbChoice(userChoice);
    }

    const finalTargetSubSheet = isSessionLikeSave
      ? chosenDbMode === 'create_new_sheet'
        ? proposedNewSectionSheet || baseTargetSubSheet
        : isSubSheetDifferent
          ? baseTargetSubSheet
          : oldSubSheetName || baseTargetSubSheet
      : undefined;

    const subSheetTabChanged =
      isSessionLikeSave &&
      Boolean(finalTargetSubSheet) &&
      Boolean(oldSubSheetName) &&
      oldSubSheetName.toLowerCase() !== (finalTargetSubSheet || '').toLowerCase();

    if (
      chosenDbMode === 'create_new_sheet' &&
      finalTargetSubSheet &&
      finalTargetSubSheet !== slotCustomTabOverride &&
      !isSubSheetDifferent
    ) {
      setSlotCustomTabEnabled(true);
      setSlotCustomTabOverride(finalTargetSubSheet);
    }

    setIsSaving(true);
    try {
      let nextSubSheetSyncStatus = examToSave.subSheetSyncStatus;
      let nextSubSheetSyncMessage = examToSave.subSheetSyncMessage;

      if (subSheetTabChanged && finalTargetSubSheet && navigator.onLine) {
        const qOrder = examToSave.questions.map((_, i) => `Q${String(i + 1).padStart(2, '0')}`);
        const sheetRes = await ensureDepartmentSubSheet({
          department: targetDepartment,
          spreadsheetId: examToSave.spreadsheetId || resolvedDeptConfig.spreadsheetId,
          scriptUrl: examToSave.scriptUrl || resolvedDeptConfig.scriptUrl,
          examTitle: examToSave.title,
          slotName: examToSave.slotName,
          examDate: targetDate,
          windowStart: targetStart,
          windowEnd: targetEnd,
          facultyId: targetFaculty,
          subSheetName: finalTargetSubSheet,
          previousSubSheetName: oldSubSheetName,
          subSheetDatabaseMode: chosenDbMode,
          testCode: examToSave.testCode,
          questionIds: qOrder,
        });
        nextSubSheetSyncStatus = sheetRes.status;
        nextSubSheetSyncMessage = sheetRes.message;
      }

      const resolvedSavePaperRole: 'paper' | 'slot' =
        examToSave.paperRole === 'slot' ||
        examToSave.sessionMode === 'live_quiz' ||
        Boolean(finalTargetSubSheet)
          ? 'slot'
          : examToSave.paperRole || 'paper';

      const { exam: saved } = await adminApi.updateExam(examToSave.id, {
        testCode: examToSave.testCode,
        title: examToSave.title,
        subject: examToSave.subject,
        description: examToSave.description,
        instructions: examToSave.instructions,
        durationMinutes: examToSave.durationMinutes,
        passingPercentage: examToSave.passingPercentage,
        distributionType: 'html',
        shuffleQuestions: examToSave.shuffleQuestions,
        randomizeOptions: examToSave.randomizeOptions ?? true,
        randomQuestionLimit: examToSave.randomQuestionLimit,
        showResultToStudent: examToSave.showResultToStudent,
        showTopicToStudent: examToSave.showTopicToStudent ?? true,
        examDate: targetDate,
        windowStart: targetStart,
        windowEnd: targetEnd,
        department: targetDepartment,
        facultyId: targetFaculty,
        subSheetName: finalTargetSubSheet,
        previousSubSheetName: subSheetTabChanged
          ? oldSubSheetName
          : examToSave.previousSubSheetName,
        subSheetDatabaseMode: shouldAskDbTarget
          ? chosenDbMode
          : examToSave.subSheetDatabaseMode,
        spreadsheetId: examToSave.spreadsheetId || resolvedDeptConfig.spreadsheetId,
        scriptUrl: examToSave.scriptUrl || resolvedDeptConfig.scriptUrl,
        deploymentId: examToSave.deploymentId || resolvedDeptConfig.deploymentId,
        subSheetSyncStatus: nextSubSheetSyncStatus,
        subSheetSyncMessage: nextSubSheetSyncMessage,
        driveFolderId: examToSave.driveFolderId,
        driveFolderUrl: examToSave.driveFolderUrl,
        googleDocName: examToSave.googleDocName,
        googleDocId: examToSave.googleDocId,
        googleDocUrl: examToSave.googleDocUrl,
        configFileId: examToSave.configFileId,
        logbookSyncedAt: examToSave.logbookSyncedAt,
        timeLockEnabled: examToSave.timeLockEnabled !== false,
        geoLockEnabled: Boolean(examToSave.geoLockEnabled),
        geoLatitude: examToSave.geoLatitude,
        geoLongitude: examToSave.geoLongitude,
        geoRadiusMeters: examToSave.geoRadiusMeters ?? 200,
        passcodeLockEnabled: Boolean(examToSave.passcodeLockEnabled),
        examPasscode: examToSave.passcodeLockEnabled
          ? examToSave.examPasscode?.trim() || undefined
          : undefined,
        allowedStudents: examToSave.allowedStudents || [],
        questions: examToSave.questions,
        paperRole: resolvedSavePaperRole,
        sessionMode: examToSave.sessionMode || 'exam',
        parentPaperId: examToSave.parentPaperId,
        parentPaperTestCode: examToSave.parentPaperTestCode,
        parentPaperTitle: examToSave.parentPaperTitle,
        slotName: examToSave.slotName,
        questionsUpdatedAt: examToSave.questionsUpdatedAt,
        questionsSyncedAt: examToSave.questionsSyncedAt,
      });
      const savedRoster = saved.allowedStudents || [];
      setPersistedBaseline({
        examDate: targetDate,
        windowStart: targetStart,
        windowEnd: targetEnd,
        subSheetName: saved.subSheetName || finalTargetSubSheet || '',
        timeLockEnabled: saved.timeLockEnabled !== false,
        geoLockEnabled: Boolean(saved.geoLockEnabled),
        geoLatitude: saved.geoLatitude,
        geoLongitude: saved.geoLongitude,
        geoRadiusMeters: saved.geoRadiusMeters ?? 200,
        passcodeLockEnabled: Boolean(saved.passcodeLockEnabled),
        examPasscode: (saved.examPasscode || '').trim(),
        rosterSignature: JSON.stringify(
          savedRoster.map((s) => [s.name, s.registerNumber, s.email, s.phoneNumber, s.clanName || ''])
        ),
        allowedStudents: savedRoster,
      });
      setExam(saved);
      onExamUpdated(saved);
      await refreshAllExams();
      return saved;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save examination.';
      if (msg !== '__TIQ_SCHEDULE_PROMPT_CANCELLED__') {
        setFeedback({ type: 'error', message: msg });
      }
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  // Branches a new Examination Session when schedule time/security or students are edited on a Master Paper
  const handleBranchMasterToNewSession = async (): Promise<Exam | null> => {
    setIsBranchingSession(true);
    setFeedback(null);
    try {
      const cleanMasterPaper: Exam = {
        ...exam,
        paperRole: 'paper',
        sessionMode: 'exam',
        examDate: persistedBaseline.examDate,
        windowStart: persistedBaseline.windowStart,
        windowEnd: persistedBaseline.windowEnd,
        timeLockEnabled: persistedBaseline.timeLockEnabled,
        geoLockEnabled: persistedBaseline.geoLockEnabled,
        geoLatitude: persistedBaseline.geoLatitude,
        geoLongitude: persistedBaseline.geoLongitude,
        geoRadiusMeters: persistedBaseline.geoRadiusMeters,
        passcodeLockEnabled: persistedBaseline.passcodeLockEnabled,
        examPasscode: persistedBaseline.examPasscode || undefined,
        allowedStudents: [],
        subSheetName: exam.subSheetName ? undefined : exam.subSheetName,
      };
      const savedMaster = await persistExam(cleanMasterPaper);
      if (navigator.onLine) {
        const masterSync = await syncExamToDriveAndLogbook(savedMaster);
        if (masterSync.ok) {
          await adminApi.updateExam(savedMaster.id, {
            subSheetName: undefined,
            driveFolderId: masterSync.driveFolderId || savedMaster.driveFolderId,
            driveFolderUrl: masterSync.driveFolderUrl || savedMaster.driveFolderUrl,
            googleDocName: masterSync.googleDocName || savedMaster.googleDocName,
            googleDocId: masterSync.googleDocId || savedMaster.googleDocId,
            googleDocUrl: masterSync.googleDocUrl || savedMaster.googleDocUrl,
            configFileId: masterSync.configFileId || savedMaster.configFileId,
            logbookSyncedAt: masterSync.logbookSyncedAt,
            questionsSyncedAt: new Date().toISOString(),
          });
        }
      }

      const nextSlotIndex = childSlots.length + 1;
      const autoSlotName = `Session ${nextSlotIndex}`;
      const baseCode = (savedMaster.testCode || 'TIQ').trim();
      const autoTestCode = `${baseCode}-S${nextSlotIndex}`;
      const sessionRoster = exam.allowedStudents || [];

      const { exam: createdSession } = await adminApi.createSlotFromPaper(savedMaster.id, {
        slotName: autoSlotName,
        testCode: autoTestCode,
        examDate: effectiveDate,
        windowStart: effectiveStart,
        windowEnd: effectiveEnd,
        durationMinutes: exam.durationMinutes,
        passingPercentage: exam.passingPercentage,
        shuffleQuestions: exam.shuffleQuestions,
        randomizeOptions: exam.randomizeOptions ?? true,
        randomQuestionLimit: exam.randomQuestionLimit,
        showResultToStudent: exam.showResultToStudent,
        showTopicToStudent: exam.showTopicToStudent ?? true,
        instructions: exam.instructions,
        timeLockEnabled: exam.timeLockEnabled !== false,
        geoLockEnabled: Boolean(exam.geoLockEnabled),
        geoLatitude: exam.geoLatitude,
        geoLongitude: exam.geoLongitude,
        geoRadiusMeters: exam.geoRadiusMeters ?? 200,
        passcodeLockEnabled: Boolean(exam.passcodeLockEnabled),
        examPasscode: exam.passcodeLockEnabled ? exam.examPasscode : undefined,
        allowedStudents: sessionRoster,
        department: effectiveDepartment,
        facultyId: effectiveFacultyId,
      });

      let finalSession = createdSession;
      let syncOk = false;
      let syncMsg = '';

      if (navigator.onLine) {
        const driveRes = await syncExamToDriveAndLogbook(createdSession);
        if (driveRes.ok) {
          let rosterNote = '';
          if (sessionRoster.length > 0 && driveRes.subSheetSynced === undefined) {
            const rosterRes = await syncRosterToGoogleSheet({
              ...createdSession,
              subSheetName: driveRes.tabName || createdSession.subSheetName,
            });
            if (rosterRes.ok) {
              rosterNote = ` · ${rosterRes.added || sessionRoster.length} student row(s) saved to sheet`;
            }
          }
          const { exam: synced } = await adminApi.updateExam(createdSession.id, {
            subSheetName: driveRes.tabName || createdSession.subSheetName,
            subSheetSyncStatus: driveRes.docError ? 'error' : 'created',
            subSheetSyncMessage: `${driveRes.message}${rosterNote}`,
            driveFolderId: driveRes.driveFolderId || createdSession.driveFolderId,
            driveFolderUrl: driveRes.driveFolderUrl || createdSession.driveFolderUrl,
            googleDocName: driveRes.googleDocName || createdSession.googleDocName,
            googleDocId: driveRes.googleDocId || createdSession.googleDocId,
            googleDocUrl: driveRes.googleDocUrl || createdSession.googleDocUrl,
            configFileId: driveRes.configFileId || createdSession.configFileId,
            logbookSyncedAt: driveRes.logbookSyncedAt || new Date().toISOString(),
            questionsSyncedAt: new Date().toISOString(),
          });
          finalSession = synced;
          syncOk = !driveRes.docError;
          syncMsg = `${driveRes.message}${rosterNote}`;
        } else {
          const fallback = await ensureDepartmentSubSheet({
            department: effectiveDepartment,
            spreadsheetId: createdSession.spreadsheetId || resolvedDeptConfig.spreadsheetId,
            scriptUrl: createdSession.scriptUrl || resolvedDeptConfig.scriptUrl,
            examTitle: createdSession.title,
            slotName: createdSession.slotName,
            examDate: createdSession.examDate || effectiveDate,
            windowStart: createdSession.windowStart || effectiveStart,
            windowEnd: createdSession.windowEnd || effectiveEnd,
            facultyId: createdSession.facultyId || effectiveFacultyId,
            subSheetName: createdSession.subSheetName || computedSubSheetName,
            testCode: createdSession.testCode,
          });
          let rosterSyncOk = fallback.status !== 'error';
          if (rosterSyncOk && sessionRoster.length > 0) {
            const rRes = await syncRosterToGoogleSheet({
              ...createdSession,
              subSheetName: fallback.subSheetName,
            });
            rosterSyncOk = rRes.ok;
          }
          const { exam: synced } = await adminApi.updateExam(createdSession.id, {
            subSheetName: fallback.subSheetName,
            subSheetSyncStatus: rosterSyncOk ? 'created' : 'error',
            subSheetSyncMessage: driveRes.message || fallback.message,
          });
          finalSession = synced;
          syncOk = false;
          syncMsg = driveRes.message || fallback.message;
        }
      }

      await refreshAllExams();
      if (onOpenExamById) {
        onOpenExamById(finalSession.id);
      } else {
        setExam(finalSession);
        onExamUpdated(finalSession);
      }
      setFeedback({
        type: syncOk || !navigator.onLine ? 'success' : 'error',
        message: syncOk
          ? `Created new Examination Session "${finalSession.title}" (${finalSession.testCode}) with ${sessionRoster.length} pre-populated student row(s) in sheet "${finalSession.subSheetName}". Master Paper kept clean (questions, options & answers only).`
          : `Created Examination Session "${finalSession.title}" locally, but Google Data Base sync failed: ${syncMsg}`,
      });
      return finalSession;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create new Examination Session.';
      if (msg !== '__TIQ_SCHEDULE_PROMPT_CANCELLED__') {
        setFeedback({ type: 'error', message: msg });
      }
      return null;
    } finally {
      setIsBranchingSession(false);
    }
  };

  const handleSaveAndSyncDatabase = async () => {
    setFeedback(null);
    if (masterShouldBranchSession) {
      await handleBranchMasterToNewSession();
      return;
    }
    try {
      const saved = await persistExam(exam, { promptDbSectionOnSave: true });
      if (!navigator.onLine) {
        setFeedback({
          type: 'error',
          message:
            'Saved locally in browser storage, but you appear offline. Reconnect to sync with Google Data Base.',
        });
        return;
      }

      const driveRes = await syncExamToDriveAndLogbook(saved);
      if (driveRes.ok) {
        let extraNote = '';
        if (
          (saved.paperRole === 'slot' ||
            saved.sessionMode === 'live_quiz' ||
            (saved.allowedStudents?.length || 0) > 0) &&
          (saved.allowedStudents?.length || 0) > 0 &&
          driveRes.subSheetSynced === undefined
        ) {
          const rosterRes = await syncRosterToGoogleSheet({
            ...saved,
            subSheetName: driveRes.tabName || saved.subSheetName,
          });
          if (rosterRes.ok) {
            extraNote = ` · ${rosterRes.message}`;
          }
        }
        const { exam: synced } = await adminApi.updateExam(saved.id, {
          subSheetName: driveRes.tabName || saved.subSheetName,
          subSheetSyncStatus: driveRes.docError ? 'error' : 'created',
          subSheetSyncMessage: `${driveRes.message}${extraNote}`,
          driveFolderId: driveRes.driveFolderId || saved.driveFolderId,
          driveFolderUrl: driveRes.driveFolderUrl || saved.driveFolderUrl,
          googleDocName: driveRes.googleDocName || saved.googleDocName,
          googleDocId: driveRes.googleDocId || saved.googleDocId,
          googleDocUrl: driveRes.googleDocUrl || saved.googleDocUrl,
          configFileId: driveRes.configFileId || saved.configFileId,
          logbookSyncedAt: driveRes.logbookSyncedAt || new Date().toISOString(),
          questionsSyncedAt: new Date().toISOString(),
        });
        setExam(synced);
        onExamUpdated(synced);
        setFeedback({
          type: driveRes.docError ? 'error' : 'success',
          message: `Saved & synced: ${driveRes.message}${extraNote}`,
        });
        return;
      }

      // Remote createExamRecord failed — try fallback sub-sheet + roster sync if this is a Session
      let fallbackMessage = driveRes.message;
      let fallbackStatus: 'created' | 'pending' | 'error' = 'error';
      if (
        saved.paperRole === 'slot' ||
        saved.sessionMode === 'live_quiz' ||
        (saved.allowedStudents?.length || 0) > 0
      ) {
        const qOrder = saved.questions.map((_, i) => `Q${String(i + 1).padStart(2, '0')}`);
        const fallback = await ensureDepartmentSubSheet({
          department: saved.department || effectiveDepartment,
          spreadsheetId: saved.spreadsheetId || resolvedDeptConfig.spreadsheetId,
          scriptUrl: saved.scriptUrl || resolvedDeptConfig.scriptUrl,
          examTitle: saved.title,
          slotName: saved.slotName,
          examDate: saved.examDate || effectiveDate,
          windowStart: saved.windowStart || effectiveStart,
          windowEnd: saved.windowEnd || effectiveEnd,
          facultyId: saved.facultyId || effectiveFacultyId,
          subSheetName: saved.subSheetName || computedSubSheetName,
          previousSubSheetName: saved.previousSubSheetName,
          subSheetDatabaseMode: saved.subSheetDatabaseMode,
          testCode: saved.testCode,
          questionIds: qOrder,
        });
        if (fallback.status !== 'error' && (saved.allowedStudents?.length || 0) > 0) {
          await syncRosterToGoogleSheet({
            ...saved,
            subSheetName: fallback.subSheetName,
          });
        }
        fallbackStatus =
          fallback.status === 'auto_on_submit' ? 'pending' : fallback.status;
        fallbackMessage = `${driveRes.message} · Fallback sub-sheet: ${fallback.message}`;
      }

      const { exam: updated } = await adminApi.updateExam(saved.id, {
        subSheetSyncStatus: fallbackStatus,
        subSheetSyncMessage: fallbackMessage,
      });
      setExam(updated);
      onExamUpdated(updated);
      setFeedback({
        type: 'error',
        message: `Saved locally, but Google Data Base sync failed: ${fallbackMessage}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save & sync to Google Data Base.';
      if (msg !== '__TIQ_SCHEDULE_PROMPT_CANCELLED__') {
        setFeedback({ type: 'error', message: msg });
      }
    }
  };

  const handleCreateSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSlotName = slotNameInput.trim();
    if (!cleanSlotName) {
      setFeedback({ type: 'error', message: 'Enter a Slot Name to create a session.' });
      return;
    }
    setIsCreatingSlot(true);
    setFeedback(null);
    try {
      // Ensure latest master changes are persisted before cloning into a slot
      const savedMaster = await persistExam(exam);
      const { exam: createdSlot } = await adminApi.createSlotFromPaper(savedMaster.id, {
        slotName: cleanSlotName,
        testCode:
          slotTestCodeInput.trim() ||
          `${savedMaster.testCode || 'TIQ'}-S${childSlots.length + 1}`,
        examDate: slotExamDate,
        windowStart: slotStartTime,
        windowEnd: slotEndTime,
        durationMinutes: slotDuration,
        passingPercentage: Math.min(100, Math.max(0, Number(slotPassingPct) || 0)),
        randomQuestionLimit: slotRandomLimitEnabled
          ? Math.max(1, Math.floor(Number(slotRandomQuestionLimit) || 1))
          : undefined,
        timeLockEnabled: slotTimeLockEnabled,
        geoLockEnabled: slotGeoLockEnabled,
        geoLatitude: slotGeoLockEnabled ? slotGeoLatitude : undefined,
        geoLongitude: slotGeoLockEnabled ? slotGeoLongitude : undefined,
        geoRadiusMeters: slotGeoLockEnabled ? slotGeoRadiusMeters : 200,
        passcodeLockEnabled: slotPasscodeLockEnabled,
        examPasscode: slotPasscodeLockEnabled ? slotExamPasscode.trim() || undefined : undefined,
        allowedStudents: slotRoster,
        department: effectiveDepartment,
        facultyId: effectiveFacultyId,
        customSubSheetName: slotCustomTabInput.trim() || undefined,
      });

      let finalSlot = createdSlot;
      const syncRes = await syncExamToDriveAndLogbook(createdSlot);
      if (syncRes.ok) {
        let rosterNote = '';
        if (slotRoster.length > 0 && syncRes.subSheetSynced === undefined) {
          const rRes = await syncRosterToGoogleSheet({
            ...createdSlot,
            subSheetName: syncRes.tabName || createdSlot.subSheetName,
          });
          if (rRes.ok) {
            rosterNote = ` · ${rRes.added || slotRoster.length} student row(s) pre-populated`;
          }
        }
        const { exam: updatedSlot } = await adminApi.updateExam(createdSlot.id, {
          subSheetName: syncRes.tabName || createdSlot.subSheetName,
          subSheetSyncStatus: syncRes.docError ? 'error' : 'created',
          subSheetSyncMessage: `${syncRes.message}${rosterNote}`,
          driveFolderId: syncRes.driveFolderId || createdSlot.driveFolderId,
          driveFolderUrl: syncRes.driveFolderUrl || createdSlot.driveFolderUrl,
          googleDocName: syncRes.googleDocName || createdSlot.googleDocName,
          googleDocId: syncRes.googleDocId || createdSlot.googleDocId,
          googleDocUrl: syncRes.googleDocUrl || createdSlot.googleDocUrl,
          configFileId: syncRes.configFileId || createdSlot.configFileId,
          logbookSyncedAt: syncRes.logbookSyncedAt || new Date().toISOString(),
          questionsSyncedAt: new Date().toISOString(),
        });
        finalSlot = updatedSlot;
      } else {
        const fallback = await ensureDepartmentSubSheet({
          department: effectiveDepartment,
          spreadsheetId: createdSlot.spreadsheetId || resolvedDeptConfig.spreadsheetId,
          scriptUrl: createdSlot.scriptUrl || resolvedDeptConfig.scriptUrl,
          examTitle: createdSlot.title,
          slotName: createdSlot.slotName,
          examDate: createdSlot.examDate || slotExamDate,
          windowStart: createdSlot.windowStart || slotStartTime,
          windowEnd: createdSlot.windowEnd || slotEndTime,
          facultyId: createdSlot.facultyId || effectiveFacultyId,
          subSheetName: createdSlot.subSheetName || slotCreatorPreviewTab,
          testCode: createdSlot.testCode,
        });
        if (fallback.status !== 'error' && slotRoster.length > 0) {
          await syncRosterToGoogleSheet({
            ...createdSlot,
            subSheetName: fallback.subSheetName,
          });
        }
        const { exam: updatedSlot } = await adminApi.updateExam(createdSlot.id, {
          subSheetName: fallback.subSheetName,
          subSheetSyncStatus: fallback.status,
          subSheetSyncMessage: syncRes.message || fallback.message,
        });
        finalSlot = updatedSlot;
      }

      setSlotNameInput('');
      setSlotCustomTabInput('');
      setSlotTestCodeInput(
        `${savedMaster.testCode || 'TIQ'}-S${childSlots.length + 2}`
      );
      setSlotPassingPct(savedMaster.passingPercentage ?? 40);
      setSlotGeoLockEnabled(false);
      setSlotGeoLatitude(undefined);
      setSlotGeoLongitude(undefined);
      setSlotGeoRadiusMeters(200);
      setSlotPasscodeLockEnabled(false);
      setSlotExamPasscode('');
      setSlotRoster([]);
      setShowSlotCreator(false);
      setSlotsExpanded(true);
      await refreshAllExams();
      onExamUpdated(savedMaster);
      setFeedback({
        type: finalSlot.subSheetSyncStatus === 'error' ? 'error' : 'success',
        message:
          finalSlot.subSheetSyncStatus === 'error'
            ? `Created session "${finalSlot.slotName}" locally, but Google Data Base sync failed: ${finalSlot.subSheetSyncMessage}`
            : `Created session slot "${finalSlot.slotName}" (${finalSlot.testCode}) with dedicated Data Base tab "${finalSlot.subSheetName}"${
                slotRoster.length > 0
                  ? ` and ${slotRoster.length} student row(s) pre-populated`
                  : ''
              }.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to create exam session slot.',
      });
    } finally {
      setIsCreatingSlot(false);
    }
  };

  const openConvertToLiveQuizModal = () => {
    const liveSeq = childSlots.filter((s) => s.sessionMode === 'live_quiz').length + 1;
    const baseCode = (exam.testCode || 'TIQ').trim();
    setQuizSlotNameInput(liveSeq === 1 ? 'Live Quiz' : `Live Quiz ${liveSeq}`);
    setQuizTestCodeInput(`${baseCode}-LQ${liveSeq}`);
    setQuizCustomTabInput('');
    setQuizExamDate(effectiveDate);
    setQuizStartTime(effectiveStart);
    setQuizEndTime(effectiveEnd);
    setQuizDuration(exam.durationMinutes || 30);
    setQuizPassingPct(exam.passingPercentage ?? 40);
    setQuizTimeLockEnabled(exam.timeLockEnabled !== false);
    setQuizGeoLockEnabled(Boolean(exam.geoLockEnabled));
    setQuizGeoLatitude(exam.geoLatitude);
    setQuizGeoLongitude(exam.geoLongitude);
    setQuizGeoRadiusMeters(exam.geoRadiusMeters ?? 200);
    setQuizPasscodeLockEnabled(Boolean(exam.passcodeLockEnabled));
    setQuizExamPasscode(exam.examPasscode || '');
    setQuizRandomLimitEnabled(randomLimitActive);
    setQuizRandomQuestionLimit(
      randomLimitActive
        ? effectiveRandomLimit
        : exam.questions.length > 0
          ? Math.min(25, exam.questions.length)
          : 25
    );
    setQuizRoster([...(exam.allowedStudents || [])]);
    setShowConvertQuizModal(true);
  };

  const handleCreateLiveQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanQuizName = quizSlotNameInput.trim() || 'Live Quiz';
    setIsCreatingLiveQuiz(true);
    setFeedback(null);
    try {
      const savedSource = await persistExam(exam);
      const { exam: createdQuiz } = await adminApi.createLiveQuizFromPaper(savedSource.id, {
        quizName: cleanQuizName,
        testCode:
          quizTestCodeInput.trim() ||
          `${savedSource.testCode || 'TIQ'}-LQ${childSlots.length + 1}`,
        examDate: quizExamDate,
        windowStart: quizStartTime,
        windowEnd: quizEndTime,
        durationMinutes: quizDuration,
        passingPercentage: Math.min(100, Math.max(0, Number(quizPassingPct) || 0)),
        randomQuestionLimit: quizRandomLimitEnabled
          ? Math.max(1, Math.floor(Number(quizRandomQuestionLimit) || 1))
          : undefined,
        timeLockEnabled: quizTimeLockEnabled,
        geoLockEnabled: quizGeoLockEnabled,
        geoLatitude: quizGeoLockEnabled ? quizGeoLatitude : undefined,
        geoLongitude: quizGeoLockEnabled ? quizGeoLongitude : undefined,
        geoRadiusMeters: quizGeoLockEnabled ? quizGeoRadiusMeters : 200,
        passcodeLockEnabled: quizPasscodeLockEnabled,
        examPasscode: quizPasscodeLockEnabled ? quizExamPasscode.trim() || undefined : undefined,
        allowedStudents: quizRoster,
        department: effectiveDepartment,
        facultyId: effectiveFacultyId,
        customSubSheetName: quizCustomTabInput.trim() || undefined,
      });

      let finalQuiz = createdQuiz;
      const syncRes = await syncExamToDriveAndLogbook(createdQuiz);
      if (syncRes.ok) {
        if (quizRoster.length > 0 && syncRes.subSheetSynced === undefined) {
          await syncRosterToGoogleSheet({
            ...createdQuiz,
            subSheetName: syncRes.tabName || createdQuiz.subSheetName,
          });
        }
        const { exam: updatedQuiz } = await adminApi.updateExam(createdQuiz.id, {
          subSheetName: syncRes.tabName || createdQuiz.subSheetName,
          subSheetSyncStatus: syncRes.docError ? 'error' : 'created',
          subSheetSyncMessage: syncRes.message,
          driveFolderId: syncRes.driveFolderId || createdQuiz.driveFolderId,
          driveFolderUrl: syncRes.driveFolderUrl || createdQuiz.driveFolderUrl,
          googleDocName: syncRes.googleDocName || createdQuiz.googleDocName,
          googleDocId: syncRes.googleDocId || createdQuiz.googleDocId,
          googleDocUrl: syncRes.googleDocUrl || createdQuiz.googleDocUrl,
          configFileId: syncRes.configFileId || createdQuiz.configFileId,
          logbookSyncedAt: syncRes.logbookSyncedAt || new Date().toISOString(),
          questionsSyncedAt: new Date().toISOString(),
        });
        finalQuiz = updatedQuiz;
      } else {
        const fallback = await ensureDepartmentSubSheet({
          department: effectiveDepartment,
          spreadsheetId: createdQuiz.spreadsheetId || resolvedDeptConfig.spreadsheetId,
          scriptUrl: createdQuiz.scriptUrl || resolvedDeptConfig.scriptUrl,
          examTitle: createdQuiz.title,
          slotName: createdQuiz.slotName,
          examDate: createdQuiz.examDate || quizExamDate,
          windowStart: createdQuiz.windowStart || quizStartTime,
          windowEnd: createdQuiz.windowEnd || quizEndTime,
          facultyId: createdQuiz.facultyId || effectiveFacultyId,
          subSheetName: createdQuiz.subSheetName || liveQuizCreatorPreviewTab,
          testCode: createdQuiz.testCode,
        });
        if (fallback.status !== 'error' && quizRoster.length > 0) {
          await syncRosterToGoogleSheet({
            ...createdQuiz,
            subSheetName: fallback.subSheetName,
          });
        }
        const { exam: updatedQuiz } = await adminApi.updateExam(createdQuiz.id, {
          subSheetName: fallback.subSheetName,
          subSheetSyncStatus: fallback.status,
          subSheetSyncMessage: syncRes.message || fallback.message,
        });
        finalQuiz = updatedQuiz;
      }

      setShowConvertQuizModal(false);
      await refreshAllExams();
      onExamUpdated(savedSource);
      setFeedback({
        type: finalQuiz.subSheetSyncStatus === 'error' ? 'error' : 'success',
        message:
          finalQuiz.subSheetSyncStatus === 'error'
            ? `Created Live Quiz locally, but Google Data Base sync failed: ${finalQuiz.subSheetSyncMessage}`
            : `Live Quiz session "${finalQuiz.slotName || cleanQuizName}" (${finalQuiz.testCode}) created with 1s exact-cell sync to Data Base tab "${finalQuiz.subSheetName}".`,
      });

      if (quizOpenLeaderboardAfter && onOpenLiveQuizLeaderboard) {
        onOpenLiveQuizLeaderboard(finalQuiz.id);
      } else if (onOpenExamById) {
        onOpenExamById(finalQuiz.id);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to convert into Live Quiz session.',
      });
    } finally {
      setIsCreatingLiveQuiz(false);
    }
  };

  const handleSyncSlotById = async (targetSlotId: string) => {
    setSyncingSlotId(targetSlotId);
    setFeedback(null);
    try {
      if (!isSlotExam) {
        // Persist master first so latest master edits are included
        await persistExam(exam);
      }
      const { exam: synced } = await adminApi.syncSlotFromMaster(targetSlotId);
      let finalSynced = synced;
      if (navigator.onLine) {
        const driveRes = await syncExamToDriveAndLogbook(synced);
        if (driveRes.ok) {
          const { exam: updated } = await adminApi.updateExam(synced.id, {
            subSheetName: driveRes.tabName || synced.subSheetName,
            driveFolderId: driveRes.driveFolderId || synced.driveFolderId,
            driveFolderUrl: driveRes.driveFolderUrl || synced.driveFolderUrl,
            googleDocName: driveRes.googleDocName || synced.googleDocName,
            googleDocId: driveRes.googleDocId || synced.googleDocId,
            googleDocUrl: driveRes.googleDocUrl || synced.googleDocUrl,
            configFileId: driveRes.configFileId || synced.configFileId,
            logbookSyncedAt: driveRes.logbookSyncedAt,
          });
          finalSynced = updated;
        }
      }
      if (finalSynced.id === exam.id) {
        setExam(finalSynced);
        onExamUpdated(finalSynced);
      } else {
        onExamUpdated(exam);
      }
      await refreshAllExams();
      setFeedback({
        type: 'success',
        message: `Synced ${finalSynced.questions.length} question(s) from Master Paper into slot "${finalSynced.slotName || finalSynced.title}" while preserving the slot's roster, schedule, random limit, and Data Base tab "${finalSynced.subSheetName}". Remember to re-download the Offline HTML file for students.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to sync questions from Master Paper.',
      });
    } finally {
      setSyncingSlotId(null);
    }
  };

  const handleConfirmDeleteTarget = async () => {
    if (!deleteTarget) return;
    setIsDeletingTarget(true);
    setFeedback(null);
    try {
      if (deleteTarget.kind === 'slot') {
        const slot = deleteTarget.slot;
        const slotEntityType: 'Slot' | 'LiveQuiz' =
          slot.sessionMode === 'live_quiz' ? 'LiveQuiz' : 'Slot';
        const remoteRes = await deleteExamFromLogbookAndSheet(
          {
            testCode: slot.testCode,
            title: slot.title,
            examName: slot.title,
            subSheetName: slot.subSheetName,
            department: slot.department || effectiveDepartment,
            spreadsheetId: slot.spreadsheetId || resolvedDeptConfig.spreadsheetId,
            scriptUrl: slot.scriptUrl || resolvedDeptConfig.scriptUrl,
            googleDocId: slot.googleDocId,
            configFileId: slot.configFileId,
            driveFolderId: slot.driveFolderId,
            paperRole: 'slot',
            slotName: slot.slotName,
            parentPaperTestCode: slot.parentPaperTestCode || exam.testCode,
            eligibleStudents: slot.allowedStudents?.length || 0,
          },
          {
            entityType: slotEntityType,
            deleteSubSheet: true,
            note: `Session deleted from Master Paper ${exam.testCode || exam.title}`,
          }
        );
        await adminApi.deleteExam(slot.id);
        setDeleteTarget(null);
        await refreshAllExams();
        onExamUpdated(exam);
        setFeedback({
          type: remoteRes.ok ? 'success' : 'error',
          message: `Deleted session "${slot.slotName || slot.title}" (${slot.testCode || slot.subSheetName || 'session'})${
            remoteRes.ok
              ? ' — removed its Department Data Base sub-sheet, Exam_Logbook row, and logged to Deletion_Log.'
              : ` locally, but Data Base sub-sheet deletion failed: ${remoteRes.error || 'Unable to reach Data Base script'}`
          }`,
        });
        return;
      }

      const entityType: 'Slot' | 'Paper' | 'LiveQuiz' =
        exam.sessionMode === 'live_quiz' ? 'LiveQuiz' : isSlotExam ? 'Slot' : 'Paper';
      const shouldCascade = !isSlotExam && cascadeDeleteSlots && childSlots.length > 0;

      if (shouldCascade) {
        await Promise.allSettled(
          childSlots.map((sl) =>
            deleteExamFromLogbookAndSheet(
              {
                testCode: sl.testCode,
                title: sl.title,
                examName: sl.title,
                subSheetName: sl.subSheetName,
                department: sl.department || effectiveDepartment,
                spreadsheetId: sl.spreadsheetId || resolvedDeptConfig.spreadsheetId,
                scriptUrl: sl.scriptUrl || resolvedDeptConfig.scriptUrl,
                googleDocId: sl.googleDocId,
                configFileId: sl.configFileId,
                driveFolderId: sl.driveFolderId,
                paperRole: 'slot',
                slotName: sl.slotName,
                parentPaperTestCode: sl.parentPaperTestCode || exam.testCode,
                eligibleStudents: sl.allowedStudents?.length || 0,
              },
              {
                entityType: sl.sessionMode === 'live_quiz' ? 'LiveQuiz' : 'Slot',
                deleteSubSheet: true,
                note: `Cascade-deleted with Master Paper ${exam.testCode || exam.title}`,
              }
            )
          )
        );
      }

      const deleteSubSheetFlag = isSlotExam || exam.sessionMode === 'live_quiz';
      const mainRemoteRes = await deleteExamFromLogbookAndSheet(
        {
          testCode: exam.testCode,
          title: exam.title,
          examName: exam.title,
          subSheetName: deleteSubSheetFlag ? exam.subSheetName || computedSubSheetName : exam.subSheetName,
          department: exam.department || effectiveDepartment,
          spreadsheetId: exam.spreadsheetId || resolvedDeptConfig.spreadsheetId,
          scriptUrl: exam.scriptUrl || resolvedDeptConfig.scriptUrl,
          googleDocId: exam.googleDocId,
          configFileId: exam.configFileId,
          driveFolderId: exam.driveFolderId,
          paperRole: exam.paperRole || 'paper',
          slotName: exam.slotName,
          parentPaperTestCode: exam.parentPaperTestCode,
          eligibleStudents: exam.allowedStudents?.length || 0,
        },
        {
          entityType,
          deleteSubSheet: deleteSubSheetFlag,
          note: shouldCascade
            ? `Removed Master Paper from usable pool and deleted ${childSlots.length} linked session(s)`
            : !isSlotExam && childSlots.length > 0
              ? `Removed Master Paper from usable pool; kept ${childSlots.length} session(s) & sub-sheets`
              : deleteSubSheetFlag
                ? `Deleted ${entityType} and its Department Data Base sub-sheet`
                : 'Removed Master Paper from usable pool',
        }
      );

      const { detachedSlots } = await adminApi.deleteExam(exam.id, {
        deleteChildSlots: shouldCascade,
      });

      const summaryMsg = `Deleted ${entityType === 'LiveQuiz' ? 'Live Quiz' : entityType === 'Slot' ? 'Examination Session' : 'Exam Paper'} "${exam.title}"${
        shouldCascade
          ? ` along with ${childSlots.length} linked session(s) & sub-sheet(s)`
          : detachedSlots > 0
            ? ` (${detachedSlots} linked session(s) & sub-sheets kept intact)`
            : ''
      }${
        mainRemoteRes.ok
          ? deleteSubSheetFlag
            ? ' — deleted its Department Data Base sub-sheet and logged in Deletion_Log.'
            : ' — removed from usable paper bank & logged in Deletion_Log.'
          : ' locally.'
      }`;

      setDeleteTarget(null);
      if (onDeleted) {
        onDeleted(exam, summaryMsg);
      } else {
        onBack();
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to delete record.',
      });
    } finally {
      setIsDeletingTarget(false);
    }
  };

  const handleSyncSubSheet = async () => {
    setIsSyncingSheet(true);
    setFeedback(null);
    try {
      const saved = await persistExam(exam, { promptDbSectionOnSave: true });
      const dept = saved.department || effectiveDepartment;
      const spreadsheetId = saved.spreadsheetId || resolvedDeptConfig.spreadsheetId;
      const scriptUrl = saved.scriptUrl || resolvedDeptConfig.scriptUrl;
      const deploymentId = saved.deploymentId || resolvedDeptConfig.deploymentId;

      saveDepartmentSheetConfig({
        department: dept,
        spreadsheetId,
        deploymentId,
        scriptUrl,
      });

      const qOrder = saved.questions.map((_, i) => `Q${String(i + 1).padStart(2, '0')}`);
      const syncResult = await ensureDepartmentSubSheet({
        department: dept,
        spreadsheetId,
        scriptUrl,
        examTitle: saved.title,
        slotName: saved.slotName,
        examDate: saved.examDate || effectiveDate,
        windowStart: saved.windowStart || effectiveStart,
        windowEnd: saved.windowEnd || effectiveEnd,
        facultyId: saved.facultyId || effectiveFacultyId,
        subSheetName: saved.subSheetName || computedSubSheetName,
        previousSubSheetName: saved.previousSubSheetName,
        subSheetDatabaseMode: saved.subSheetDatabaseMode,
        testCode: saved.testCode,
        questionIds: qOrder,
      });

      let rosterMsg = '';
      if (syncResult.status !== 'error' && (saved.allowedStudents?.length || 0) > 0) {
        const rosterRes = await syncRosterToGoogleSheet({
          ...saved,
          subSheetName: syncResult.subSheetName,
        });
        if (rosterRes.ok) {
          rosterMsg = ` · ${rosterRes.message}`;
        }
      }

      const { exam: updated } = await adminApi.updateExam(saved.id, {
        subSheetName: syncResult.subSheetName,
        subSheetSyncStatus: syncResult.status,
        subSheetSyncMessage: `${syncResult.message}${rosterMsg}`,
      });
      setExam(updated);
      onExamUpdated(updated);
      setFeedback({
        type: syncResult.status === 'error' ? 'error' : 'success',
        message: `${syncResult.message}${rosterMsg}`,
      });
    } catch (err) {
      if (err instanceof Error && err.message === '__TIQ_SCHEDULE_PROMPT_CANCELLED__') return;
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to sync sub-DataBase.',
      });
    } finally {
      setIsSyncingSheet(false);
    }
  };

  const handleSyncDriveAndLogbook = async () => {
    setIsSyncingDriveLogbook(true);
    setFeedback(null);
    try {
      const saved = await persistExam(exam, { promptDbSectionOnSave: true });
      const res = await syncExamToDriveAndLogbook(saved);
      let extraNote = '';
      if (
        res.ok &&
        (saved.paperRole === 'slot' ||
          saved.sessionMode === 'live_quiz' ||
          (saved.allowedStudents?.length || 0) > 0) &&
        (saved.allowedStudents?.length || 0) > 0 &&
        res.subSheetSynced === undefined
      ) {
        const rosterRes = await syncRosterToGoogleSheet({
          ...saved,
          subSheetName: res.tabName || saved.subSheetName,
        });
        if (rosterRes.ok) {
          extraNote = ` · ${rosterRes.message}`;
        }
      }
      const { exam: updated } = await adminApi.updateExam(saved.id, {
        subSheetName: res.ok ? res.tabName || saved.subSheetName : saved.subSheetName,
        subSheetSyncStatus: res.ok ? (res.docError ? 'error' : 'created') : 'error',
        subSheetSyncMessage: `${res.message}${extraNote}`,
        driveFolderId: res.driveFolderId || saved.driveFolderId,
        driveFolderUrl: res.driveFolderUrl || saved.driveFolderUrl,
        googleDocName: res.googleDocName || saved.googleDocName,
        googleDocId: res.googleDocId || saved.googleDocId,
        googleDocUrl: res.googleDocUrl || saved.googleDocUrl,
        configFileId: res.configFileId || saved.configFileId,
        logbookSyncedAt: res.logbookSyncedAt || (res.ok ? new Date().toISOString() : saved.logbookSyncedAt),
        questionsSyncedAt: res.ok ? new Date().toISOString() : saved.questionsSyncedAt,
      });
      setExam(updated);
      onExamUpdated(updated);
      setFeedback({
        type: res.ok && !res.docError ? 'success' : 'error',
        message: `${res.message}${extraNote}`,
      });
    } catch (err) {
      if (err instanceof Error && err.message === '__TIQ_SCHEDULE_PROMPT_CANCELLED__') return;
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to sync Drive & Logbook.',
      });
    } finally {
      setIsSyncingDriveLogbook(false);
    }
  };

  const handleReloadFromDriveDoc = async () => {
    if (!navigator.onLine) {
      setFeedback({ type: 'error', message: 'Connect to the internet to reload from Google Drive Docs.' });
      return;
    }
    setIsReloadingFromDrive(true);
    setFeedback(null);
    try {
      const cfgRes = await fetchExamConfigFromDrive({
        scriptUrl: exam.scriptUrl || resolvedDeptConfig.scriptUrl,
        configFileId: exam.configFileId,
        googleDocId: exam.googleDocId,
        testCode: exam.testCode,
      });
      if (!cfgRes.ok || (!cfgRes.config && !cfgRes.googleDocText)) {
        setFeedback({
          type: 'error',
          message: cfgRes.error || 'Could not retrieve Drive Config or Google Doc text for this exam.',
        });
        return;
      }
      const hydrated = await adminApi.hydrateExamFromDriveConfig(
        {
          testCode: exam.testCode || '',
          examName: exam.title,
          facultyId: exam.facultyId || 'FAC01',
          facultyName: exam.createdByName || 'Faculty',
          createdDate: (exam.createdAt || '').slice(0, 10),
          examDate: exam.examDate || '',
          scheduleWindow: `${exam.windowStart || '09:00'} - ${exam.windowEnd || '11:00'}`,
          totalMarks: exam.totalMarks,
          eligibleStudents: exam.allowedStudents?.length || 0,
          attended: 0,
          notAppeared: 0,
          averageMark: 0,
          highestMark: 0,
          googleDocName: cfgRes.googleDocName || exam.googleDocName || '',
          googleDocId: cfgRes.googleDocId || exam.googleDocId || '',
          configFileId: cfgRes.configFileId || exam.configFileId || '',
          resultTabName: exam.subSheetName || computedSubSheetName,
          distributionType: 'HTML',
          driveFolderId: exam.driveFolderId,
        },
        cfgRes.config,
        {
          googleDocText: cfgRes.googleDocText,
          forceRefreshQuestions: true,
        }
      );
      setExam(hydrated.exam);
      onExamUpdated(hydrated.exam);
      setFeedback({
        type: 'success',
        message: `Reloaded ${hydrated.exam.questions.length} question(s) and correct answers from Google Doc & Drive Config.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to reload from Google Doc.',
      });
    } finally {
      setIsReloadingFromDrive(false);
    }
  };

  const handleDownloadOfflineExamHtml = async () => {
    setIsExportingOfflineHtml(true);
    setFeedback(null);
    try {
      const saved = await persistExam(exam);
      let latestExam = saved;
      let driveSyncNote = '';
      let hasDocWarning = false;

      if (navigator.onLine) {
        const driveRes = await syncExamToDriveAndLogbook(saved);
        if (driveRes.ok) {
          const { exam: synced } = await adminApi.updateExam(saved.id, {
            subSheetName: driveRes.tabName,
            driveFolderId: driveRes.driveFolderId || saved.driveFolderId,
            driveFolderUrl: driveRes.driveFolderUrl || saved.driveFolderUrl,
            googleDocName: driveRes.googleDocName || saved.googleDocName,
            googleDocId: driveRes.googleDocId || saved.googleDocId,
            googleDocUrl: driveRes.googleDocUrl || saved.googleDocUrl,
            configFileId: driveRes.configFileId || saved.configFileId,
            logbookSyncedAt: driveRes.logbookSyncedAt,
          });
          latestExam = synced;
          setExam(synced);
          onExamUpdated(synced);
          hasDocWarning = Boolean(driveRes.docError);
          driveSyncNote = ` · ${driveRes.message}`;
        }
      }

      const nonSingleObjectiveCount = latestExam.questions.filter(
        (q) =>
          q.type === 'short_answer' ||
          q.type === 'descriptive' ||
          (q.type === 'multiple_choice' && q.correctOptionIds.length > 1)
      ).length;

      const { filename, subSheetName } = await downloadEncryptedOfflineExamHtml(latestExam);
      const extraNote =
        nonSingleObjectiveCount > 0
          ? ` Note: ${nonSingleObjectiveCount} descriptive/multi-answer question(s) were mapped to single-choice format for the offline runner.`
          : '';
      const timeNote =
        latestExam.timeLockEnabled !== false
          ? `Time Lock (${latestExam.examDate || effectiveDate} ${latestExam.windowStart || effectiveStart}–${latestExam.windowEnd || effectiveEnd})`
          : 'Open Anytime (Time Lock Off)';
      const geoNote = latestExam.geoLockEnabled
        ? ` · Location Lock (${latestExam.geoRadiusMeters ?? 200}m via Exam_Logbook)`
        : '';
      const passNote = latestExam.passcodeLockEnabled ? ' · Passcode Lock' : '';
      const randomLimitNote =
        latestExam.randomQuestionLimit && latestExam.randomQuestionLimit > 0
          ? ` · ${Math.min(latestExam.randomQuestionLimit, latestExam.questions.length)}/${latestExam.questions.length} Random Questions`
          : '';
      setFeedback({
        type: hasDocWarning ? 'error' : 'success',
        message: `Generated "${filename}" [${timeNote}${geoNote}${passNote}${randomLimitNote}] (zero coordinates/passcode embedded) → ${subSheetName}.${extraNote}${driveSyncNote}`,
      });
    } catch (err) {
      if (err instanceof Error && err.message === '__TIQ_SCHEDULE_PROMPT_CANCELLED__') return;
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to generate encrypted offline exam HTML.',
      });
    } finally {
      setIsExportingOfflineHtml(false);
    }
  };

  const handleToggleExamStatus = async (targetStatus: 'open' | 'closed' | 'draft') => {
    setIsTogglingStatus(true);
    setFeedback(null);
    try {
      const savedExam = await persistExam(exam);
      const { exam: updated } = await adminApi.updateExamStatus(exam.id, targetStatus);
      const merged: Exam = { ...savedExam, ...updated };
      setExam(merged);
      onExamUpdated(merged);

      let syncNote = '';
      if (targetStatus === 'open') {
        const driveRes = await syncExamToDriveAndLogbook(merged);
        if (driveRes.ok) {
          const { exam: synced } = await adminApi.updateExam(merged.id, {
            subSheetName: driveRes.tabName,
            driveFolderId: driveRes.driveFolderId || merged.driveFolderId,
            driveFolderUrl: driveRes.driveFolderUrl || merged.driveFolderUrl,
            googleDocName: driveRes.googleDocName || merged.googleDocName,
            googleDocId: driveRes.googleDocId || merged.googleDocId,
            googleDocUrl: driveRes.googleDocUrl || merged.googleDocUrl,
            configFileId: driveRes.configFileId || merged.configFileId,
            logbookSyncedAt: driveRes.logbookSyncedAt,
          });
          setExam(synced);
          onExamUpdated(synced);
          syncNote = ` · ${driveRes.message}`;
        }
      }

      setFeedback({
        type: 'success',
        message:
          targetStatus === 'open'
            ? `Examination is now OPEN${syncNote}`
            : 'Examination has been CLOSED to new candidate attempts.',
      });
    } catch (err) {
      if (err instanceof Error && err.message === '__TIQ_SCHEDULE_PROMPT_CANCELLED__') return;
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to update examination status.',
      });
    } finally {
      setIsTogglingStatus(false);
    }
  };

  const addQuestion = (type: QuestionType) => {
    setExam((prev) => ({
      ...prev,
      questions: [...prev.questions, createBlankQuestion(type, prev.questions.length + 1)],
    }));
  };

  const handleImportQuestionsFromDocument = (
    importedQuestions: Question[],
    importMode: DocumentImportMode,
    result: DocumentQuestionParseResult
  ) => {
    const lockedCount = exam.questions.filter((q) => Boolean(q.locked)).length;
    setExam((prev) => {
      const base =
        importMode === 'replace_unlocked'
          ? prev.questions.filter((q) => Boolean(q.locked))
          : prev.questions;
      const combined = [...base, ...importedQuestions].map((q, idx) => ({
        ...q,
        order: idx + 1,
      }));
      return {
        ...prev,
        questions: combined,
      };
    });
    setQuestionsExpanded(true);
    setFeedback({
      type: 'success',
      message:
        importMode === 'replace_unlocked' && lockedCount > 0
          ? `Imported ${importedQuestions.length} question(s) from "${result.fileName}" (${lockedCount} locked question(s) preserved). Click "Save & Sync DataBase" to save changes.`
          : `Added ${importedQuestions.length} question(s) from "${result.fileName}" (${result.summary.totalMarks} marks, ${result.summary.imagesAttached} image(s)). Click "Save & Sync DataBase" to save changes.`,
    });
  };

  const updateQuestion = (questionId: string, patch: Partial<Question>) => {
    setExam((prev) => {
      const target = prev.questions.find((q) => q.id === questionId);
      if (target?.locked) return prev;
      return {
        ...prev,
        questions: prev.questions.map((q) => (q.id === questionId ? { ...q, ...patch } : q)),
      };
    });
  };

  const changeQuestionType = (questionId: string, newType: QuestionType) => {
    setExam((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => {
        if (q.id !== questionId || q.type === newType || q.locked) return q;
        if (newType === 'true_false') {
          const opts = [
            { id: crypto.randomUUID(), text: 'True' },
            { id: crypto.randomUUID(), text: 'False' },
          ];
          return { ...q, type: newType, options: opts, correctOptionIds: [opts[0].id] };
        }
        if (newType === 'short_answer' || newType === 'descriptive') {
          return {
            ...q,
            type: newType,
            options: [],
            correctOptionIds: [],
            negativeMarks: 0,
          };
        }
        const opts =
          q.options.length >= 2 && q.type !== 'true_false'
            ? q.options
            : [
                { id: crypto.randomUUID(), text: 'Option A' },
                { id: crypto.randomUUID(), text: 'Option B' },
                { id: crypto.randomUUID(), text: 'Option C' },
                { id: crypto.randomUUID(), text: 'Option D' },
              ];
        return {
          ...q,
          type: newType,
          options: opts,
          correctOptionIds:
            newType === 'single_choice'
              ? [
                  q.correctOptionIds[0] && opts.some((o) => o.id === q.correctOptionIds[0])
                    ? q.correctOptionIds[0]
                    : opts[0].id,
                ]
              : q.correctOptionIds.filter((id) => opts.some((o) => o.id === id)),
        };
      }),
    }));
  };

  const removeQuestion = (questionId: string) => {
    const qIndex = exam.questions.findIndex((q) => q.id === questionId);
    const target = qIndex >= 0 ? exam.questions[qIndex] : undefined;
    if (!target) return;
    if (target.locked) {
      setFeedback({
        type: 'error',
        message: 'Unlock this question before removing it from the paper.',
      });
      return;
    }
    setQuestionPendingDelete({
      id: target.id,
      number: qIndex + 1,
      prompt: target.prompt || `Question ${qIndex + 1}`,
      marks: target.marks,
    });
  };

  const handleConfirmDeleteQuestion = () => {
    if (!questionPendingDelete) return;
    const targetId = questionPendingDelete.id;
    setExam((prev) => ({
      ...prev,
      questions: prev.questions
        .filter((q) => q.id !== targetId)
        .map((q, idx) => ({ ...q, order: idx + 1 })),
    }));
    setQuestionPendingDelete(null);
  };

  const moveQuestion = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= exam.questions.length) return;
    if (exam.questions[idx]?.locked || exam.questions[target]?.locked) {
      setFeedback({
        type: 'error',
        message: 'Locked questions cannot be reordered until unlocked.',
      });
      return;
    }
    setExam((prev) => {
      const copy = [...prev.questions];
      const temp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = temp;
      return {
        ...prev,
        questions: copy.map((q, i) => ({ ...q, order: i + 1 })),
      };
    });
  };

  const handleUploadImage = async (questionId: string, file: File) => {
    if (exam.questions.find((q) => q.id === questionId)?.locked) return;
    setUploadingQuestionId(questionId);
    setFeedback(null);
    try {
      const uploaded = await adminApi.uploadImage(file);
      updateQuestion(questionId, {
        imageUrl: uploaded.imageUrl,
        imageName: uploaded.imageName,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to attach question image.',
      });
    } finally {
      setUploadingQuestionId(null);
    }
  };

  const toggleOptionCorrect = (question: Question, optionId: string) => {
    if (question.locked) return;
    if (question.type === 'single_choice' || question.type === 'true_false') {
      updateQuestion(question.id, { correctOptionIds: [optionId] });
    } else if (question.type === 'multiple_choice') {
      const exists = question.correctOptionIds.includes(optionId);
      const next = exists
        ? question.correctOptionIds.filter((id) => id !== optionId)
        : [...question.correctOptionIds, optionId];
      updateQuestion(question.id, { correctOptionIds: next });
    }
  };

  const handleToggleQuestionLock = async (question: Question, qIdx: number) => {
    const nextLocked = !Boolean(question.locked);

    if (nextLocked) {
      if (!question.prompt.trim()) {
        setFeedback({
          type: 'error',
          message: `Enter the question prompt for Q${qIdx + 1} before locking it.`,
        });
        return;
      }
      const isObjective =
        question.type === 'single_choice' ||
        question.type === 'multiple_choice' ||
        question.type === 'true_false';
      if (
        isObjective &&
        question.options.length > 0 &&
        !question.correctOptionIds.some((cid) => question.options.some((o) => o.id === cid))
      ) {
        setFeedback({
          type: 'error',
          message: `Select the correct answer option for Q${qIdx + 1} before locking it.`,
        });
        return;
      }
    }

    const nextExam: Exam = {
      ...exam,
      questions: exam.questions.map((q) =>
        q.id === question.id
          ? {
              ...q,
              locked: nextLocked,
              lockedAt: nextLocked ? new Date().toISOString() : undefined,
            }
          : q
      ),
    };

    setLockingQuestionId(question.id);
    setFeedback(null);
    setExam(nextExam);
    try {
      const saved = await persistExam(nextExam);
      if (navigator.onLine) {
        const driveRes = await syncExamToDriveAndLogbook(saved);
        if (driveRes.ok) {
          const { exam: synced } = await adminApi.updateExam(saved.id, {
            subSheetName: driveRes.tabName,
            driveFolderId: driveRes.driveFolderId || saved.driveFolderId,
            driveFolderUrl: driveRes.driveFolderUrl || saved.driveFolderUrl,
            googleDocName: driveRes.googleDocName || saved.googleDocName,
            googleDocId: driveRes.googleDocId || saved.googleDocId,
            googleDocUrl: driveRes.googleDocUrl || saved.googleDocUrl,
            configFileId: driveRes.configFileId || saved.configFileId,
            logbookSyncedAt: driveRes.logbookSyncedAt,
          });
          setExam(synced);
          onExamUpdated(synced);
          setFeedback({
            type: driveRes.docError ? 'error' : 'success',
            message: nextLocked
              ? driveRes.docError
                ? `Q${qIdx + 1} locked locally, but Drive Doc reported: ${driveRes.docError}`
                : `Q${qIdx + 1} locked and saved to Google Doc (${driveRes.googleDocName || synced.title}). Options and correct answer are now protected.`
              : `Q${qIdx + 1} unlocked for editing and synced to Google Doc.`,
          });
        } else {
          setFeedback({
            type: 'success',
            message: nextLocked
              ? `Q${qIdx + 1} locked and saved locally (${driveRes.message}).`
              : `Q${qIdx + 1} unlocked locally (${driveRes.message}).`,
          });
        }
      } else {
        setFeedback({
          type: 'success',
          message: nextLocked
            ? `Q${qIdx + 1} locked and saved locally. Reconnect online to save to Google Doc.`
            : `Q${qIdx + 1} unlocked and saved locally.`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to update question lock state.',
      });
    } finally {
      setLockingQuestionId(null);
    }
  };

  const handleBulkToggleAllQuestionsLock = async (lockAll: boolean) => {
    if (exam.questions.length === 0) return;

    if (lockAll) {
      const missingPromptNums: string[] = [];
      const missingCorrectNums: string[] = [];

      exam.questions.forEach((question, qIdx) => {
        if (!question.prompt.trim()) {
          missingPromptNums.push(`Q${qIdx + 1}`);
        }
        const isObjective =
          question.type === 'single_choice' ||
          question.type === 'multiple_choice' ||
          question.type === 'true_false';
        if (
          isObjective &&
          question.options.length > 0 &&
          !question.correctOptionIds.some((cid) => question.options.some((o) => o.id === cid))
        ) {
          missingCorrectNums.push(`Q${qIdx + 1}`);
        }
      });

      if (missingPromptNums.length > 0) {
        setFeedback({
          type: 'error',
          message: `Enter question prompts for ${missingPromptNums.join(', ')} before locking all questions.`,
        });
        return;
      }
      if (missingCorrectNums.length > 0) {
        setFeedback({
          type: 'error',
          message: `Select the correct answer option for ${missingCorrectNums.join(', ')} before locking all questions.`,
        });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const nextExam: Exam = {
      ...exam,
      questions: exam.questions.map((q) => ({
        ...q,
        locked: lockAll,
        lockedAt: lockAll ? (q.locked && q.lockedAt ? q.lockedAt : nowIso) : undefined,
      })),
    };

    setBulkLockAction(lockAll ? 'lock' : 'unlock');
    setFeedback(null);
    setExam(nextExam);
    try {
      const saved = await persistExam(nextExam);
      const totalCount = saved.questions.length;
      if (navigator.onLine) {
        const driveRes = await syncExamToDriveAndLogbook(saved);
        if (driveRes.ok) {
          const { exam: synced } = await adminApi.updateExam(saved.id, {
            subSheetName: driveRes.tabName,
            driveFolderId: driveRes.driveFolderId || saved.driveFolderId,
            driveFolderUrl: driveRes.driveFolderUrl || saved.driveFolderUrl,
            googleDocName: driveRes.googleDocName || saved.googleDocName,
            googleDocId: driveRes.googleDocId || saved.googleDocId,
            googleDocUrl: driveRes.googleDocUrl || saved.googleDocUrl,
            configFileId: driveRes.configFileId || saved.configFileId,
            logbookSyncedAt: driveRes.logbookSyncedAt,
          });
          setExam(synced);
          onExamUpdated(synced);
          setFeedback({
            type: driveRes.docError ? 'error' : 'success',
            message: lockAll
              ? driveRes.docError
                ? `All ${totalCount} questions locked locally, but Drive Doc reported: ${driveRes.docError}`
                : `All ${totalCount} questions locked and saved to Google Doc (${driveRes.googleDocName || synced.title}).`
              : `All ${totalCount} questions unlocked for editing and synced to Google Doc.`,
          });
        } else {
          setFeedback({
            type: 'success',
            message: lockAll
              ? `All ${totalCount} questions locked and saved locally (${driveRes.message}).`
              : `All ${totalCount} questions unlocked locally (${driveRes.message}).`,
          });
        }
      } else {
        setFeedback({
          type: 'success',
          message: lockAll
            ? `All ${totalCount} questions locked and saved locally. Reconnect online to save to Google Doc.`
            : `All ${totalCount} questions unlocked and saved locally.`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to update bulk question lock state.',
      });
    } finally {
      setBulkLockAction(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 space-y-6">
      {/* Contextual Top Bar */}
      <div className="tiq-top-hero-zone tiq-hero-divider flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-black/[0.08] pb-6">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBack}
            className="tiq-hero-back inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {isSessionStudio ? 'All Examinations' : 'All Question Papers'}
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            {exam.sessionMode === 'live_quiz' ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#0071E3]/30 bg-[#E8F0FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#0071E3]">
                <Radio className="h-3 w-3" />
                Edit Live Quiz · {exam.slotName || '1s Exact-Cell Sync'}
              </span>
            ) : isSessionStudio ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#4285F4]/30 bg-[#E8F0FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1967D2]">
                <GitBranch className="h-3 w-3" />
                Edit Examination · {exam.slotName || 'Session'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-black/[0.1] bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D1D1F]">
                <Layers className="h-3 w-3 text-[#0071E3]" />
                Question Paper Studio
                {childSlots.length > 0 ? ` (${childSlots.length} Session${childSlots.length === 1 ? '' : 's'})` : ''}
              </span>
            )}
            {isSlotExam && masterPaper && onOpenExamById && (
              <button
                type="button"
                onClick={() => onOpenExamById(masterPaper.id)}
                className="inline-flex items-center gap-1 rounded-full border border-black/[0.1] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0071E3] hover:bg-[#F5F5F7] transition-colors"
              >
                Open Master Paper ({masterPaper.testCode || masterPaper.title})
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#1D1D1F]">
              {exam.title || (isSessionStudio ? 'Untitled Examination' : 'Untitled Question Paper')}
            </h1>
            <span className="tiq-hero-subtitle text-xs text-[#6E6E73]">
              {exam.subject} · <span className="tabular-nums">{exam.questions.length}</span> questions
              {randomLimitActive && (
                <>
                  {' '}
                  (serving{' '}
                  <span className="tabular-nums font-semibold">
                    {Math.min(effectiveRandomLimit, exam.questions.length || effectiveRandomLimit)}
                  </span>{' '}
                  random)
                </>
              )}{' '}
              · <span className="tabular-nums">{totalMarks}</span> marks ·{' '}
              <span className="tabular-nums">{exam.durationMinutes}</span> min
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(exam.googleDocId || exam.configFileId || exam.testCode) && (
            <button
              type="button"
              onClick={handleReloadFromDriveDoc}
              disabled={isReloadingFromDrive || isSaving}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {isReloadingFromDrive ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0071E3]" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-[#0071E3]" />
              )}
              Reload from Google Doc
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveAndSyncDatabase}
            disabled={isSaving || isBranchingSession}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {isSaving || isBranchingSession ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5 text-[#6E6E73]" />
            )}
            {masterShouldBranchSession
              ? 'Save as New Examination Session'
              : isSessionStudio
                ? 'Save & Sync DataBase'
                : 'Save Paper & Sync Drive'}
          </button>

          {!isSessionStudio && onCreateExamFromPaper && (
            <button
              type="button"
              onClick={() => onCreateExamFromPaper(exam.id)}
              className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap shrink-0"
            >
              <CalendarClock className="h-3.5 w-3.5" />
              Schedule Exam
            </button>
          )}

          {isSessionStudio && (
            <>
              {exam.status !== 'open' ? (
                <button
                  type="button"
                  onClick={() => handleToggleExamStatus('open')}
                  disabled={isTogglingStatus}
                  className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <Globe className="h-3.5 w-3.5" />
                  Publish &amp; Open Exam
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleToggleExamStatus('closed')}
                  disabled={isTogglingStatus}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3A3A3C] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Close Exam
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowShareModal(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/25 bg-[#0071E3]/[0.07] px-4 py-2 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/15 transition-colors whitespace-nowrap shrink-0"
              >
                <Mail className="h-3.5 w-3.5" />
                Share &amp; Email
              </button>
            </>
          )}

          {exam.sessionMode === 'live_quiz' && onOpenLiveQuizLeaderboard && (
            <button
              type="button"
              onClick={() => onOpenLiveQuizLeaderboard(exam.id)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-colors whitespace-nowrap shrink-0"
            >
              <Trophy className="h-3.5 w-3.5" />
              Live Leaderboard
            </button>
          )}

          {exam.sessionMode !== 'live_quiz' && (
            <button
              type="button"
              onClick={openConvertToLiveQuizModal}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/30 bg-[#E8F0FE] px-4 py-2 text-xs font-semibold text-[#0071E3] hover:bg-[#D2E3FC] transition-colors whitespace-nowrap shrink-0"
            >
              <Radio className="h-3.5 w-3.5" />
              Convert to Live Quiz
            </button>
          )}

          {isSessionStudio && onOpenDashboard && (
            <button
              type="button"
              onClick={() => onOpenDashboard(exam.id)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#4285F4]/30 bg-[#E8F0FE] px-4 py-2 text-xs font-semibold text-[#1967D2] hover:bg-[#D2E3FC] transition-colors whitespace-nowrap shrink-0"
            >
              <LayoutDashboard className="h-3.5 w-3.5 text-[#4285F4]" />
              Session Dashboard
            </button>
          )}

          {isSessionStudio && (
            <button
              type="button"
              onClick={() => onOpenResults(exam.id)}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#248A3D]" />
              Results
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setCascadeDeleteSlots(false);
              setDeleteTarget({ kind: 'current' });
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D70015]/25 bg-[#FFECEE] px-3.5 py-2 text-xs font-semibold text-[#D70015] hover:bg-[#FFD9DD] transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {exam.sessionMode === 'live_quiz'
              ? 'Delete Live Quiz'
              : isSlotExam
                ? 'Delete Session'
                : 'Delete Paper'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-[#248A3D]/20 bg-[#EBF9EE] text-[#1E6F31]'
              : 'border-[#D70015]/20 bg-[#FFECEE] text-[#D70015]'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Session Runner Export Strip (Session Studio) OR Clean Question Paper Summary & Exports (Paper Studio) */}
      {isSessionStudio ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="apple-card-static p-5 space-y-2.5 bg-[#F5F5F7]/70">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-[#1D1D1F]">
                Examination Link Access Restricted
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FFECEE] px-2.5 py-0.5 text-[11px] font-semibold text-[#D70015]">
                <Lock className="h-3 w-3" />
                Disabled
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#6E6E73]">
              Portable student examination links are currently restricted. Distribute this session
              using the <strong className="text-[#1D1D1F]">Encrypted Offline Exam (index.html)</strong>{' '}
              file with embedded Base64 question images on the right.
            </p>
          </div>

          <div className="apple-card-static p-5 space-y-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#1D1D1F]">
                Offline Encrypted Runner &amp; Session Exports
              </h2>
              <p className="text-xs text-[#6E6E73] mt-0.5">
                {exam.timeLockEnabled !== false ? (
                  <>
                    Window: <span className="font-mono font-semibold text-[#1D1D1F]">{effectiveDate}</span>{' '}
                    ({effectiveStart}–{effectiveEnd})
                  </>
                ) : (
                  <span className="font-medium text-[#6E6E73]">Open Anytime (Time Lock Off)</span>
                )}
                {exam.geoLockEnabled ? (
                  <>
                    {' '}·{' '}
                    <span className="font-semibold text-[#0071E3] tabular-nums">
                      Location Lock ({exam.geoRadiusMeters ?? 200}m)
                    </span>
                  </>
                ) : null}
                {exam.passcodeLockEnabled ? (
                  <>
                    {' '}·{' '}
                    <span className="font-semibold text-[#0071E3]">Passcode Lock</span>
                  </>
                ) : null}
                {randomLimitActive ? (
                  <>
                    {' '}·{' '}
                    <span className="font-semibold text-[#0071E3] tabular-nums">
                      {Math.min(effectiveRandomLimit, exam.questions.length)}/{exam.questions.length} Random Questions
                    </span>
                  </>
                ) : null}{' '}
                · Tab:{' '}
                <span className="font-mono font-semibold text-[#1E6F31]">{computedSubSheetName}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadOfflineExamHtml}
                disabled={isExportingOfflineHtml}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#248A3D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E7533] transition-colors disabled:opacity-60"
              >
                {isExportingOfflineHtml ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileCode2 className="h-3.5 w-3.5" />
                )}
                {exam.sessionMode === 'live_quiz'
                  ? 'Download Live Quiz Runner (HTML · 1s Sync)'
                  : 'Download Encrypted Offline Exam (index.html)'}
              </button>
              <button
                type="button"
                onClick={() => downloadExamPaperHtml(exam)}
                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
              >
                <FileText className="h-3.5 w-3.5 text-[#0071E3]" />
                Printable HTML
              </button>
              <button
                type="button"
                onClick={() => downloadExamJson(exam)}
                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
              >
                <FileDown className="h-3.5 w-3.5 text-[#6E6E73]" />
                JSON Backup
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="apple-card-static p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-[#FBFBFD]">
          <div className="space-y-1">
            <h2 className="font-display text-sm font-semibold text-[#1D1D1F]">
              Reusable Question Paper Bank
            </h2>
            <p className="text-xs text-[#6E6E73] leading-relaxed">
              This Question Paper stores only questions, options, topics, marks, answer keys, and paper rules. Location Lock, Passcode Lock, Date/Time Windows, and Student Lists are configured per Exam Session or Live Quiz.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadExamPaperHtml(exam)}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5 text-[#0071E3]" />
              Printable Paper (HTML)
            </button>
            <button
              type="button"
              onClick={() => downloadExamJson(exam)}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              <FileDown className="h-3.5 w-3.5 text-[#6E6E73]" />
              JSON Backup
            </button>
          </div>
        </div>
      )}

      {/* Conducted Sessions Management (Question Paper Studio) OR Master Sync (Examination Session) */}
      {!isSessionStudio ? (
        <div className="apple-card-static overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <button
              type="button"
              onClick={() => setSlotsExpanded((v) => !v)}
              className="flex-1 min-w-[240px] text-left group cursor-pointer"
            >
              <div className="flex flex-wrap items-center gap-2">
                <GitBranch className="h-4 w-4 text-[#0071E3]" />
                <h2 className="font-display text-base font-semibold text-[#1D1D1F] group-hover:text-[#0071E3] transition-colors">
                  Conducted Exam Sessions &amp; Live Quizzes ({childSlots.length})
                </h2>
                {childSlots.some(
                  (sl) => compareMasterAndSlotQuestions(exam.questions, sl.questions).hasChanges
                ) && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF7E0] px-2.5 py-0.5 text-[11px] font-semibold text-[#B06000]">
                    <AlertTriangle className="h-3 w-3" />
                    Updates Available to Sync
                  </span>
                )}
              </div>
              <p className="text-xs text-[#6E6E73] mt-0.5">
                Schedule single or multi-slot examinations and live quizzes from this question paper with independent locations, passcodes, dates/times, and student rosters.
              </p>
            </button>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onCreateExamFromPaper && (
                <button
                  type="button"
                  onClick={() => onCreateExamFromPaper(exam.id)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0077ED] transition-colors"
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  Schedule Exam
                </button>
              )}
              <button
                type="button"
                onClick={openConvertToLiveQuizModal}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/30 bg-[#E8F0FE] px-3.5 py-1.5 text-xs font-semibold text-[#0071E3] hover:bg-[#D2E3FC] transition-colors"
              >
                <Radio className="h-3.5 w-3.5" />
                Convert to Live Quiz
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlotsExpanded(true);
                  setShowSlotCreator((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/[0.08] transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                {showSlotCreator ? 'Close Slot Form' : 'Quick Add Slot'}
              </button>
              <button
                type="button"
                onClick={() => setSlotsExpanded((v) => !v)}
                className="rounded-full border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-semibold text-[#0071E3] hover:bg-[#EBEBF0] transition-colors"
              >
                {slotsExpanded ? 'Hide Slots' : 'Manage Slots'}
              </button>
            </div>
          </div>

          {slotsExpanded && (
            <div className="border-t border-black/[0.06] bg-[#FBFBFD]/70 px-6 py-5 space-y-5">
              {showSlotCreator && (
                <form
                  onSubmit={handleCreateSlot}
                  className="rounded-2xl border border-[#0071E3]/25 bg-white p-5 space-y-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-3">
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#1D1D1F]">
                        Create New Exam Session Slot
                      </h3>
                      <p className="text-[11px] text-[#6E6E73]">
                        Clones all {exam.questions.length} question(s) from this Master Paper into a dedicated session with its own Data Base tab named from the Slot Name.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                    <div className="md:col-span-4">
                      <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                        Slot Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={slotNameInput}
                        onChange={(e) => setSlotNameInput(e.target.value)}
                        placeholder="e.g., Batch A Morning or CSE Sec B"
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                        Slot Test Code
                      </label>
                      <input
                        type="text"
                        value={slotTestCodeInput}
                        onChange={(e) => setSlotTestCodeInput(e.target.value)}
                        placeholder={`${exam.testCode || 'TIQ'}-S${childSlots.length + 1}`}
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#0071E3] font-semibold focus:border-[#0071E3] focus:outline-none"
                      />
                    </div>
                    <div className="md:col-span-5">
                      <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                        Slot Data Base Tab Name (optional override)
                      </label>
                      <input
                        type="text"
                        value={slotCustomTabInput}
                        onChange={(e) => setSlotCustomTabInput(e.target.value)}
                        placeholder={slotCreatorPreviewTab}
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1E6F31] focus:border-[#0071E3] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                        Slot Date
                      </label>
                      <input
                        type="date"
                        value={slotExamDate}
                        onChange={(e) => setSlotExamDate(e.target.value)}
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                        Start Time
                      </label>
                      <input
                        type="time"
                        value={slotStartTime}
                        onChange={(e) => setSlotStartTime(e.target.value)}
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                        End Time
                      </label>
                      <input
                        type="time"
                        value={slotEndTime}
                        onChange={(e) => setSlotEndTime(e.target.value)}
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                        Duration (min)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={slotDuration}
                        onChange={(e) =>
                          setSlotDuration(Math.max(1, Math.floor(Number(e.target.value) || 30)))
                        }
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                        Passing (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={slotPassingPct}
                        onChange={(e) =>
                          setSlotPassingPct(
                            Math.min(100, Math.max(0, Math.floor(Number(e.target.value) || 0)))
                          )
                        }
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/[0.08] bg-[#F5F5F7]/70 px-4 py-3 text-xs">
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={slotTimeLockEnabled}
                          onChange={(e) => setSlotTimeLockEnabled(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-black/20 text-[#0071E3]"
                        />
                        Enable Time Lock
                      </label>
                      <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={slotRandomLimitEnabled}
                          onChange={(e) => setSlotRandomLimitEnabled(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-black/20 text-[#0071E3]"
                        />
                        Random Question Limit
                      </label>
                      {slotRandomLimitEnabled && (
                        <div className="inline-flex items-center gap-2">
                          <input
                            type="number"
                            min={1}
                            value={slotRandomQuestionLimit}
                            onChange={(e) =>
                              setSlotRandomQuestionLimit(
                                Math.max(1, Math.floor(Number(e.target.value) || 1))
                              )
                            }
                            className="w-20 rounded-lg border border-black/[0.15] bg-white px-2.5 py-1 text-xs font-semibold tabular-nums text-[#0071E3]"
                          />
                          <span className="text-[11px] text-[#6E6E73] tabular-nums">
                            / {exam.questions.length} Qs per student
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="text-[11px] text-[#1E6F31] font-mono">
                      Data Base Tab: <strong>{slotCreatorPreviewTab}</strong>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <GeoSecurityCard
                      enabled={slotGeoLockEnabled}
                      latitude={slotGeoLatitude}
                      longitude={slotGeoLongitude}
                      radiusMeters={slotGeoRadiusMeters}
                      onChange={(geo) => {
                        setSlotGeoLockEnabled(geo.geoLockEnabled);
                        setSlotGeoLatitude(geo.geoLatitude);
                        setSlotGeoLongitude(geo.geoLongitude);
                        setSlotGeoRadiusMeters(geo.geoRadiusMeters);
                      }}
                    />
                    <PasscodeSecurityCard
                      enabled={slotPasscodeLockEnabled}
                      passcode={slotExamPasscode}
                      onChange={(nextPass) => {
                        setSlotPasscodeLockEnabled(nextPass.passcodeLockEnabled);
                        setSlotExamPasscode(nextPass.examPasscode || '');
                      }}
                    />
                  </div>

                  <div className="rounded-xl border border-black/[0.08] bg-[#FBFBFD] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#1D1D1F]">
                          Slot Authorized Students ({slotRoster.length})
                        </p>
                        <p className="text-[11px] text-[#6E6E73]">
                          Assign a different batch of students to this slot, or copy the master roster.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {(exam.allowedStudents?.length || 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => setSlotRoster([...(exam.allowedStudents || [])])}
                            className="rounded-full border border-[#0071E3]/30 bg-[#0071E3]/[0.08] px-3 py-1 text-[11px] font-semibold text-[#0071E3] hover:bg-[#0071E3]/15"
                          >
                            Copy Master Roster ({exam.allowedStudents?.length || 0})
                          </button>
                        )}
                        {slotRoster.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSlotRoster([])}
                            className="rounded-full border border-black/[0.1] bg-white px-3 py-1 text-[11px] font-medium text-[#6E6E73] hover:text-[#D70015]"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                    <StudentRosterManager
                      students={slotRoster}
                      onChange={setSlotRoster}
                      compact
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowSlotCreator(false)}
                      className="rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isCreatingSlot || isSaving}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] disabled:opacity-60"
                    >
                      {isCreatingSlot && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Create Slot &amp; Sync Data Base
                    </button>
                  </div>
                </form>
              )}

              {childSlots.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-black/[0.15] bg-white px-5 py-8 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#1D1D1F]">
                    No session slots created for this paper yet
                  </p>
                  <p className="text-xs text-[#6E6E73] max-w-lg mx-auto">
                    Click &ldquo;Add Slot&rdquo; above to schedule multiple sessions (e.g. Morning Batch / Afternoon Batch) from this Master Paper with separate rosters, times, random question limits, and individual Data Base tabs.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {childSlots.map((slot) => {
                    const diff = compareMasterAndSlotQuestions(exam.questions, slot.questions);
                    const slotRand =
                      typeof slot.randomQuestionLimit === 'number' &&
                      slot.randomQuestionLimit > 0 &&
                      slot.randomQuestionLimit < slot.questions.length
                        ? `${Math.floor(slot.randomQuestionLimit)}/${slot.questions.length} random Qs`
                        : `${slot.questions.length} Qs`;
                    return (
                      <div
                        key={slot.id}
                        className="rounded-2xl border border-black/[0.08] bg-white p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                slot.sessionMode === 'live_quiz'
                                  ? 'bg-[#0071E3]/10 text-[#0071E3]'
                                  : 'bg-[#E8F0FE] text-[#1967D2]'
                              }`}
                            >
                              {slot.sessionMode === 'live_quiz' ? 'Live Quiz' : 'Slot'}: {slot.slotName || 'Session'}
                            </span>
                            {slot.testCode && (
                              <span className="font-mono text-[11px] font-semibold text-[#0071E3]">
                                {slot.testCode}
                              </span>
                            )}
                            {diff.hasChanges ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF7E0] px-2.5 py-0.5 text-[11px] font-semibold text-[#B06000]">
                                <AlertTriangle className="h-3 w-3" />
                                Master Updated ({diff.summaryText})
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF9EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E6F31]">
                                <CheckCircle2 className="h-3 w-3" />
                                Synced with Master
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E73]">
                            <span className="tabular-nums">
                              {slot.examDate || '—'} ({slot.windowStart || '09:00'}–{slot.windowEnd || '11:00'})
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{slotRand}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {slot.allowedStudents?.length || 0} student(s)
                            </span>
                            {slot.subSheetName && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono text-[11px] text-[#1E6F31]">
                                  Data Base: {slot.subSheetName}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {diff.hasChanges && (
                            <button
                              type="button"
                              onClick={() => handleSyncSlotById(slot.id)}
                              disabled={syncingSlotId === slot.id}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#B06000] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#935000] disabled:opacity-60"
                            >
                              {syncingSlotId === slot.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="h-3.5 w-3.5" />
                              )}
                              Sync from Master
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await downloadEncryptedOfflineExamHtml(slot);
                              } catch (err) {
                                setFeedback({
                                  type: 'error',
                                  message:
                                    err instanceof Error
                                      ? err.message
                                      : 'Unable to export encrypted offline HTML for this slot.',
                                });
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#248A3D]/30 bg-[#EBF9EE] px-3 py-1.5 text-xs font-semibold text-[#1E6F31] hover:bg-[#DCF4E1]"
                          >
                            <FileCode2 className="h-3.5 w-3.5" />
                            Offline HTML
                          </button>
                          {onOpenExamById && (
                            <button
                              type="button"
                              onClick={() => onOpenExamById(slot.id)}
                              className="rounded-full border border-black/[0.1] bg-white px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                            >
                              {slot.sessionMode === 'live_quiz' ? 'Edit Quiz' : 'Edit Exam'}
                            </button>
                          )}
                          {slot.sessionMode === 'live_quiz' && onOpenLiveQuizLeaderboard && (
                            <button
                              type="button"
                              onClick={() => onOpenLiveQuizLeaderboard(slot.id)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0077ED]"
                            >
                              <Trophy className="h-3.5 w-3.5" />
                              Live Leaderboard
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenResults(slot.id)}
                            className="rounded-full bg-[#1D1D1F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3A3A3C]"
                          >
                            Results
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ kind: 'slot', slot })}
                            className="inline-flex items-center gap-1 rounded-full border border-[#D70015]/25 bg-[#FFECEE] px-3 py-1.5 text-xs font-semibold text-[#D70015] hover:bg-[#FFD9DD] transition-colors"
                            aria-label={`Delete slot ${slot.slotName || slot.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="apple-card-static overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <GitBranch className="h-4 w-4 text-[#0071E3]" />
                <h2 className="font-display text-base font-semibold text-[#1D1D1F]">
                  Master Paper Questions &amp; Sync
                </h2>
                {masterDiff ? (
                  masterDiff.hasChanges ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF7E0] px-2.5 py-0.5 text-[11px] font-semibold text-[#B06000]">
                      <AlertTriangle className="h-3 w-3" />
                      Master Updated ({masterDiff.summaryText})
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF9EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E6F31]">
                      <CheckCircle2 className="h-3 w-3" />
                      Synced with Master
                    </span>
                  )
                ) : (
                  <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-medium text-[#6E6E73]">
                    Standalone Slot
                  </span>
                )}
              </div>
              <p className="text-xs text-[#6E6E73]">
                {masterPaper ? (
                  <>
                    Master Paper: <strong className="text-[#1D1D1F]">{masterPaper.title}</strong> ({masterPaper.testCode || 'No Code'}) · Slot Data Base Tab:{' '}
                    <span className="font-mono text-[#1E6F31]">{computedSubSheetName}</span>
                  </>
                ) : (
                  <>
                    Master reference: <span className="font-mono">{exam.parentPaperTestCode || exam.parentPaperTitle || 'Not found locally'}</span> · Syncing preserves this slot&apos;s roster, schedule, random limit, and Data Base tab.
                  </>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {masterPaper && onOpenExamById && (
                <button
                  type="button"
                  onClick={() => onOpenExamById(masterPaper.id)}
                  className="rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                >
                  Open Master Paper
                </button>
              )}
              {masterDiff?.hasChanges && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowMasterDiffDetails((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-full border border-black/[0.1] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F]"
                  >
                    {showMasterDiffDetails ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                    {showMasterDiffDetails ? 'Hide Updated Master Questions' : 'Preview Updated Master Questions'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSyncSlotById(exam.id)}
                    disabled={syncingSlotId === exam.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0077ED] disabled:opacity-60"
                  >
                    {syncingSlotId === exam.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Sync Changes from Master
                  </button>
                </>
              )}
            </div>
          </div>

          {masterDiff?.hasChanges && showMasterDiffDetails && (
            <div className="border-t border-black/[0.06] bg-[#FFFBF2] px-6 py-4 space-y-3">
              <p className="text-xs font-semibold text-[#935000]">
                Preview of Updated Questions in Master Paper (syncing updates questions only — this slot&apos;s name, student roster, schedule, random limit, and Data Base tab remain unchanged):
              </p>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {masterDiff.added.map((mq, idx) => (
                  <div
                    key={`add-${mq.id}-${idx}`}
                    className="rounded-xl border border-[#248A3D]/30 bg-white p-3 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#1E6F31]">
                        + New in Master ({QUESTION_TYPE_LABELS[mq.type]} · {mq.marks} marks)
                      </span>
                      {mq.topic && (
                        <span className="text-[11px] text-[#6E6E73]">{mq.topic}</span>
                      )}
                    </div>
                    <p className="text-[#1D1D1F] font-medium">{mq.prompt || '(Untitled question)'}</p>
                  </div>
                ))}
                {masterDiff.modified.map(({ index, masterQ, slotQ }) => (
                  <div
                    key={`mod-${masterQ.id}`}
                    className="rounded-xl border border-[#B06000]/30 bg-white p-3 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#B06000]">
                        Updated Q{index + 1} in Master ({QUESTION_TYPE_LABELS[masterQ.type]} · {masterQ.marks} marks)
                      </span>
                      <span className="text-[11px] text-[#6E6E73]">
                        Slot currently has {slotQ.marks} mark(s)
                      </span>
                    </div>
                    <p className="text-[#1D1D1F] font-medium">
                      <span className="text-[#6E6E73]">Master:</span> {masterQ.prompt}
                    </p>
                    {masterQ.prompt !== slotQ.prompt ? (
                      <p className="text-[#86868B] line-through">
                        Slot: {slotQ.prompt}
                      </p>
                    ) : (
                      <p className="text-[11px] text-[#B06000]">
                        Options, answer key, negative marks, topic, or explanation updated in Master Paper.
                      </p>
                    )}
                  </div>
                ))}
                {masterDiff.removed.map((sq, idx) => (
                  <div
                    key={`rem-${sq.id}-${idx}`}
                    className="rounded-xl border border-[#D70015]/25 bg-white p-3 text-xs space-y-1"
                  >
                    <span className="font-semibold text-[#D70015]">
                      Removed in Master ({QUESTION_TYPE_LABELS[sq.type]} · {sq.marks} marks)
                    </span>
                    <p className="text-[#6E6E73] line-through">{sq.prompt}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Multi-Stage Exam Security Controls (Examination Session & Live Quiz Studio Only) */}
      {isSessionStudio ? (
      <div className="apple-card-static p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#0071E3] shrink-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#1D1D1F]">
                Offline Exam Security Layers (All 3 Stages Optional)
              </h2>
              <p className="text-xs text-[#6E6E73] mt-0.5">
                Enable any combination of Stage 1 (Date/Time), Stage 2 (Location), and Stage 3 (Passcode). Coordinates and passcodes save to Exam_Logbook on Save &amp; Sync and are never embedded inside the HTML file.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span
              className={`rounded-full px-2.5 py-0.5 ${
                exam.timeLockEnabled !== false
                  ? 'bg-[#0071E3]/10 text-[#0071E3]'
                  : 'bg-[#F5F5F7] text-[#6E6E73]'
              }`}
            >
              Stage 1 Time: {exam.timeLockEnabled !== false ? 'On' : 'Off'}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 ${
                exam.geoLockEnabled
                  ? 'bg-[#0071E3]/10 text-[#0071E3]'
                  : 'bg-[#F5F5F7] text-[#6E6E73]'
              }`}
            >
              Stage 2 Location: {exam.geoLockEnabled ? `On (${exam.geoRadiusMeters ?? 200}m)` : 'Off'}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 ${
                exam.passcodeLockEnabled
                  ? 'bg-[#0071E3]/10 text-[#0071E3]'
                  : 'bg-[#F5F5F7] text-[#6E6E73]'
              }`}
            >
              Stage 3 Passcode: {exam.passcodeLockEnabled ? 'On' : 'Off'}
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {/* Stage 1: Date & Time Window Lock (Optional) */}
          <div className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/75 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exam.timeLockEnabled !== false}
                  onChange={(e) =>
                    setExam((prev) => ({
                      ...prev,
                      timeLockEnabled: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                />
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
                  <CalendarClock className="h-3.5 w-3.5 text-[#0071E3]" />
                  Stage 1 · Date &amp; Time Window Lock (Optional)
                </span>
              </label>

              <span className="text-[11px] font-medium text-[#6E6E73]">
                {exam.timeLockEnabled !== false
                  ? `Unlocks only on ${effectiveDate} (${effectiveStart}–${effectiveEnd})`
                  : 'Time lock disabled — students can open at any time'}
              </span>
            </div>

            {exam.timeLockEnabled !== false && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-black/[0.06] pt-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                    Exam Date
                  </label>
                  <input
                    type="date"
                    value={effectiveDate}
                    onChange={(e) => setExam({ ...exam, examDate: e.target.value })}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                    Start Time (24h)
                  </label>
                  <input
                    type="time"
                    value={effectiveStart}
                    onChange={(e) => setExam({ ...exam, windowStart: e.target.value })}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                    End Time (24h)
                  </label>
                  <input
                    type="time"
                    value={effectiveEnd}
                    onChange={(e) => setExam({ ...exam, windowEnd: e.target.value })}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {hasScheduleSubSheetChange && (
              <div className="rounded-xl border border-[#FF9F0A]/45 bg-[#FFF8EC] p-3.5 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 text-[#B25000] shrink-0 mt-0.5" />
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-[#7A3500]">
                      Exam Time Updated — Sub-DataBase (Sheet) Name Will Change
                    </p>
                    <p className="text-[11px] text-[#8C4600] leading-relaxed">
                      Because the sub-sheet name includes the schedule time (
                      <span className="font-mono font-semibold">{persistedBaseline.windowStart}–{persistedBaseline.windowEnd}</span>
                      {' → '}
                      <span className="font-mono font-semibold">{effectiveStart}–{effectiveEnd}</span>
                      ), choose whether to continue using the existing database sheet by renaming it or create a separate new database sheet:
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                  <label
                    className={`flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer transition-all ${
                      scheduleDbChoice === 'continue_old_rename'
                        ? 'border-[#0071E3] bg-white ring-2 ring-[#0071E3]/15'
                        : 'border-black/[0.1] bg-white/70 hover:bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="stage1_schedule_db_choice"
                      checked={scheduleDbChoice === 'continue_old_rename'}
                      onChange={() => setScheduleDbChoice('continue_old_rename')}
                      className="mt-0.5 h-3.5 w-3.5 text-[#0071E3]"
                    />
                    <div className="space-y-0.5 text-[11px]">
                      <p className="font-semibold text-[#1D1D1F]">
                        Continue Old Database (Sheet) &amp; Update Sheet Name
                      </p>
                      <p className="text-[#6E6E73]">
                        Renames existing sheet{' '}
                        <span className="font-mono font-semibold text-[#B25000]">
                          {persistedBaseline.subSheetName}
                        </span>{' '}
                        to{' '}
                        <span className="font-mono font-semibold text-[#1E6F31]">
                          {computedSubSheetName}
                        </span>{' '}
                        without creating a new sub-sheet. Keeps old records and records new users in the same sheet.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer transition-all ${
                      scheduleDbChoice === 'create_new_sheet'
                        ? 'border-[#0071E3] bg-white ring-2 ring-[#0071E3]/15'
                        : 'border-black/[0.1] bg-white/70 hover:bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="stage1_schedule_db_choice"
                      checked={scheduleDbChoice === 'create_new_sheet'}
                      onChange={() => setScheduleDbChoice('create_new_sheet')}
                      className="mt-0.5 h-3.5 w-3.5 text-[#0071E3]"
                    />
                    <div className="space-y-0.5 text-[11px]">
                      <p className="font-semibold text-[#1D1D1F]">
                        Create New Database (Sheet) for New Time
                      </p>
                      <p className="text-[#6E6E73]">
                        Keeps old sheet{' '}
                        <span className="font-mono font-semibold text-[#6E6E73]">
                          {persistedBaseline.subSheetName}
                        </span>{' '}
                        separate and creates a brand-new sub-sheet{' '}
                        <span className="font-mono font-semibold text-[#0071E3]">
                          {computedSubSheetName}
                        </span>{' '}
                        for new users.
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            )}
          </div>

          <GeoSecurityCard
            enabled={Boolean(exam.geoLockEnabled)}
            latitude={exam.geoLatitude}
            longitude={exam.geoLongitude}
            radiusMeters={exam.geoRadiusMeters ?? 200}
            onChange={(geo) =>
              setExam((prev) => ({
                ...prev,
                geoLockEnabled: geo.geoLockEnabled,
                geoLatitude: geo.geoLatitude,
                geoLongitude: geo.geoLongitude,
                geoRadiusMeters: geo.geoRadiusMeters,
              }))
            }
          />

          <PasscodeSecurityCard
            enabled={Boolean(exam.passcodeLockEnabled)}
            passcode={exam.examPasscode}
            onChange={(nextPass) =>
              setExam((prev) => ({
                ...prev,
                passcodeLockEnabled: nextPass.passcodeLockEnabled,
                examPasscode: nextPass.examPasscode,
              }))
            }
          />
        </div>
      </div>
      ) : masterShouldBranchSession ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0071E3]/30 bg-[#E8F0FE]/70 px-5 py-4 text-xs">
          <div className="space-y-0.5">
            <p className="font-semibold text-[#005BB5]">
              Legacy Roster or Locks Detected on Question Paper
            </p>
            <p className="text-[11px] text-[#1D1D1F]">
              Question Papers store only questions, options, and paper settings. Click below to move this paper&apos;s legacy student roster or locks into a clean <strong>Examination Session</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={handleBranchMasterToNewSession}
            disabled={isBranchingSession || isSaving}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] disabled:opacity-60 shrink-0"
          >
            {isBranchingSession ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <GitBranch className="h-3.5 w-3.5" />}
            Move Roster &amp; Locks to New Exam Session
          </button>
        </div>
      ) : null}

      {/* Collapsible Paper OR Session Metadata & Configuration */}
      <div className="apple-card-static overflow-hidden">
        <button
          type="button"
          onClick={() => setSettingsExpanded((v) => !v)}
          className="flex w-full items-center justify-between px-6 py-4 text-left hover:bg-[#FBFBFD] transition-colors"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-[#1D1D1F]">
              {isSessionStudio
                ? 'Examination Session Configuration, Slot & DataBase Routing'
                : 'Question Paper Details, Rules & Drive Doc'}
            </h2>
            <p className="text-xs text-[#6E6E73] mt-0.5">
              {isSessionStudio
                ? `Mode (${exam.sessionMode === 'live_quiz' ? 'Live Quiz' : 'Standard Exam'}), slot name, duration (${exam.durationMinutes} min), passing (${exam.passingPercentage}%), and sub-sheet routing`
                : `Paper code, subject, default duration (${exam.durationMinutes} min), passing (${exam.passingPercentage}%), randomization, and Drive Doc binding`}
            </p>
          </div>
          <span className="text-xs font-semibold text-[#0071E3]">
            {settingsExpanded ? 'Hide Details' : 'Edit Details'}
          </span>
        </button>

        {settingsExpanded && (
          <div className="border-t border-black/[0.06] px-6 py-5 space-y-4">
            {isSessionStudio && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 rounded-2xl border border-[#4285F4]/25 bg-[#E8F0FE]/45 p-4">
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-[#1967D2] mb-1.5">
                    Session Mode
                  </label>
                  <select
                    value={exam.sessionMode === 'live_quiz' ? 'live_quiz' : 'exam'}
                    onChange={(e) =>
                      setExam({
                        ...exam,
                        paperRole: 'slot',
                        sessionMode: e.target.value === 'live_quiz' ? 'live_quiz' : 'exam',
                      })
                    }
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs font-semibold text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  >
                    <option value="exam">Standard Exam</option>
                    <option value="live_quiz">Live Quiz (1s Sync)</option>
                  </select>
                </div>
                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold text-[#1967D2] mb-1.5">
                    Slot Name (Used for Slot Data Base Naming)
                  </label>
                  <input
                    type="text"
                    value={exam.slotName || ''}
                    onChange={(e) => setExam({ ...exam, slotName: e.target.value })}
                    placeholder="e.g., Batch A Morning"
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div className="md:col-span-5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-[#1967D2]">
                      Slot Data Base Tab Name
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#1D1D1F] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={slotCustomTabEnabled}
                        onChange={(e) => {
                          setSlotCustomTabEnabled(e.target.checked);
                          if (e.target.checked && !slotCustomTabOverride.trim()) {
                            setSlotCustomTabOverride(exam.subSheetName || autoComputedSubSheetName);
                          }
                        }}
                        className="h-3.5 w-3.5 rounded border-black/20 text-[#0071E3]"
                      />
                      Custom Tab Name
                    </label>
                  </div>
                  <input
                    type="text"
                    value={slotCustomTabEnabled ? slotCustomTabOverride : autoComputedSubSheetName}
                    readOnly={!slotCustomTabEnabled}
                    onChange={(e) => setSlotCustomTabOverride(e.target.value)}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 font-mono text-xs text-[#1E6F31] focus:border-[#0071E3] focus:outline-none read-only:bg-[#F5F5F7]/70"
                  />
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
              <div className="md:col-span-1">
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Test Code
                </label>
                <input
                  type="text"
                  value={exam.testCode || ''}
                  onChange={(e) => setExam({ ...exam, testCode: e.target.value })}
                  placeholder="TIQ-2026-014"
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Examination Title
                </label>
                <input
                  type="text"
                  value={exam.title}
                  onChange={(e) => setExam({ ...exam, title: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>
              <div className="md:col-span-1">
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Subject / Course
                </label>
                <input
                  type="text"
                  value={exam.subject}
                  onChange={(e) => setExam({ ...exam, subject: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>
              <div className="md:col-span-1">
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Distribution
                </label>
                <select
                  value="html"
                  onChange={(e) =>
                    setExam({ ...exam, distributionType: e.target.value as DistributionType })
                  }
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs font-semibold text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                >
                  <option value="html">HTML File Only</option>
                  <option value="both" disabled>
                    Link + HTML (Restricted)
                  </option>
                  <option value="link" disabled>
                    Exam Link Only (Restricted)
                  </option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={exam.durationMinutes}
                    onChange={(e) =>
                      setExam({ ...exam, durationMinutes: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Pass %
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={exam.passingPercentage}
                    onChange={(e) =>
                      setExam({
                        ...exam,
                        passingPercentage: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={exam.description}
                  onChange={(e) => setExam({ ...exam, description: e.target.value })}
                  placeholder="Brief overview displayed on the student examination welcome screen..."
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Candidate Instructions
                </label>
                <textarea
                  rows={2}
                  value={exam.instructions}
                  onChange={(e) => setExam({ ...exam, instructions: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>
            </div>

            {/* Department DataBase & Drive Doc Routing (Sub-Sheet applies to Sessions only; Date/Time Lock is edited above on Sessions) */}
            <div className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/75 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FolderOpen className="h-4 w-4 text-[#0071E3]" />
                  <h3 className="text-xs font-semibold text-[#1D1D1F]">
                    {isSessionStudio
                      ? 'Department DataBase & Sub-Sheet Routing'
                      : 'Drive QuestionPaper Doc & Department Bank Binding'}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSheetConfigExpanded((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3] hover:underline"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    {sheetConfigExpanded ? 'Hide Script URLs' : 'Edit DataBase / Script'}
                  </button>
                  {isSessionStudio && (
                    <button
                      type="button"
                      onClick={handleSyncSubSheet}
                      disabled={isSyncingSheet}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#248A3D]/30 bg-[#EBF9EE] px-3 py-1 text-xs font-semibold text-[#1E6F31] hover:bg-[#DCF4E1] transition-colors disabled:opacity-60"
                    >
                      {isSyncingSheet ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      Create / Verify Sub-DataBase
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSyncDriveAndLogbook}
                    disabled={isSyncingDriveLogbook}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/30 bg-[#0071E3]/[0.08] px-3 py-1 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/15 transition-colors disabled:opacity-60"
                  >
                    {isSyncingDriveLogbook ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <FolderOpen className="h-3 w-3" />
                    )}
                    Sync MCQstore Doc &amp; Logbook
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                    Department DataBase
                  </label>
                  <input
                    type="text"
                    value={effectiveDepartment}
                    onChange={(e) => setExam({ ...exam, department: e.target.value })}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                    Faculty ID
                  </label>
                  <input
                    type="text"
                    value={effectiveFacultyId}
                    onChange={(e) => setExam({ ...exam, facultyId: e.target.value })}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
              </div>

              {isSessionStudio && Boolean(persistedBaseline.subSheetName.trim()) && (
                <div className="rounded-xl border border-[#0071E3]/25 bg-white p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1D1D1F]">
                      Save Destination in Google DataBase (Same Section vs New Section)
                    </span>
                    <span className="font-mono text-[11px] text-[#6E6E73]">
                      Current DB: {persistedBaseline.subSheetName}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <label
                      className={`flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer transition-all ${
                        scheduleDbChoice === 'continue_old_rename'
                          ? 'border-[#0071E3] bg-[#E8F0FE]/35 ring-2 ring-[#0071E3]/15'
                          : 'border-black/[0.1] bg-[#F5F5F7]/50 hover:bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="routing_schedule_db_choice"
                        checked={scheduleDbChoice === 'continue_old_rename'}
                        onChange={() => setScheduleDbChoice('continue_old_rename')}
                        className="mt-0.5 h-3.5 w-3.5 text-[#0071E3]"
                      />
                      <div className="space-y-0.5 text-[11px]">
                        <p className="font-semibold text-[#1D1D1F]">
                          Save in Same Section of DB
                        </p>
                        <p className="text-[#6E6E73]">
                          {hasScheduleSubSheetChange
                            ? `Renames "${persistedBaseline.subSheetName}" → "${computedSubSheetName}" while keeping all existing student records.`
                            : `Saves all exam updates directly in "${persistedBaseline.subSheetName}" without creating a separate tab.`}
                        </p>
                      </div>
                    </label>

                    <label
                      className={`flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer transition-all ${
                        scheduleDbChoice === 'create_new_sheet'
                          ? 'border-[#0071E3] bg-[#E8F0FE]/35 ring-2 ring-[#0071E3]/15'
                          : 'border-black/[0.1] bg-[#F5F5F7]/50 hover:bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="routing_schedule_db_choice"
                        checked={scheduleDbChoice === 'create_new_sheet'}
                        onChange={() => setScheduleDbChoice('create_new_sheet')}
                        className="mt-0.5 h-3.5 w-3.5 text-[#0071E3]"
                      />
                      <div className="space-y-0.5 text-[11px]">
                        <p className="font-semibold text-[#1D1D1F]">
                          Save in New Section of DB
                        </p>
                        <p className="text-[#6E6E73]">
                          Keeps{' '}
                          <span className="font-mono font-semibold text-[#1D1D1F]">
                            {persistedBaseline.subSheetName}
                          </span>{' '}
                          untouched and saves into a new section tab{' '}
                          <span className="font-mono font-semibold text-[#0071E3]">
                            {newSectionTargetSubSheetName}
                          </span>
                          .
                        </p>
                      </div>
                    </label>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-black/[0.08] bg-white px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  {isSessionStudio ? (
                    <>
                      <span className="text-[11px] font-medium text-[#86868B]">
                        Target Sub-DataBase Name inside &ldquo;{effectiveDepartment}&rdquo;
                      </span>
                      <p className="font-mono font-semibold text-[#1E6F31] break-all">
                        {scheduleDbChoice === 'create_new_sheet'
                          ? newSectionTargetSubSheetName
                          : hasScheduleSubSheetChange
                            ? computedSubSheetName
                            : persistedBaseline.subSheetName || computedSubSheetName}
                      </p>
                    </>
                  ) : (
                    <>
                      <span className="text-[11px] font-medium text-[#86868B]">
                        Drive QuestionPaper Storage (MCQstore · No Sub-Sheet Created for Paper Only)
                      </span>
                      <p className="text-xs font-medium text-[#1D1D1F]">
                        {exam.googleDocId
                          ? `Synced to Google Doc (${exam.googleDocName || exam.testCode || 'QuestionPaper'})`
                          : 'Click "Sync MCQstore Doc & Logbook" to store this paper in Google Drive'}
                      </p>
                    </>
                  )}
                  {exam.googleDocId && (
                    <p className="text-[11px] text-[#0071E3]">
                      Drive Doc ID:{' '}
                      <a
                        href={exam.googleDocUrl || `https://docs.google.com/document/d/${exam.googleDocId}/edit`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono underline"
                      >
                        {exam.googleDocId}
                      </a>
                      {exam.configFileId ? ` · Config ID: ${exam.configFileId}` : ''}
                    </p>
                  )}
                </div>
                {exam.subSheetSyncMessage && (
                  <span className="text-[11px] text-[#6E6E73] max-w-md">
                    {exam.subSheetSyncMessage}
                  </span>
                )}
              </div>

              {sheetConfigExpanded && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-t border-black/[0.08] pt-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                      DataBase ID
                    </label>
                    <input
                      type="text"
                      value={exam.spreadsheetId ?? resolvedDeptConfig.spreadsheetId}
                      onChange={(e) => setExam({ ...exam, spreadsheetId: e.target.value })}
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                      Deployment ID
                    </label>
                    <input
                      type="text"
                      value={exam.deploymentId ?? resolvedDeptConfig.deploymentId}
                      onChange={(e) => setExam({ ...exam, deploymentId: e.target.value })}
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                      Data Base Script URL (`scriptUrl`)
                    </label>
                    <input
                      type="url"
                      value={exam.scriptUrl ?? resolvedDeptConfig.scriptUrl}
                      onChange={(e) => setExam({ ...exam, scriptUrl: e.target.value })}
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center gap-6">
                <label className="inline-flex items-center gap-2 text-sm text-[#1D1D1F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={randomLimitActive ? true : exam.shuffleQuestions}
                    disabled={randomLimitActive}
                    onChange={(e) => setExam({ ...exam, shuffleQuestions: e.target.checked })}
                    className="h-4 w-4 rounded border-black/20 text-[#0071E3] disabled:opacity-60"
                  />
                  Randomize question order
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-[#1D1D1F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exam.randomizeOptions ?? true}
                    onChange={(e) => setExam({ ...exam, randomizeOptions: e.target.checked })}
                    className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                  />
                  Randomize option order
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-[#1D1D1F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={randomLimitActive}
                    onChange={(e) => {
                      if (e.target.checked) {
                        const suggested =
                          exam.questions.length > 0 ? Math.min(25, exam.questions.length) : 25;
                        setExam({
                          ...exam,
                          shuffleQuestions: true,
                          randomQuestionLimit: suggested,
                        });
                      } else {
                        setExam({
                          ...exam,
                          randomQuestionLimit: undefined,
                        });
                      }
                    }}
                    className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                  />
                  Serve random question subset per student
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-[#1D1D1F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exam.showTopicToStudent ?? true}
                    onChange={(e) => setExam({ ...exam, showTopicToStudent: e.target.checked })}
                    className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                  />
                  Show Question Type label to students during test
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-[#1D1D1F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exam.showResultToStudent}
                    onChange={(e) => setExam({ ...exam, showResultToStudent: e.target.checked })}
                    className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                  />
                  Show objective score summary to student after local submission
                </label>
              </div>

              {randomLimitActive && (
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#0071E3]/25 bg-[#F5F5F7]/70 px-4 py-2.5 text-xs">
                  <label className="font-semibold text-[#1D1D1F] shrink-0">
                    Random Question Limit per Student:
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={effectiveRandomLimit}
                    onChange={(e) =>
                      setExam({
                        ...exam,
                        shuffleQuestions: true,
                        randomQuestionLimit: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                      })
                    }
                    className="w-24 rounded-lg border border-black/[0.15] bg-white px-2.5 py-1 text-xs font-semibold tabular-nums text-[#0071E3] focus:border-[#0071E3] focus:outline-none"
                  />
                  <span className="text-[11px] text-[#6E6E73]">
                    {exam.questions.length > effectiveRandomLimit
                      ? `Each student will receive ${effectiveRandomLimit} randomly selected questions out of ${exam.questions.length} in this paper.`
                      : `Bank currently has ${exam.questions.length} question(s) — all available will be served until bank exceeds ${effectiveRandomLimit}.`}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Authorized Students Roster (Examination Session & Live Quiz Studio Only) */}
      {isSessionStudio && (
        <div className="apple-card-static overflow-hidden">
          <button
            type="button"
            onClick={() => setRosterExpanded((v) => !v)}
            className="flex w-full items-center justify-between px-6 py-4 text-left hover:bg-[#FBFBFD] transition-colors"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-[#1D1D1F]">
                Authorized Students Roster ({exam.allowedStudents?.length ?? 0})
              </h2>
              <p className="text-xs text-[#6E6E73] mt-0.5">
                {exam.allowedStudents && exam.allowedStudents.length > 0
                  ? `${exam.allowedStudents.length} registered student(s) — saved in Google Sheet (${computedSubSheetName}) so marks record directly under each student's Name & Register No.`
                  : 'Add students manually or import from Excel / CSV to pre-populate the Google Sheet & restrict who can attend'}
              </p>
            </div>
            <span className="text-xs font-semibold text-[#0071E3]">
              {rosterExpanded ? 'Hide Roster' : 'Manage Students'}
            </span>
          </button>

          {rosterExpanded && (
            <div className="border-t border-black/[0.06] px-6 py-5">
              <StudentRosterManager
                students={exam.allowedStudents || []}
                isLiveQuiz={exam.sessionMode === 'live_quiz'}
                onChange={(next) => setExam((prev) => ({ ...prev, allowedStudents: next }))}
              />
            </div>
          )}
        </div>
      )}

      {/* Collapsible Questions Container */}
      <div className="apple-card-static overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
          <button
            type="button"
            onClick={() => setQuestionsExpanded((v) => !v)}
            className="flex-1 min-w-[220px] text-left group cursor-pointer"
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-base font-semibold text-[#1D1D1F] group-hover:text-[#0071E3] transition-colors">
                Questions ({exam.questions.length})
              </h2>
              {lockedQuestionsCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF9EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E6F31]">
                  <Lock className="h-3 w-3" />
                  {lockedQuestionsCount} / {exam.questions.length} Locked
                </span>
              )}
            </div>
            <p className="text-xs text-[#6E6E73] mt-0.5">
              {exam.questions.length > 0
                ? `${exam.questions.length} question(s) · ${totalMarks} total marks${
                    randomLimitActive
                      ? ` · Serving ${Math.min(effectiveRandomLimit, exam.questions.length)} random / student`
                      : ''
                  } — open to import, edit, or lock questions & correct answers`
                : 'Import from Excel / CSV / PDF / DOCX or add single-choice, multiple-choice, true/false, short answer, or descriptive questions'}
            </p>
          </button>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowDocumentImport((v) => !v);
                setQuestionsExpanded(true);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                showDocumentImport
                  ? 'border-[#0071E3] bg-[#0071E3] text-white'
                  : 'border-[#0071E3]/30 bg-[#0071E3]/[0.07] text-[#0071E3] hover:bg-[#0071E3]/15'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              Import Excel / CSV / PDF / DOCX
            </button>

            {exam.questions.length > 0 && lockedQuestionsCount < exam.questions.length && (
              <button
                type="button"
                onClick={() => handleBulkToggleAllQuestionsLock(true)}
                disabled={bulkLockAction !== null || lockingQuestionId !== null || isSaving}
                title="Lock all questions and sync directly to Google Doc"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/30 bg-[#0071E3]/[0.08] px-3 py-1.5 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/15 transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
              >
                {bulkLockAction === 'lock' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                {bulkLockAction === 'lock' ? 'Locking All...' : 'Lock All'}
              </button>
            )}

            {exam.questions.length > 0 && lockedQuestionsCount > 0 && (
              <button
                type="button"
                onClick={() => handleBulkToggleAllQuestionsLock(false)}
                disabled={bulkLockAction !== null || lockingQuestionId !== null || isSaving}
                title="Unlock all locked questions for editing"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#248A3D]/30 bg-[#EBF9EE] px-3 py-1.5 text-xs font-semibold text-[#1E6F31] hover:bg-[#DCF4E1] transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
              >
                {bulkLockAction === 'unlock' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Unlock className="h-3.5 w-3.5" />
                )}
                {bulkLockAction === 'unlock' ? 'Unlocking All...' : 'Unlock All'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setQuestionsExpanded((v) => !v)}
              className="rounded-full border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-semibold text-[#0071E3] hover:bg-[#EBEBF0] transition-colors whitespace-nowrap cursor-pointer"
            >
              {questionsExpanded
                ? 'Hide Questions'
                : exam.questions.length === 0
                  ? 'Add Questions'
                  : 'Edit Questions'}
            </button>
          </div>
        </div>

        {questionsExpanded && (
          <div className="border-t border-black/[0.06] bg-[#FBFBFD]/60 px-6 py-5 space-y-5">
            {showDocumentImport && (
              <ExamDocumentImportPanel
                mode="edit"
                existingQuestionCount={exam.questions.length}
                lockedQuestionCount={lockedQuestionsCount}
                onApplyToExam={handleImportQuestionsFromDocument}
              />
            )}

            {/* Question Creation Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-black/[0.08] bg-white px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[#86868B] mr-1">Add Question:</span>
                {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => addQuestion(type)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-medium text-[#1D1D1F] hover:bg-[#EBEBF0] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#6E6E73]" />
                    {QUESTION_TYPE_LABELS[type]}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-[#F5F5F7] px-3 py-1 text-xs">
                  <label className="inline-flex items-center gap-1.5 font-medium text-[#1D1D1F] cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={randomLimitActive}
                      onChange={(e) => {
                        if (e.target.checked) {
                          const suggested =
                            exam.questions.length > 0 ? Math.min(25, exam.questions.length) : 25;
                          setExam({
                            ...exam,
                            shuffleQuestions: true,
                            randomQuestionLimit: suggested,
                          });
                        } else {
                          setExam({ ...exam, randomQuestionLimit: undefined });
                        }
                      }}
                      className="h-3.5 w-3.5 rounded border-black/20 text-[#0071E3]"
                    />
                    Random Limit
                  </label>
                  {randomLimitActive && (
                    <>
                      <input
                        type="number"
                        min={1}
                        aria-label="Random question limit per student"
                        value={effectiveRandomLimit}
                        onChange={(e) =>
                          setExam({
                            ...exam,
                            shuffleQuestions: true,
                            randomQuestionLimit: Math.max(
                              1,
                              Math.floor(Number(e.target.value) || 1)
                            ),
                          })
                        }
                        className="w-16 rounded-md border border-black/[0.15] bg-white px-2 py-0.5 text-xs font-semibold tabular-nums text-[#0071E3] focus:border-[#0071E3] focus:outline-none"
                      />
                      <span className="text-[11px] text-[#6E6E73] tabular-nums whitespace-nowrap">
                        / {exam.questions.length}
                      </span>
                    </>
                  )}
                </div>

                {exam.questions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xs text-[#6E6E73] tabular-nums">
                      {lockedQuestionsCount} / {exam.questions.length} locked
                    </span>
                    {lockedQuestionsCount < exam.questions.length && (
                      <button
                        type="button"
                        onClick={() => handleBulkToggleAllQuestionsLock(true)}
                        disabled={bulkLockAction !== null || lockingQuestionId !== null || isSaving}
                        className="inline-flex items-center gap-1 rounded-full border border-[#0071E3]/30 bg-[#0071E3]/[0.08] px-3 py-1 text-[11px] font-semibold text-[#0071E3] hover:bg-[#0071E3]/15 transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                      >
                        {bulkLockAction === 'lock' ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Lock className="h-3 w-3" />
                        )}
                        Lock All
                      </button>
                    )}
                    {lockedQuestionsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => handleBulkToggleAllQuestionsLock(false)}
                        disabled={bulkLockAction !== null || lockingQuestionId !== null || isSaving}
                        className="inline-flex items-center gap-1 rounded-full border border-[#248A3D]/30 bg-[#EBF9EE] px-3 py-1 text-[11px] font-semibold text-[#1E6F31] hover:bg-[#DCF4E1] transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                      >
                        {bulkLockAction === 'unlock' ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Unlock className="h-3 w-3" />
                        )}
                        Unlock All
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Question Cards List */}
            {exam.questions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-black/[0.15] bg-white px-6 py-16 text-center space-y-4">
                <p className="font-display text-base font-semibold text-[#1D1D1F]">
                  No questions in this examination yet
                </p>
                <p className="text-sm text-[#6E6E73] max-w-md mx-auto">
                  Import a question paper from PDF / DOCX / DOC using the uploader above, or add
                  single-choice, multiple-choice, true/false, short answer, or descriptive questions
                  manually.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowDocumentImport(true)}
                    className="inline-flex items-center gap-2 rounded-full border border-[#0071E3]/30 bg-[#0071E3]/[0.07] px-5 py-2 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/15 transition-colors cursor-pointer"
                  >
                    <Upload className="h-4 w-4" />
                    Import PDF / DOCX / DOC
                  </button>
                  <button
                    type="button"
                    onClick={() => addQuestion('single_choice')}
                    className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-all active:scale-[0.985]"
                  >
                    <Plus className="h-4 w-4" />
                    Add First Question
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {exam.questions.map((question, qIdx) => {
                  const isLocked = Boolean(question.locked);
                  const isLockBusy = lockingQuestionId === question.id;

                  return (
                    <div
                      key={question.id}
                      className={`rounded-2xl border p-6 space-y-5 transition-colors shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${
                        isLocked
                          ? 'border-[#0071E3]/25 bg-[#F8FAFF]'
                          : 'border-black/[0.08] bg-white'
                      }`}
                    >
                      {/* Question Header Row */}
                      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.06] pb-4">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-mono text-sm font-semibold text-[#1D1D1F] tabular-nums">
                            Q{qIdx + 1}
                          </span>
                          {isLocked && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF9EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E6F31]">
                              <Lock className="h-3 w-3" />
                              Locked
                            </span>
                          )}
                          <select
                            value={question.type}
                            disabled={isLocked}
                            onChange={(e) =>
                              changeQuestionType(question.id, e.target.value as QuestionType)
                            }
                            className="rounded-full border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none disabled:opacity-70 disabled:cursor-not-allowed"
                          >
                            {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((t) => (
                              <option key={t} value={t}>
                                {QUESTION_TYPE_LABELS[t]}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            list="tiq-question-type-presets"
                            value={question.topic || ''}
                            readOnly={isLocked}
                            disabled={isLocked}
                            onChange={(e) => updateQuestion(question.id, { topic: e.target.value })}
                            placeholder={`Question Type (${exam.subject || 'Logical Reasoning'})`}
                            className="w-56 rounded-full border border-black/[0.08] bg-white px-3 py-1 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none disabled:bg-[#F5F5F7] disabled:text-[#6E6E73] disabled:cursor-not-allowed"
                            aria-label={`Question Type for question ${qIdx + 1}`}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#6E6E73]">
                            Marks
                            <input
                              type="number"
                              min={0}
                              step={0.5}
                              disabled={isLocked}
                              value={question.marks}
                              onChange={(e) =>
                                updateQuestion(question.id, {
                                  marks: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-16 rounded-xl border border-black/[0.1] bg-white px-2.5 py-1 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none disabled:bg-[#F5F5F7] disabled:cursor-not-allowed"
                            />
                          </label>

                          {(question.type === 'single_choice' ||
                            question.type === 'multiple_choice' ||
                            question.type === 'true_false') && (
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#6E6E73]">
                              Negative
                              <input
                                type="number"
                                min={0}
                                step={0.25}
                                disabled={isLocked}
                                value={question.negativeMarks}
                                onChange={(e) =>
                                  updateQuestion(question.id, {
                                    negativeMarks: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-16 rounded-xl border border-black/[0.1] bg-white px-2.5 py-1 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none disabled:bg-[#F5F5F7] disabled:cursor-not-allowed"
                              />
                            </label>
                          )}

                          <button
                            type="button"
                            onClick={() => handleToggleQuestionLock(question, qIdx)}
                            disabled={
                              isLockBusy ||
                              isSaving ||
                              bulkLockAction !== null ||
                              (lockingQuestionId !== null && !isLockBusy)
                            }
                            title={
                              isLocked
                                ? 'Unlock this question to edit prompt, options, or correct answer'
                                : 'Lock this question and save directly to Google Doc to prevent accidental option changes'
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                              isLocked
                                ? 'border-[#248A3D]/30 bg-[#EBF9EE] text-[#1E6F31] hover:bg-[#DCF4E1]'
                                : 'border-[#0071E3]/30 bg-[#0071E3]/[0.08] text-[#0071E3] hover:bg-[#0071E3]/15'
                            }`}
                          >
                            {isLockBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : isLocked ? (
                              <Unlock className="h-3.5 w-3.5" />
                            ) : (
                              <Lock className="h-3.5 w-3.5" />
                            )}
                            {isLockBusy
                              ? isLocked
                                ? 'Unlocking...'
                                : 'Saving to Doc...'
                              : isLocked
                                ? 'Unlock Question'
                                : 'Lock Question'}
                          </button>

                          <div className="flex items-center gap-1 border-l border-black/[0.08] pl-3">
                            <button
                              type="button"
                              onClick={() => moveQuestion(qIdx, -1)}
                              disabled={isLocked || qIdx === 0 || Boolean(exam.questions[qIdx - 1]?.locked)}
                              className="rounded-full p-1.5 text-[#86868B] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] disabled:opacity-30 disabled:cursor-not-allowed"
                              aria-label="Move question up"
                            >
                              <ArrowUp className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveQuestion(qIdx, 1)}
                              disabled={
                                isLocked ||
                                qIdx === exam.questions.length - 1 ||
                                Boolean(exam.questions[qIdx + 1]?.locked)
                              }
                              className="rounded-full p-1.5 text-[#86868B] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] disabled:opacity-30 disabled:cursor-not-allowed"
                              aria-label="Move question down"
                            >
                              <ArrowDown className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeQuestion(question.id)}
                              disabled={isLocked}
                              className="rounded-full p-1.5 text-[#86868B] hover:bg-[#FFECEE] hover:text-[#D70015] disabled:opacity-30 disabled:cursor-not-allowed"
                              aria-label="Delete question"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {isLocked && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#248A3D]/20 bg-[#EBF9EE]/70 px-3.5 py-2 text-xs text-[#1E6F31]">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <Lock className="h-3.5 w-3.5 shrink-0" />
                            Locked &amp; saved to Google Doc — options, correct answer, marks, and text are protected from accidental touches or clicks.
                          </span>
                        </div>
                      )}

                      {/* Question Prompt & Optional Image */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                        <div className="lg:col-span-8 space-y-2.5">
                          <label className="block text-xs font-semibold text-[#1D1D1F]">
                            Question Prompt
                          </label>
                          <textarea
                            rows={3}
                            value={question.prompt}
                            readOnly={isLocked}
                            disabled={isLocked}
                            onChange={(e) => updateQuestion(question.id, { prompt: e.target.value })}
                            placeholder="Enter the question statement clearly..."
                            className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15 disabled:bg-[#F5F5F7]/70 disabled:text-[#1D1D1F] disabled:cursor-not-allowed"
                          />
                        </div>

                        {/* Question Image Upload Slot */}
                        <div className="lg:col-span-4 space-y-2">
                          <span className="block text-xs font-semibold text-[#1D1D1F]">
                            Question Image (Optional)
                          </span>
                          {question.imageUrl ? (
                            <div className="rounded-2xl bg-[#F5F5F7] p-2.5 space-y-2">
                              <img
                                src={question.imageUrl}
                                alt={question.imageName || `Question ${qIdx + 1} diagram`}
                                className="h-28 w-full rounded-xl object-contain bg-white"
                              />
                              <div className="flex items-center justify-between gap-2 text-xs px-1">
                                <span className="truncate text-[#6E6E73]">
                                  {question.imageName || 'diagram'}
                                  {/^data:image\//i.test(question.imageUrl)
                                    ? ' · Base64 URI ready'
                                    : ''}
                                </span>
                                {!isLocked && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateQuestion(question.id, {
                                        imageUrl: undefined,
                                        imageName: undefined,
                                      })
                                    }
                                    className="font-semibold text-[#D70015] hover:underline shrink-0"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : isLocked ? (
                            <div className="flex h-28 flex-col items-center justify-center rounded-2xl border border-dashed border-black/[0.12] bg-[#F5F5F7]/60 px-4 text-center">
                              <span className="text-xs font-medium text-[#86868B]">
                                No diagram attached (Locked)
                              </span>
                            </div>
                          ) : (
                            <label className="flex h-28 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-black/[0.15] bg-[#F5F5F7]/70 px-4 text-center hover:bg-[#EBEBF0]/70 transition-colors">
                              {uploadingQuestionId === question.id ? (
                                <Loader2 className="h-5 w-5 animate-spin text-[#0071E3]" />
                              ) : (
                                <>
                                  <ImagePlus className="h-5 w-5 text-[#86868B] mb-1.5" />
                                  <span className="text-xs font-medium text-[#1D1D1F]">
                                    Attach Diagram or Photo
                                  </span>
                                  <span className="text-[11px] text-[#86868B] mt-0.5">
                                    PNG, JPG, WebP, GIF
                                  </span>
                                </>
                              )}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/gif"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) handleUploadImage(question.id, file);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          )}
                        </div>
                      </div>

                      {/* Answer Key Configuration */}
                      {question.type === 'single_choice' ||
                      question.type === 'multiple_choice' ||
                      question.type === 'true_false' ? (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-[#1D1D1F]">
                              Answer Options —{' '}
                              {isLocked
                                ? 'locked (correct answer protected)'
                                : question.type === 'multiple_choice'
                                  ? 'check all correct answers'
                                  : 'select the single correct answer'}
                            </span>
                            {question.type !== 'true_false' && !isLocked && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuestion(question.id, {
                                    options: [
                                      ...question.options,
                                      {
                                        id: crypto.randomUUID(),
                                        text: `Option ${String.fromCharCode(65 + question.options.length)}`,
                                      },
                                    ],
                                  })
                                }
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3] hover:underline"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Add Option
                              </button>
                            )}
                          </div>

                          <div
                            className={`grid grid-cols-1 md:grid-cols-2 gap-2.5 ${
                              isLocked ? 'pointer-events-none select-none' : ''
                            }`}
                          >
                            {question.options.map((opt, optIdx) => {
                              const isCorrect = question.correctOptionIds.includes(opt.id);
                              return (
                                <div
                                  key={opt.id}
                                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${
                                    isCorrect
                                      ? 'border-[#248A3D]/40 bg-[#EBF9EE]/80'
                                      : isLocked
                                        ? 'border-black/[0.08] bg-[#F5F5F7]/70'
                                        : 'border-black/[0.08] bg-white'
                                  }`}
                                >
                                  <input
                                    type={
                                      question.type === 'multiple_choice' ? 'checkbox' : 'radio'
                                    }
                                    name={`correct-${question.id}`}
                                    checked={isCorrect}
                                    disabled={isLocked}
                                    onChange={() => toggleOptionCorrect(question, opt.id)}
                                    className="h-4 w-4 text-[#248A3D] focus:ring-[#248A3D] cursor-pointer disabled:cursor-not-allowed"
                                    aria-label={`Mark option ${optIdx + 1} as correct`}
                                  />
                                  <input
                                    type="text"
                                    value={opt.text}
                                    readOnly={isLocked || question.type === 'true_false'}
                                    disabled={isLocked}
                                    onChange={(e) => {
                                      const nextOpts = question.options.map((item) =>
                                        item.id === opt.id
                                          ? { ...item, text: e.target.value }
                                          : item
                                      );
                                      updateQuestion(question.id, { options: nextOpts });
                                    }}
                                    className="flex-1 bg-transparent text-sm text-[#1D1D1F] focus:outline-none disabled:text-[#1D1D1F] disabled:cursor-not-allowed"
                                  />
                                  {isLocked && isCorrect && (
                                    <span className="text-[11px] font-semibold text-[#1E6F31] shrink-0">
                                      Correct
                                    </span>
                                  )}
                                  {question.type !== 'true_false' &&
                                    question.options.length > 2 &&
                                    !isLocked && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const nextOpts = question.options.filter(
                                            (o) => o.id !== opt.id
                                          );
                                          const nextCorrect = question.correctOptionIds.filter(
                                            (id) => id !== opt.id
                                          );
                                          updateQuestion(question.id, {
                                            options: nextOpts,
                                            correctOptionIds: nextCorrect,
                                          });
                                        }}
                                        className="text-[#86868B] hover:text-[#D70015]"
                                        aria-label="Remove option"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {question.type === 'short_answer' && (
                            <div>
                              <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                                Exact Reference Answer (Optional Auto-Match)
                              </label>
                              <input
                                type="text"
                                value={question.correctTextAnswer || ''}
                                readOnly={isLocked}
                                disabled={isLocked}
                                onChange={(e) =>
                                  updateQuestion(question.id, {
                                    correctTextAnswer: e.target.value,
                                  })
                                }
                                placeholder="If provided, exact case-insensitive matches auto-score; others queue for manual review"
                                className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none disabled:bg-[#F5F5F7] disabled:cursor-not-allowed"
                              />
                            </div>
                          )}
                          <div className={question.type === 'descriptive' ? 'md:col-span-2' : ''}>
                            <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                              Evaluation Rubric / Expected Key Points
                            </label>
                            <textarea
                              rows={2}
                              value={question.gradingRubric || ''}
                              readOnly={isLocked}
                              disabled={isLocked}
                              onChange={(e) =>
                                updateQuestion(question.id, { gradingRubric: e.target.value })
                              }
                              placeholder="Key concepts or marking guide displayed to the Super Admin during manual evaluation..."
                              className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none disabled:bg-[#F5F5F7] disabled:cursor-not-allowed"
                            />
                          </div>
                        </div>
                      )}

                      {/* Explanation */}
                      <div>
                        <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                          Answer Explanation (Included in Paper Exports &amp; Results Review)
                        </label>
                        <input
                          type="text"
                          value={question.explanation || ''}
                          readOnly={isLocked}
                          disabled={isLocked}
                          onChange={(e) =>
                            updateQuestion(question.id, { explanation: e.target.value })
                          }
                          placeholder="Optional explanation for why the correct answer holds..."
                          className="w-full rounded-xl border border-black/[0.08] bg-[#F5F5F7]/70 px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:bg-white focus:outline-none disabled:cursor-not-allowed"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <datalist id="tiq-question-type-presets">
        <option value="Logical Reasoning" />
        <option value="Quantitative Aptitude" />
        <option value="Verbal Ability" />
        <option value="Technical Knowledge" />
        <option value="General Awareness" />
        <option value="Problem Solving" />
        <option value="Data Interpretation" />
      </datalist>

      <ShareExamModal
        exam={exam}
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        onExamUpdated={(updated) => {
          setExam(updated);
          onExamUpdated(updated);
        }}
      />

      {deleteTarget &&
        (() => {
          const isTargetSlot = deleteTarget.kind === 'slot' || isSlotExam;
          const isTargetLiveQuiz =
            deleteTarget.kind === 'slot'
              ? deleteTarget.slot.sessionMode === 'live_quiz'
              : exam.sessionMode === 'live_quiz';
          const entityLabel = isTargetLiveQuiz
            ? 'Live Quiz'
            : isTargetSlot
              ? 'Exam Session'
              : 'Exam Paper';
          const guidedConfirmValue =
            deleteTarget.kind === 'slot'
              ? deleteTarget.slot.slotName ||
                deleteTarget.slot.title ||
                deleteTarget.slot.testCode ||
                'DELETE'
              : (isSlotExam && exam.slotName ? exam.slotName : exam.title) ||
                exam.testCode ||
                'Untitled Examination';

          return (
            <ConfirmModal
              isOpen={Boolean(deleteTarget)}
              title={`Delete ${entityLabel} "${guidedConfirmValue}"?`}
              description={
                isTargetSlot || isTargetLiveQuiz
                  ? `Deleting this ${entityLabel} permanently deletes its data from the Department Google Data Base (deleting that sub-sheet tab), removes its candidate submissions and Exam_Logbook row, and records the deletion in Deletion_Log.`
                  : `Deleting this Exam Paper removes it from the usable paper bank (along with its Master Exam_Logbook paper row & Drive QuestionPaper doc). Any conducted Examination Sessions and their Google Sheet sub-sheets remain intact unless explicitly selected below.`
              }
              details={
                deleteTarget.kind === 'slot'
                  ? [
                      `Test Code: ${deleteTarget.slot.testCode || '—'}`,
                      `Data Base Sub-Sheet to Delete: ${deleteTarget.slot.subSheetName || '—'}`,
                    ]
                  : [
                      `Test Code: ${exam.testCode || '—'}`,
                      ...(isTargetSlot || isTargetLiveQuiz
                        ? [`Data Base Sub-Sheet to Delete: ${exam.subSheetName || computedSubSheetName}`]
                        : ['Google Sheet Sub-Sheets of conducted sessions are preserved unless cascaded below']),
                      ...(childSlots.length > 0 && !isSlotExam
                        ? [`${childSlots.length} linked Examination Session(s) use this paper`]
                        : []),
                    ]
              }
              checkbox={
                deleteTarget.kind === 'current' && !isSlotExam && childSlots.length > 0
                  ? {
                      label: `Also delete all ${childSlots.length} linked Examination Session(s) & their Google Sheet sub-sheets`,
                      helperText:
                        'Leave unchecked to remove only the Master Paper from the usable paper bank while keeping conducted Session Data Base tabs intact.',
                      checked: cascadeDeleteSlots,
                      onChange: setCascadeDeleteSlots,
                    }
                  : undefined
              }
              typedConfirmation={{
                expectedValue: guidedConfirmValue,
                label: `Step 1 (Guidance): Write the exact ${entityLabel.toLowerCase()} name shown below to confirm deletion:`,
              }}
              acceptConfirmationLabel={`I consciously accept to permanently delete this ${entityLabel} ("${guidedConfirmValue}").`}
              confirmLabel={`Delete ${entityLabel}`}
              variant="danger"
              isLoading={isDeletingTarget}
              onConfirm={handleConfirmDeleteTarget}
              onCancel={() => setDeleteTarget(null)}
            />
          );
        })()}

      {questionPendingDelete && (
        <ConfirmModal
          isOpen={Boolean(questionPendingDelete)}
          title={`Delete Question #${questionPendingDelete.number}?`}
          description="This removes the selected question from this paper's question bank."
          details={[
            `Question: #${questionPendingDelete.number} (${questionPendingDelete.marks} mark${questionPendingDelete.marks === 1 ? '' : 's'})`,
            `Prompt: ${
              questionPendingDelete.prompt.length > 100
                ? `${questionPendingDelete.prompt.slice(0, 100)}...`
                : questionPendingDelete.prompt
            }`,
          ]}
          typedConfirmation={{
            expectedValue: `Q${questionPendingDelete.number}`,
            label: `Step 1 (Guidance): Write "Q${questionPendingDelete.number}" below to confirm deleting this question:`,
          }}
          acceptConfirmationLabel={`I consciously accept to delete Question #${questionPendingDelete.number} from this paper.`}
          confirmLabel={`Delete Question #${questionPendingDelete.number}`}
          variant="danger"
          onConfirm={handleConfirmDeleteQuestion}
          onCancel={() => setQuestionPendingDelete(null)}
        />
      )}

      {/* Schedule Time Changed — Database (Sub-Sheet) Choice Warning Modal */}
      {pendingSchedulePrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-3xl border border-black/[0.1] bg-white shadow-2xl overflow-hidden">
            <div className="flex items-start justify-between gap-4 border-b border-black/[0.08] bg-[#FFF8EC] px-6 py-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#FF9F0A]/20 text-[#B25000]">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#1D1D1F]">
                    {pendingSchedulePrompt.scheduleChanged
                      ? 'Schedule Updated — Save in Same DB Section or New DB Section?'
                      : 'Save Exam in Same DB Section or New DB Section?'}
                  </h3>
                  <p className="text-xs text-[#7A3500] mt-0.5">
                    {pendingSchedulePrompt.scheduleChanged
                      ? 'The sub-sheet name reflects the exam schedule time. Because you changed the time or slot name, choose whether to save in the same DB section (updating its sheet name) or create a new section of DB.'
                      : 'Choose whether to save your examination changes into the same section of DB or create a separate new section of DB.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const resolver = pendingSchedulePrompt.resolve;
                  setPendingSchedulePrompt(null);
                  resolver(null);
                }}
                className="rounded-full p-1.5 text-[#6E6E73] hover:bg-black/5 hover:text-[#1D1D1F]"
                aria-label="Close warning dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/70 p-3.5 text-xs">
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                    Current Section of DB
                  </span>
                  <p className="font-medium text-[#1D1D1F] tabular-nums">
                    {pendingSchedulePrompt.oldDate} · {pendingSchedulePrompt.oldStart}–{pendingSchedulePrompt.oldEnd}
                  </p>
                  <p className="font-mono text-[11px] font-semibold text-[#B25000] break-all">
                    {pendingSchedulePrompt.oldSubSheetName}
                  </p>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0071E3]">
                    New Section of DB Target
                  </span>
                  <p className="font-medium text-[#1D1D1F] tabular-nums">
                    {pendingSchedulePrompt.newDate} · {pendingSchedulePrompt.newStart}–{pendingSchedulePrompt.newEnd}
                  </p>
                  <p className="font-mono text-[11px] font-semibold text-[#1E6F31] break-all">
                    {pendingSchedulePrompt.newSubSheetName}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <label
                  onClick={() => setScheduleDbChoice('continue_old_rename')}
                  className={`flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition-all ${
                    scheduleDbChoice === 'continue_old_rename'
                      ? 'border-[#0071E3] bg-[#E8F0FE]/35 ring-2 ring-[#0071E3]/20'
                      : 'border-black/[0.1] bg-white hover:bg-[#F5F5F7]/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="modal_schedule_db_choice"
                    checked={scheduleDbChoice === 'continue_old_rename'}
                    onChange={() => setScheduleDbChoice('continue_old_rename')}
                    className="mt-1 h-4 w-4 text-[#0071E3]"
                  />
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#1D1D1F]">
                        1. Save in Same Section of DB
                      </span>
                      <span className="rounded-full bg-[#EBF9EE] px-2 py-0.5 text-[10px] font-semibold text-[#1E6F31]">
                        Recommended · Keeps Existing Records
                      </span>
                    </div>
                    <p className="text-[#6E6E73] leading-relaxed">
                      {pendingSchedulePrompt.scheduleChanged ? (
                        <>
                          Keeps all existing student records in the same Google Sheet tab and renames{' '}
                          <span className="font-mono font-semibold text-[#1D1D1F]">
                            {pendingSchedulePrompt.oldSubSheetName}
                          </span>{' '}
                          to{' '}
                          <span className="font-mono font-semibold text-[#1E6F31]">
                            {pendingSchedulePrompt.newSubSheetName}
                          </span>
                          .
                        </>
                      ) : (
                        <>
                          Saves updates directly inside the existing DB section{' '}
                          <span className="font-mono font-semibold text-[#1E6F31]">
                            {pendingSchedulePrompt.oldSubSheetName}
                          </span>{' '}
                          and keeps all existing student attempts together.
                        </>
                      )}
                    </p>
                  </div>
                </label>

                <label
                  onClick={() => setScheduleDbChoice('create_new_sheet')}
                  className={`flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition-all ${
                    scheduleDbChoice === 'create_new_sheet'
                      ? 'border-[#0071E3] bg-[#E8F0FE]/35 ring-2 ring-[#0071E3]/20'
                      : 'border-black/[0.1] bg-white hover:bg-[#F5F5F7]/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="modal_schedule_db_choice"
                    checked={scheduleDbChoice === 'create_new_sheet'}
                    onChange={() => setScheduleDbChoice('create_new_sheet')}
                    className="mt-1 h-4 w-4 text-[#0071E3]"
                  />
                  <div className="space-y-1 text-xs">
                    <span className="font-semibold text-[#1D1D1F]">
                      2. Save in New Section of DB
                    </span>
                    <p className="text-[#6E6E73] leading-relaxed">
                      Leaves the previous DB section{' '}
                      <span className="font-mono font-semibold text-[#1D1D1F]">
                        {pendingSchedulePrompt.oldSubSheetName}
                      </span>{' '}
                      untouched and creates a separate new sub-sheet{' '}
                      <span className="font-mono font-semibold text-[#0071E3]">
                        {pendingSchedulePrompt.newSubSheetName}
                      </span>{' '}
                      for this updated examination.
                    </p>
                  </div>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-black/[0.08]">
                <button
                  type="button"
                  onClick={() => {
                    const resolver = pendingSchedulePrompt.resolve;
                    setPendingSchedulePrompt(null);
                    resolver(null);
                  }}
                  className="rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const resolver = pendingSchedulePrompt.resolve;
                    const chosen = scheduleDbChoice;
                    setPendingSchedulePrompt(null);
                    resolver(chosen);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED]"
                >
                  {scheduleDbChoice === 'continue_old_rename'
                    ? 'Save in Same Section of DB'
                    : 'Save in New Section of DB'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Convert to Live Quiz Session Modal */}
      {showConvertQuizModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl border border-black/[0.08] bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-black/[0.08] bg-white/95 backdrop-blur px-6 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <Radio className="h-4 w-4 text-[#0071E3]" />
                  <h3 className="font-display text-lg font-bold text-[#1D1D1F]">
                    Convert Paper to Live Quiz Session
                  </h3>
                </div>
                <p className="text-xs text-[#6E6E73] mt-0.5">
                  Clones {exam.questions.length} question(s) with AES-GCM encryption, security locks, and 1-second exact-cell Data Base sync for live Clan &amp; Individual Leaderboards.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowConvertQuizModal(false)}
                className="rounded-full p-2 text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
                aria-label="Close Live Quiz conversion modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateLiveQuiz} className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Live Quiz Session Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={quizSlotNameInput}
                    onChange={(e) => setQuizSlotNameInput(e.target.value)}
                    placeholder="e.g., Live Quiz Round 1"
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Live Quiz Test Code
                  </label>
                  <input
                    type="text"
                    value={quizTestCodeInput}
                    onChange={(e) => setQuizTestCodeInput(e.target.value)}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 font-mono text-xs font-semibold text-[#0071E3] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div className="md:col-span-5">
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Live Quiz Data Base Tab (optional override)
                  </label>
                  <input
                    type="text"
                    value={quizCustomTabInput}
                    onChange={(e) => setQuizCustomTabInput(e.target.value)}
                    placeholder={liveQuizCreatorPreviewTab}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 font-mono text-xs text-[#1E6F31] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Quiz Date
                  </label>
                  <input
                    type="date"
                    value={quizExamDate}
                    onChange={(e) => setQuizExamDate(e.target.value)}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={quizStartTime}
                    onChange={(e) => setQuizStartTime(e.target.value)}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={quizEndTime}
                    onChange={(e) => setQuizEndTime(e.target.value)}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={quizDuration}
                    onChange={(e) =>
                      setQuizDuration(Math.max(1, Math.floor(Number(e.target.value) || 30)))
                    }
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Passing (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={quizPassingPct}
                    onChange={(e) =>
                      setQuizPassingPct(
                        Math.min(100, Math.max(0, Math.floor(Number(e.target.value) || 0)))
                      )
                    }
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/75 px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={quizTimeLockEnabled}
                      onChange={(e) => setQuizTimeLockEnabled(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-black/20 text-[#0071E3]"
                    />
                    Stage 1 Time Lock
                  </label>
                  <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={quizRandomLimitEnabled}
                      onChange={(e) => setQuizRandomLimitEnabled(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-black/20 text-[#0071E3]"
                    />
                    Random Question Limit
                  </label>
                  {quizRandomLimitEnabled && (
                    <div className="inline-flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        value={quizRandomQuestionLimit}
                        onChange={(e) =>
                          setQuizRandomQuestionLimit(
                            Math.max(1, Math.floor(Number(e.target.value) || 1))
                          )
                        }
                        className="w-20 rounded-lg border border-black/[0.15] bg-white px-2.5 py-1 text-xs font-semibold tabular-nums text-[#0071E3]"
                      />
                      <span className="text-[11px] text-[#6E6E73] tabular-nums">
                        / {exam.questions.length} Qs
                      </span>
                    </div>
                  )}
                </div>
                <span className="font-mono text-[11px] text-[#1E6F31]">
                  Geo ({quizGeoLockEnabled ? 'On' : 'Off'}) · Passcode ({quizPasscodeLockEnabled ? 'On' : 'Off'}) · Tab: <strong>{liveQuizCreatorPreviewTab}</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <GeoSecurityCard
                  enabled={quizGeoLockEnabled}
                  latitude={quizGeoLatitude}
                  longitude={quizGeoLongitude}
                  radiusMeters={quizGeoRadiusMeters}
                  onChange={(geo) => {
                    setQuizGeoLockEnabled(geo.geoLockEnabled);
                    setQuizGeoLatitude(geo.geoLatitude);
                    setQuizGeoLongitude(geo.geoLongitude);
                    setQuizGeoRadiusMeters(geo.geoRadiusMeters);
                  }}
                />
                <PasscodeSecurityCard
                  enabled={quizPasscodeLockEnabled}
                  passcode={quizExamPasscode}
                  onChange={(nextPass) => {
                    setQuizPasscodeLockEnabled(nextPass.passcodeLockEnabled);
                    setQuizExamPasscode(nextPass.examPasscode || '');
                  }}
                />
              </div>

              <div className="rounded-2xl border border-black/[0.08] bg-[#FBFBFD] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#1D1D1F]">
                      Live Quiz Participants &amp; Clan Roster ({quizRoster.length})
                    </p>
                    <p className="text-[11px] text-[#6E6E73]">
                      Import Excel/CSV with a Clan Name column or add students directly. Leave empty to let any candidate join with their Clan Name.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {(exam.allowedStudents?.length || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => setQuizRoster([...(exam.allowedStudents || [])])}
                        className="rounded-full border border-[#0071E3]/30 bg-[#0071E3]/[0.08] px-3 py-1 text-[11px] font-semibold text-[#0071E3]"
                      >
                        Reload Paper Roster
                      </button>
                    )}
                    {quizRoster.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setQuizRoster([])}
                        className="rounded-full border border-black/[0.1] bg-white px-3 py-1 text-[11px] font-medium text-[#6E6E73] hover:text-[#D70015]"
                      >
                        Clear (Open Entry)
                      </button>
                    )}
                  </div>
                </div>
                <StudentRosterManager
                  students={quizRoster}
                  onChange={setQuizRoster}
                  isLiveQuiz
                  compact
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-black/[0.06]">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1D1D1F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={quizOpenLeaderboardAfter}
                    onChange={(e) => setQuizOpenLeaderboardAfter(e.target.checked)}
                    className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                  />
                  Open Live Quiz Leaderboard immediately after creating
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowConvertQuizModal(false)}
                    className="rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isCreatingLiveQuiz || isSaving}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] disabled:opacity-60"
                  >
                    {isCreatingLiveQuiz && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Create Live Quiz &amp; Sync Data Base
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
