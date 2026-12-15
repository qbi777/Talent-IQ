import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Archive,
  BarChart3,
  BookOpenCheck,
  CalendarClock,
  Edit3,
  ExternalLink,
  FileCode2,
  FileDown,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Globe,
  GraduationCap,
  KeyRound,
  Layers,
  LayoutDashboard,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Trash2,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { adminApi, publicApi, type AdminExamSummary } from '../../../services/api';
import type { AdminUser } from '../../authentication/types';
import {
  getEffectiveExamTotalMarks,
  getSubmissionAnswerForQuestion,
  isSubmissionCountedAsOfficial,
} from '../../../services/evaluationEngine';
import { downloadExamJson } from '../../exam-builder/services/exportBundle';
import {
  buildSubSheetName,
  deleteExamFromLogbookAndSheet,
  ensureDepartmentSubSheet,
  fetchDeletionLogState,
  fetchExamConfigFromDrive,
  fetchExamLogbookState,
  fetchFacultyDirectoryState,
  fetchSheetSubmissionsForExam,
  generateTestCode,
  getDepartmentSheetConfig,
  saveDepartmentSheetConfig,
  syncExamToDriveAndLogbook,
  syncRosterToGoogleSheet,
  type FacultyDirectoryEntry,
} from '../../../services/integrations/googleSheetsService';
import { downloadEncryptedOfflineExamHtml } from '../../exam-builder/services/offlineExamBuilder';
import { compareMasterAndSlotQuestions } from '../../../services/storage/staticStore';
import { isSimulationActivelyTicking } from '../../../services/playgroundSimulator';
import type {
  AllowedStudent,
  DeletionLogEntry,
  DistributionType,
  Exam,
  LogbookEntry,
  Question,
  SessionMode,
  Submission,
} from '../../../types';
import { ConfirmModal } from '../../../shared/components/modals/ConfirmModal';
import { ExamDocumentImportPanel } from '../../question-bank/components/ExamDocumentImportPanel';
import { ExamEditor } from '../../exam-builder/components/ExamEditor';
import { GeoSecurityCard } from '../../exam-builder/components/GeoSecurityCard';
import { LiveQuizDashboardSection } from '../../live-quizzes/components/LiveQuizDashboardSection';
import { PasscodeSecurityCard } from '../../exam-builder/components/PasscodeSecurityCard';
import { ResultsDashboard } from '../../results/components/ResultsDashboard';
import { ShareExamModal } from '../../exam-builder/components/ShareExamModal';
import { StudentRosterManager } from '../../students/components/StudentRosterManager';
import { AnalyticsDashboardSection } from '../../analytics/components/AnalyticsDashboardSection';
import { HeaderSettingsControl } from '../../../shared/components/layout/HeaderSettingsControl';
import { PlaygroundSticker } from '../../../shared/components/common/PlaygroundSticker';
import { PaperStoryDashboardSection } from '../../../components/PaperStoryDashboardSection';
import { StudentProfileDirectorySection } from './StudentProfileDirectorySection';

interface AdminDashboardProps {
  user: AdminUser;
  onSignOut: () => void;
  onGoHome?: () => void;
}

type AdminView =
  | { type: 'list' }
  | { type: 'editor'; exam: Exam; openSlotCreator?: boolean; openConvertQuiz?: boolean }
  | { type: 'results'; examId: string };

type DashboardSection =
  | 'overview'
  | 'dashboard'
  | 'papers'
  | 'examinations'
  | 'live_quiz'
  | 'students'
  | 'faculty'
  | 'question_analytics'
  | 'attendance'
  | 'historical';

interface StudentAggregatedProfile {
  key: string;
  name: string;
  registerNumber: string;
  email: string;
  phoneNumber: string;
  department: string;
  eligibleCount: number;
  attendedCount: number;
  notAppearedCount: number;
  averagePct: number | null;
  testRecords: Array<{
    examId: string;
    testCode: string;
    examTitle: string;
    examDate: string;
    status: 'Confirmed' | 'Pending Sync' | 'Attended' | 'In Progress' | 'Not Appeared';
    marksObtained: number | null;
    maxMarks: number;
    percentage: number | null;
    rank: number | null;
    totalCandidates: number;
  }>;
  topicPerformance: Array<{
    topic: string;
    attempts: number;
    correct: number;
    accuracyPct: number;
  }>;
}

const VALID_DASHBOARD_SECTIONS: DashboardSection[] = [
  'overview',
  'dashboard',
  'papers',
  'examinations',
  'live_quiz',
  'students',
  'faculty',
  'question_analytics',
  'attendance',
  'historical',
];

function isValidDashboardSection(val: string | null): val is DashboardSection {
  return Boolean(val && (VALID_DASHBOARD_SECTIONS as string[]).includes(val));
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  onSignOut,
  onGoHome,
}) => {
  const [studentJumpRequest, setStudentJumpRequest] = useState<{
    studentKey: string;
    registerNumber?: string;
    name?: string;
    nonce: number;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get('level') !== 'student') return null;
    const studentKey = (params.get('student') || '').trim();
    const registerNumber = (params.get('reg') || '').trim();
    const name = (params.get('name') || '').trim();
    if (!studentKey && !registerNumber && !name) return null;
    return {
      studentKey,
      registerNumber: registerNumber || undefined,
      name: name || undefined,
      nonce: Date.now(),
    };
  });

  const [initialUrlAnalyticsLevel] = useState<'overall' | 'session' | 'student' | undefined>(() => {
    if (typeof window === 'undefined') return undefined;
    const lv = new URLSearchParams(window.location.search).get('level');
    if (lv === 'overall' || lv === 'session' || lv === 'student') return lv;
    return undefined;
  });

  const [pendingUrlView, setPendingUrlView] = useState<{
    view: 'results' | 'editor';
    examId: string;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const v = params.get('view');
    const examId = (params.get('examId') || '').trim();
    if ((v === 'results' || v === 'editor') && examId) {
      return { view: v, examId };
    }
    return null;
  });

  const [view, setView] = useState<AdminView>({ type: 'list' });
  const [activeSection, setActiveSection] = useState<DashboardSection>(() => {
    if (typeof window === 'undefined') return 'overview';
    const params = new URLSearchParams(window.location.search);
    const sec = params.get('section');
    if (isValidDashboardSection(sec)) return sec;
    const lv = params.get('level');
    if (lv === 'student' || lv === 'session' || lv === 'overall') return 'dashboard';
    return 'overview';
  });
  const [dashboardJumpRequest, setDashboardJumpRequest] = useState<{
    examId: string;
    nonce: number;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get('level') === 'session') {
      const examId = (params.get('exam') || '').trim();
      if (examId) return { examId, nonce: Date.now() };
    }
    return null;
  });

  const [initialUrlFilters] = useState<{
    deptFilter?: string;
    subjectFilter?: string;
    questionTypeFilter?: string;
    sessionFilter?: string;
    outcomeFilter?: 'all' | 'passed' | 'at_risk';
    constellationTopic?: string;
    studentQuery?: string;
  }>(() => {
    if (typeof window === 'undefined') return {};
    const params = new URLSearchParams(window.location.search);
    const out = params.get('outcome');
    return {
      deptFilter: params.get('dept') || undefined,
      subjectFilter: params.get('subject') || undefined,
      questionTypeFilter: params.get('qtype') || undefined,
      sessionFilter: params.get('session') || undefined,
      outcomeFilter:
        out === 'passed' || out === 'at_risk' || out === 'all' ? out : undefined,
      constellationTopic: params.get('topic') || undefined,
      studentQuery: params.get('q') || undefined,
    };
  });

  const [analyticsUrlState, setAnalyticsUrlState] = useState<{
    level: 'overall' | 'session' | 'student';
    examId?: string;
    studentKey?: string;
    registerNumber?: string;
    name?: string;
    deptFilter?: string;
    subjectFilter?: string;
    questionTypeFilter?: string;
    sessionFilter?: string;
    outcomeFilter?: 'all' | 'passed' | 'at_risk';
    constellationTopic?: string;
    studentQuery?: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.has('handoff')) {
      params.delete('handoff');
      const qs = params.toString();
      const cleanUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
      window.history.replaceState(null, '', cleanUrl);
    }
  }, []);

  const [exams, setExams] = useState<AdminExamSummary[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<Submission[]>([]);
  const [logbookEntries, setLogbookEntries] = useState<LogbookEntry[]>([]);
  const [deletionLogs, setDeletionLogs] = useState<DeletionLogEntry[]>([]);
  const [logbookAuthoritative, setLogbookAuthoritative] = useState(false);
  const [facultyDirectory, setFacultyDirectory] = useState<FacultyDirectoryEntry[]>([]);
  const [facultyAuthoritative, setFacultyAuthoritative] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshingRemote, setIsRefreshingRemote] = useState(false);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'draft' | 'closed'>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'paper' | 'slot' | 'live_quiz'>('all');
  const [recentRoleFilter, setRecentRoleFilter] = useState<'all' | 'slot' | 'paper' | 'live_quiz'>('all');
  const [selectedLiveQuizId, setSelectedLiveQuizId] = useState<string | null>(null);
  const [selectedPaperStoryId, setSelectedPaperStoryId] = useState<string | null>(null);
  const [shareModalExam, setShareModalExam] = useState<Exam | null>(null);

  const [selectedStudentKey, setSelectedStudentKey] = useState<string | null>(null);
  const [attendanceExamFilter, setAttendanceExamFilter] = useState<string>('all');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTestCode, setNewTestCode] = useState(() => generateTestCode(0));
  const [newSubject, setNewSubject] = useState('');
  const [newDuration, setNewDuration] = useState(30);
  const [newPassingPct, setNewPassingPct] = useState(40);
  const [newDistributionType, setNewDistributionType] = useState<DistributionType>('html');
  const [newCreateKind, setNewCreateKind] = useState<'paper' | 'session' | 'live_quiz'>('paper');
  const [newSessionMode, setNewSessionMode] = useState<SessionMode>('exam');
  const [newSlotName, setNewSlotName] = useState('Slot 1');
  const [newExamDate, setNewExamDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newStartTime, setNewStartTime] = useState('09:00');
  const [newEndTime, setNewEndTime] = useState('11:00');
  const [newRandomizeQuestions, setNewRandomizeQuestions] = useState(true);
  const [newRandomizeOptions, setNewRandomizeOptions] = useState(true);
  const [newRandomLimitEnabled, setNewRandomLimitEnabled] = useState(false);
  const [newRandomQuestionLimit, setNewRandomQuestionLimit] = useState(25);
  const [newImportedQuestions, setNewImportedQuestions] = useState<Question[]>([]);
  const [showSheetSettings, setShowSheetSettings] = useState(false);
  const [deptSpreadsheetId, setDeptSpreadsheetId] = useState(
    () => getDepartmentSheetConfig(user.department).spreadsheetId
  );
  const [deptScriptUrl, setDeptScriptUrl] = useState(
    () => getDepartmentSheetConfig(user.department).scriptUrl
  );
  const [deptDeploymentId, setDeptDeploymentId] = useState(
    () => getDepartmentSheetConfig(user.department).deploymentId
  );
  const [newAllowedStudents, setNewAllowedStudents] = useState<AllowedStudent[]>([]);
  const [newTimeLockEnabled, setNewTimeLockEnabled] = useState(true);
  const [newGeoLockEnabled, setNewGeoLockEnabled] = useState(false);
  const [newGeoLatitude, setNewGeoLatitude] = useState<number | undefined>(undefined);
  const [newGeoLongitude, setNewGeoLongitude] = useState<number | undefined>(undefined);
  const [newGeoRadiusMeters, setNewGeoRadiusMeters] = useState(200);
  const [newPasscodeLockEnabled, setNewPasscodeLockEnabled] = useState(false);
  const [newExamPasscode, setNewExamPasscode] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const [examPendingDelete, setExamPendingDelete] = useState<AdminExamSummary | null>(null);
  const [deleteChildSlotsChecked, setDeleteChildSlotsChecked] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [logbookEntryPendingDelete, setLogbookEntryPendingDelete] = useState<LogbookEntry | null>(
    null
  );
  const [isDeletingLogbookEntry, setIsDeletingLogbookEntry] = useState(false);

  const [isLoadingHistoricalAction, setIsLoadingHistoricalAction] = useState<string | null>(null);
  const [docPreviewModal, setDocPreviewModal] = useState<{
    title: string;
    docId?: string;
    text: string;
    entry: LogbookEntry;
  } | null>(null);

  const departmentName = (user.department || 'DemoDepartmentName01').trim() || 'DemoDepartmentName01';
  const facultyIdValue = (user.facultyId || 'FAC01').trim() || 'FAC01';

  const loadLocalState = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await adminApi.listExams();
      const snapshot = publicApi.getLocalSnapshot();
      setExams(res.exams);
      setAllSubmissions(snapshot.submissions);
      setLastRefreshedAt(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load examinations.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const syncInFlightRef = useRef(false);

  const syncRemoteDirectories = useCallback(
    async (silent = false) => {
      if (syncInFlightRef.current) {
        return;
      }
      syncInFlightRef.current = true;
      if (!silent) setIsRefreshingRemote(true);

      const hasBrokenAnswers = (ex: Exam) =>
        ex.questions.some(
          (q) =>
            (q.type === 'single_choice' ||
              q.type === 'multiple_choice' ||
              q.type === 'true_false') &&
            q.options.length > 0 &&
            (!Array.isArray(q.correctOptionIds) ||
              q.correctOptionIds.length === 0 ||
              !q.correctOptionIds.some((cid) => q.options.some((o) => o.id === cid)))
        );

      const refreshLocalSnapshotState = async () => {
        const snapshot = publicApi.getLocalSnapshot();
        const res = await adminApi.listExams();
        setExams(res.exams);
        setAllSubmissions(snapshot.submissions);
        setLastRefreshedAt(new Date().toLocaleTimeString());
        return res.exams;
      };

      try {
        const [logbookRes, facultyRes] = await Promise.all([
          fetchExamLogbookState(deptScriptUrl),
          fetchFacultyDirectoryState(),
        ]);

        if (facultyRes.ok) {
          setFacultyDirectory(facultyRes.entries);
          setFacultyAuthoritative(true);
        }

        if (logbookRes.ok) {
          setLogbookEntries(logbookRes.entries);
          setLogbookAuthoritative(true);
          await adminApi.reconcileWithLogbook(logbookRes.entries);

          // Step 1: Immediate fast pass — create/patch lightweight Exam records from Exam_Logbook so all 18 exams & summary counts appear in ~2s
          const preHydrationRes = await adminApi.listExams();
          const preHydrationExams = preHydrationRes.exams;
          const entriesNewestFirst = [...logbookRes.entries].reverse();

          for (const entry of entriesNewestFirst) {
            const targetTab = (entry.resultTabName || '').trim().toLowerCase();
            const targetCode = (entry.testCode || '').trim().toLowerCase();
            const existingMatch = preHydrationExams.find(
              (ex) =>
                (targetTab &&
                  ((ex.subSheetName || '').trim().toLowerCase() === targetTab ||
                    (ex.previousSubSheetName || '').trim().toLowerCase() === targetTab)) ||
                (targetCode && (ex.testCode || '').trim().toLowerCase() === targetCode)
            );
            if (
              !existingMatch ||
              existingMatch.logbookAttended !== entry.attended ||
              existingMatch.logbookAverageMark !== entry.averageMark ||
              existingMatch.logbookHighestMark !== entry.highestMark ||
              existingMatch.logbookEligibleStudents !== entry.eligibleStudents ||
              (!existingMatch.googleDocId && entry.googleDocId) ||
              (!existingMatch.configFileId && entry.configFileId) ||
              (!existingMatch.driveFolderId && entry.driveFolderId) ||
              (entry.examName && existingMatch.title !== entry.examName) ||
              (entry.paperRole && existingMatch.paperRole !== entry.paperRole) ||
              (entry.slotName && existingMatch.slotName !== entry.slotName) ||
              (entry.sessionMode && existingMatch.sessionMode !== entry.sessionMode)
            ) {
              await adminApi.hydrateExamFromDriveConfig(entry, null);
            }
          }

          const existingExams = await refreshLocalSnapshotState();
          setIsLoading(false);

          // Step 2: Hydrate full Drive Config JSONs prioritizing newest, attended, and live_quiz entries first
          const prioritizedEntries = [...entriesNewestFirst].sort((a, b) => {
            const aActive = (a.attended || 0) > 0 || a.sessionMode === 'live_quiz' ? 1 : 0;
            const bActive = (b.attended || 0) > 0 || b.sessionMode === 'live_quiz' ? 1 : 0;
            return bActive - aActive;
          });

          const entriesNeedingConfig = prioritizedEntries.filter((entry) => {
            const targetTab = (entry.resultTabName || '').trim().toLowerCase();
            const targetCode = (entry.testCode || '').trim().toLowerCase();
            const existingMatch = existingExams.find(
              (ex) =>
                (targetTab &&
                  ((ex.subSheetName || '').trim().toLowerCase() === targetTab ||
                    (ex.previousSubSheetName || '').trim().toLowerCase() === targetTab)) ||
                (targetCode && (ex.testCode || '').trim().toLowerCase() === targetCode)
            );
            return (
              !existingMatch ||
              existingMatch.questions.length === 0 ||
              hasBrokenAnswers(existingMatch) ||
              ((existingMatch.allowedStudents?.length || 0) === 0 &&
                (entry.eligibleStudents || 0) > 0)
            );
          });

          const CONFIG_BATCH_SIZE = 2;
          for (let i = 0; i < entriesNeedingConfig.length; i += CONFIG_BATCH_SIZE) {
            const batch = entriesNeedingConfig.slice(i, i + CONFIG_BATCH_SIZE);
            await Promise.allSettled(
              batch.map(async (entry) => {
                if (entry.configFileId || entry.googleDocId || entry.testCode) {
                  const cfgRes = await fetchExamConfigFromDrive({
                    scriptUrl: deptScriptUrl,
                    spreadsheetId: deptSpreadsheetId,
                    configFileId: entry.configFileId,
                    googleDocId: entry.googleDocId,
                    testCode: entry.testCode,
                  });
                  if (cfgRes.ok && (cfgRes.config || cfgRes.googleDocText)) {
                    await adminApi.hydrateExamFromDriveConfig(
                      entry,
                      cfgRes.config,
                      { googleDocText: cfgRes.googleDocText }
                    );
                  }
                }
              })
            );
            await refreshLocalSnapshotState();
          }
        }

        // Step 3: Fetch sheet submissions for active/attended exams newest-first in controlled batches of 2
        const afterHydrationExams = await refreshLocalSnapshotState();
        const todayStr = new Date().toISOString().slice(0, 10);
        const sheetTargets = afterHydrationExams
          .filter((ex) => {
            if (!ex.subSheetName && !ex.spreadsheetId) return false;
            if (!logbookRes.ok) return true;
            const hasLogbookAttendance = (Number(ex.logbookAttended) || 0) > 0;
            const hasLocalSubmissions = (Number(ex.submissionCount) || 0) > 0;
            const isLiveQuiz = ex.sessionMode === 'live_quiz';
            const isTodayOrRecent =
              ex.examDate === todayStr ||
              (ex.updatedAt && ex.updatedAt.slice(0, 10) === todayStr);
            return hasLogbookAttendance || hasLocalSubmissions || isLiveQuiz || isTodayOrRecent;
          })
          .sort((a, b) => {
            const aPriority =
              (a.sessionMode === 'live_quiz' ? 4 : 0) +
              ((a.logbookAttended || 0) > 0 ? 2 : 0) +
              (a.paperRole === 'slot' ? 1 : 0);
            const bPriority =
              (b.sessionMode === 'live_quiz' ? 4 : 0) +
              ((b.logbookAttended || 0) > 0 ? 2 : 0) +
              (b.paperRole === 'slot' ? 1 : 0);
            if (bPriority !== aPriority) return bPriority - aPriority;
            return (b.examDate || b.createdAt || '').localeCompare(a.examDate || a.createdAt || '');
          });

        if (navigator.onLine && sheetTargets.length > 0) {
          const SHEET_BATCH = 2;
          for (let i = 0; i < sheetTargets.length; i += SHEET_BATCH) {
            const batch = sheetTargets.slice(i, i + SHEET_BATCH);
            await Promise.allSettled(
              batch.map(async (ex) => {
                const res = await fetchSheetSubmissionsForExam(ex);
                if (res.ok) {
                  await adminApi.mergeSheetSubmissions(ex.id, res.rows, res.found);
                }
              })
            );
            await refreshLocalSnapshotState();
          }
        }

        // Step 4: Fetch Deletion_Log after primary logbook & sheet sync
        const delLogRes = await fetchDeletionLogState(deptScriptUrl);
        if (delLogRes.ok) {
          setDeletionLogs(delLogRes.logs);
        }

        await refreshLocalSnapshotState();
      } finally {
        syncInFlightRef.current = false;
        if (!silent) setIsRefreshingRemote(false);
        setIsLoading(false);
      }
    },
    [deptScriptUrl, deptSpreadsheetId]
  );

  useEffect(() => {
    if (navigator.onLine) {
      setIsLoading(true);
      syncRemoteDirectories(true);
    } else {
      loadLocalState();
    }
  }, [loadLocalState, syncRemoteDirectories]);

  // Live 15-second dashboard auto-refresh
  useEffect(() => {
    if (!autoRefreshEnabled || view.type !== 'list') return;
    const timer = window.setInterval(() => {
      syncRemoteDirectories(true);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [autoRefreshEnabled, view.type, syncRemoteDirectories]);

  // Fast 2.5-second refresh when an in-memory playground exam/quiz is actively simulating students
  const hasActivePlaygroundSim = useMemo(
    () => exams.some((ex) => isSimulationActivelyTicking(ex.id)),
    [exams]
  );

  useEffect(() => {
    if (!hasActivePlaygroundSim || view.type !== 'list') return;
    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const res = await adminApi.listExams();
          const snapshot = publicApi.getLocalSnapshot();
          setExams(res.exams);
          setAllSubmissions(snapshot.submissions);
        } catch {
          // ignore transient poll error
        }
      })();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [hasActivePlaygroundSim, view.type]);

  const childSlotCountByPaper = useMemo(() => {
    const counts = new Map<string, number>();
    const codeToPaperId = new Map<string, string>();
    for (const ex of exams) {
      if (ex.paperRole !== 'slot' && ex.testCode) {
        codeToPaperId.set(ex.testCode.trim().toLowerCase(), ex.id);
      }
    }
    for (const ex of exams) {
      if (ex.paperRole !== 'slot') continue;
      const parentId =
        (ex.parentPaperId && exams.some((p) => p.id === ex.parentPaperId)
          ? ex.parentPaperId
          : undefined) ||
        (ex.parentPaperTestCode
          ? codeToPaperId.get(ex.parentPaperTestCode.trim().toLowerCase())
          : undefined);
      if (parentId) {
        counts.set(parentId, (counts.get(parentId) || 0) + 1);
      }
    }
    return counts;
  }, [exams]);

  const masterPapersCount = useMemo(
    () => exams.filter((ex) => ex.paperRole !== 'slot').length,
    [exams]
  );
  const slotSessionsCount = useMemo(
    () => exams.filter((ex) => ex.paperRole === 'slot').length,
    [exams]
  );
  const liveQuizCount = useMemo(
    () => exams.filter((ex) => ex.sessionMode === 'live_quiz').length,
    [exams]
  );

  const recentExaminations = useMemo(() => {
    return exams.filter((ex) => {
      if (recentRoleFilter === 'live_quiz') return ex.sessionMode === 'live_quiz';
      if (recentRoleFilter === 'slot') return ex.paperRole === 'slot';
      if (recentRoleFilter === 'paper') return ex.paperRole !== 'slot';
      return true;
    });
  }, [exams, recentRoleFilter]);

  const filteredExams = useMemo(() => {
    return exams.filter((ex) => {
      if (roleFilter === 'live_quiz' && ex.sessionMode !== 'live_quiz') return false;
      if (roleFilter === 'slot' && ex.paperRole !== 'slot') return false;
      if (roleFilter === 'paper' && ex.paperRole === 'slot') return false;
      if (statusFilter !== 'all' && ex.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          ex.title.toLowerCase().includes(q) ||
          ex.subject.toLowerCase().includes(q) ||
          (ex.slotName || '').toLowerCase().includes(q) ||
          (ex.parentPaperTitle || '').toLowerCase().includes(q) ||
          (ex.testCode || '').toLowerCase().includes(q) ||
          (ex.subSheetName || '').toLowerCase().includes(q) ||
          ex.slug.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [exams, roleFilter, statusFilter, searchQuery]);

  const previewSubSheetName = useMemo(
    () =>
      newCreateKind === 'paper'
        ? ''
        : buildSubSheetName({
            examTitle: newTitle || 'ExaminationName',
            slotName:
              newCreateKind === 'live_quiz'
                ? newSlotName.trim() || 'Live Quiz'
                : newSlotName.trim() || 'Slot 1',
            examDate: newExamDate,
            windowStart: newStartTime,
            windowEnd: newEndTime,
            facultyId: facultyIdValue,
          }),
    [newCreateKind, newTitle, newSlotName, newExamDate, newStartTime, newEndTime, facultyIdValue]
  );

  // Cross-exam Student Profiles
  const studentProfiles = useMemo<StudentAggregatedProfile[]>(() => {
    const canonicalReg = (raw: string | undefined | null) =>
      String(raw || '')
        .trim()
        .replace(/[\s_-]+/g, '')
        .toLowerCase();

    const profileMap = new Map<
      string,
      {
        key: string;
        name: string;
        registerNumber: string;
        email: string;
        phoneNumber: string;
        department: string;
        examMap: Map<string, Exam>;
      }
    >();
    const emailToKeyMap = new Map<string, string>();
    const canonRegToKeyMap = new Map<string, string>();

    for (const ex of exams) {
      for (const stu of ex.allowedStudents || []) {
        const emailLower = (stu.email || '').trim().toLowerCase();
        const regLower = stu.registerNumber.trim().toLowerCase();
        const regCanon = canonicalReg(stu.registerNumber);
        const existingKey =
          (regCanon && canonRegToKeyMap.get(regCanon)) ||
          (regLower && profileMap.has(regLower) ? regLower : undefined) ||
          (emailLower && emailToKeyMap.get(emailLower)) ||
          undefined;
        const key = existingKey || regLower || emailLower;
        if (!key) continue;
        const cur = profileMap.get(key) || {
          key,
          name: stu.name,
          registerNumber: stu.registerNumber,
          email: stu.email,
          phoneNumber: stu.phoneNumber,
          department: ex.department || departmentName,
          examMap: new Map<string, Exam>(),
        };
        cur.examMap.set(ex.id, ex);
        profileMap.set(key, cur);
        if (regCanon) canonRegToKeyMap.set(regCanon, key);
        if (emailLower) emailToKeyMap.set(emailLower, key);
      }
    }

    for (const sub of allSubmissions) {
      const regLower = sub.registerNumber.trim().toLowerCase();
      const regCanon = canonicalReg(sub.registerNumber);
      const emailLower = (sub.studentEmail || '').trim().toLowerCase();
      const resolvedKey =
        (regLower && profileMap.has(regLower) ? regLower : undefined) ||
        (regCanon ? canonRegToKeyMap.get(regCanon) : undefined) ||
        (emailLower ? emailToKeyMap.get(emailLower) : undefined) ||
        regLower ||
        emailLower;
      if (!resolvedKey) continue;

      const ex = exams.find((e) => e.id === sub.examId);
      const cur = profileMap.get(resolvedKey) || {
        key: resolvedKey,
        name: sub.studentName,
        registerNumber: sub.registerNumber,
        email: sub.studentEmail || '',
        phoneNumber: sub.studentPhone || '',
        department: ex?.department || departmentName,
        examMap: new Map<string, Exam>(),
      };
      if (ex) cur.examMap.set(ex.id, ex);
      if (!cur.email && sub.studentEmail) cur.email = sub.studentEmail;
      if (!cur.phoneNumber && sub.studentPhone) cur.phoneNumber = sub.studentPhone;
      profileMap.set(resolvedKey, cur);
      if (regCanon && !canonRegToKeyMap.has(regCanon)) {
        canonRegToKeyMap.set(regCanon, resolvedKey);
      }
      if (emailLower && !emailToKeyMap.has(emailLower)) {
        emailToKeyMap.set(emailLower, resolvedKey);
      }
    }

    const findSubmissionForProfile = (
      examId: string,
      regKey: string,
      profileRegisterNumber: string,
      profileEmail: string
    ): Submission | undefined => {
      const emailLow = (profileEmail || '').trim().toLowerCase();
      const targetCanon = canonicalReg(profileRegisterNumber || regKey);
      return (
        allSubmissions.find(
          (s) =>
            s.examId === examId &&
            (s.registerNumber.trim().toLowerCase() === regKey ||
              (targetCanon && canonicalReg(s.registerNumber) === targetCanon))
        ) ||
        (emailLow
          ? allSubmissions.find(
              (s) =>
                s.examId === examId &&
                (s.studentEmail || '').trim().toLowerCase() === emailLow
            )
          : undefined)
      );
    };

    // Rank map per exam
    const ranksByExam = new Map<string, Map<string, { rank: number; total: number }>>();
    for (const ex of exams) {
      const submittedForEx = allSubmissions
        .filter((s) => s.examId === ex.id && isSubmissionCountedAsOfficial(s, ex))
        .sort((a, b) => b.totalMarksObtained - a.totalMarksObtained);
      const rMap = new Map<string, { rank: number; total: number }>();
      submittedForEx.forEach((s, idx) => {
        const rankEntry = { rank: idx + 1, total: submittedForEx.length };
        const regLow = s.registerNumber.trim().toLowerCase();
        const regCan = canonicalReg(s.registerNumber);
        rMap.set(regLow, rankEntry);
        if (regCan) rMap.set(regCan, rankEntry);
        if (s.studentEmail) {
          rMap.set(s.studentEmail.trim().toLowerCase(), rankEntry);
        }
      });
      ranksByExam.set(ex.id, rMap);
    }

    return Array.from(profileMap.values())
      .map((entry) => {
        const testRecords: StudentAggregatedProfile['testRecords'] = [];
        const topicMap = new Map<string, { attempts: number; correct: number }>();
        let pctSum = 0;
        let pctCount = 0;

        for (const ex of entry.examMap.values()) {
          const sub = findSubmissionForProfile(
            ex.id,
            entry.key,
            entry.registerNumber,
            entry.email
          );
          // Skip unattempted container Master Papers that have child Session Slots
          if (
            ex.paperRole !== 'slot' &&
            (childSlotCountByPaper.get(ex.id) || 0) > 0 &&
            !sub
          ) {
            continue;
          }
          const examRanks = ranksByExam.get(ex.id);
          const entryCanon = canonicalReg(entry.registerNumber || entry.key);
          const rankInfo =
            examRanks?.get(entry.key) ||
            (entryCanon ? examRanks?.get(entryCanon) : undefined) ||
            (entry.email ? examRanks?.get(entry.email.trim().toLowerCase()) : undefined);

          const logbookMatch = logbookEntries.find(
            (le) =>
              (ex.subSheetName &&
                le.resultTabName.trim().toLowerCase() === ex.subSheetName.trim().toLowerCase()) ||
              (ex.previousSubSheetName &&
                le.resultTabName.trim().toLowerCase() ===
                  ex.previousSubSheetName.trim().toLowerCase()) ||
              (ex.testCode &&
                le.testCode.trim().toLowerCase() === ex.testCode.trim().toLowerCase())
          );

          let status: StudentAggregatedProfile['testRecords'][number]['status'] = 'Not Appeared';
          if (sub) {
            if (sub.status === 'in_progress') {
              status = 'In Progress';
            } else if (sub.syncStatus === 'confirmed') {
              status = 'Confirmed';
            } else if (sub.syncStatus === 'pending_sync') {
              status = 'Pending Sync';
            } else {
              status = 'Attended';
            }
          }

          const effectiveExamMarks = getEffectiveExamTotalMarks(ex);
          const effectiveMaxMarks =
            effectiveExamMarks > 0
              ? effectiveExamMarks
              : sub?.maxMarks || logbookMatch?.totalMarks || 0;

          const effectiveMarksObtained =
            sub && isSubmissionCountedAsOfficial(sub, ex)
              ? Number(sub.totalMarksObtained) || 0
              : null;

          const effectivePct =
            effectiveMarksObtained !== null
              ? sub && sub.percentage > 0
                ? sub.percentage
                : effectiveMaxMarks > 0
                  ? Math.round((effectiveMarksObtained / effectiveMaxMarks) * 1000) / 10
                  : 0
              : null;

          if (sub && isSubmissionCountedAsOfficial(sub, ex)) {
            if (effectivePct !== null) {
              pctSum += effectivePct;
              pctCount++;
            }
            if (ex.questions.length > 0) {
              ex.questions.forEach((q, qIdx) => {
                const rec = getSubmissionAnswerForQuestion(sub, q, qIdx);
                if (!rec || rec.evaluationState === 'unanswered') return;
                const topicLabel = (q.topic || ex.subject || 'General').trim();
                const prev = topicMap.get(topicLabel) || { attempts: 0, correct: 0 };
                prev.attempts += 1;
                if (
                  rec.isCorrect === true ||
                  rec.evaluationState === 'auto_correct' ||
                  (rec.marksAwarded !== null && rec.marksAwarded >= q.marks && q.marks > 0)
                ) {
                  prev.correct += 1;
                }
                topicMap.set(topicLabel, prev);
              });
            } else {
              for (const rec of Object.values(sub.answers || {})) {
                if (!rec || rec.evaluationState === 'unanswered') continue;
                const topicLabel = (rec.topic || ex.subject || 'General').trim() || 'General';
                const prev = topicMap.get(topicLabel) || { attempts: 0, correct: 0 };
                prev.attempts += 1;
                if (rec.isCorrect === true || rec.evaluationState === 'auto_correct') {
                  prev.correct += 1;
                }
                topicMap.set(topicLabel, prev);
              }
            }
          }

          testRecords.push({
            examId: ex.id,
            testCode: ex.testCode || '—',
            examTitle: ex.title,
            examDate: ex.examDate || ex.createdAt.slice(0, 10),
            status,
            marksObtained: effectiveMarksObtained,
            maxMarks: effectiveMaxMarks,
            percentage: effectivePct,
            rank: rankInfo?.rank || null,
            totalCandidates: rankInfo?.total || 0,
          });
        }

        const attendedCount = testRecords.filter(
          (r) => r.status === 'Confirmed' || r.status === 'Pending Sync' || r.status === 'Attended'
        ).length;
        const eligibleCount = testRecords.length;

        const topicPerformance = Array.from(topicMap.entries())
          .map(([topic, d]) => ({
            topic,
            attempts: d.attempts,
            correct: d.correct,
            accuracyPct: d.attempts > 0 ? Math.round((d.correct / d.attempts) * 100) : 0,
          }))
          .sort((a, b) => b.attempts - a.attempts);

        return {
          key: entry.key,
          name: entry.name,
          registerNumber: entry.registerNumber,
          email: entry.email,
          phoneNumber: entry.phoneNumber,
          department: entry.department,
          eligibleCount,
          attendedCount,
          notAppearedCount: Math.max(0, eligibleCount - attendedCount),
          averagePct: pctCount > 0 ? Math.round((pctSum / pctCount) * 10) / 10 : null,
          testRecords,
          topicPerformance,
        };
      })
      .sort((a, b) => b.attendedCount - a.attendedCount || a.name.localeCompare(b.name));
  }, [exams, allSubmissions, departmentName, logbookEntries, childSlotCountByPaper]);

  // Cross-exam Question Type Analytics
  const topicAnalytics = useMemo(() => {
    const map = new Map<
      string,
      {
        topic: string;
        questionCount: number;
        attempts: number;
        correct: number;
        marksSum: number;
        maxMarksSum: number;
        timeSum: number;
      }
    >();

    for (const ex of exams) {
      const subs = allSubmissions.filter(
        (s) => s.examId === ex.id && isSubmissionCountedAsOfficial(s, ex)
      );
      if (ex.questions.length > 0) {
        ex.questions.forEach((q, qIdx) => {
          const topic = (q.topic || ex.subject || 'General').trim() || 'General';
          const row = map.get(topic) || {
            topic,
            questionCount: 0,
            attempts: 0,
            correct: 0,
            marksSum: 0,
            maxMarksSum: 0,
            timeSum: 0,
          };
          row.questionCount += 1;

          for (const sub of subs) {
            const rec = getSubmissionAnswerForQuestion(sub, q, qIdx);
            if (!rec || rec.evaluationState === 'unanswered') continue;
            row.attempts += 1;
            if (
              rec.isCorrect === true ||
              rec.evaluationState === 'auto_correct' ||
              (rec.marksAwarded !== null && rec.marksAwarded >= q.marks && q.marks > 0)
            ) {
              row.correct += 1;
            }
            row.marksSum += rec.marksAwarded ?? 0;
            row.maxMarksSum += q.marks;
            row.timeSum += rec.timeSpentSeconds || 0;
          }
          map.set(topic, row);
        });
      } else if (subs.length > 0) {
        const keyTopicMap = new Map<string, string>();
        for (const sub of subs) {
          for (const [qKey, rec] of Object.entries(sub.answers || {})) {
            if (!rec) continue;
            const topic = (rec.topic || ex.subject || 'General').trim() || 'General';
            if (!keyTopicMap.has(qKey)) {
              keyTopicMap.set(qKey, topic);
            }
            if (rec.evaluationState === 'unanswered') continue;
            const row = map.get(topic) || {
              topic,
              questionCount: 0,
              attempts: 0,
              correct: 0,
              marksSum: 0,
              maxMarksSum: 0,
              timeSum: 0,
            };
            row.attempts += 1;
            if (rec.isCorrect === true || rec.evaluationState === 'auto_correct') {
              row.correct += 1;
            }
            row.marksSum += rec.marksAwarded ?? 0;
            row.maxMarksSum +=
              typeof rec.marksAwarded === 'number' && rec.marksAwarded > 0
                ? rec.marksAwarded
                : 1;
            row.timeSum += rec.timeSpentSeconds || 0;
            map.set(topic, row);
          }
        }
        for (const topic of keyTopicMap.values()) {
          const row = map.get(topic) || {
            topic,
            questionCount: 0,
            attempts: 0,
            correct: 0,
            marksSum: 0,
            maxMarksSum: 0,
            timeSum: 0,
          };
          row.questionCount += 1;
          map.set(topic, row);
        }
      }
    }

    return Array.from(map.values())
      .map((r) => ({
        ...r,
        accuracyPct: r.attempts > 0 ? Math.round((r.correct / r.attempts) * 100) : 0,
        avgScorePct: r.maxMarksSum > 0 ? Math.round((r.marksSum / r.maxMarksSum) * 100) : 0,
        avgTimeSec: r.attempts > 0 ? Math.round(r.timeSum / r.attempts) : 0,
      }))
      .sort((a, b) => b.questionCount - a.questionCount || b.attempts - a.attempts);
  }, [exams, allSubmissions]);

  // Faculty merged directory
  const facultyRows = useMemo(() => {
    const map = new Map<
      string,
      {
        facultyId: string;
        facultyName: string;
        department: string;
        email: string;
        testsCreated: number;
        completedAttempts: number;
        eligibleStudents: number;
      }
    >();

    for (const f of facultyDirectory) {
      const idKey = f.facultyId.trim().toLowerCase();
      if (!idKey) continue;
      map.set(idKey, {
        facultyId: f.facultyId,
        facultyName: f.facultyName,
        department: f.department || departmentName,
        email: f.email,
        testsCreated: 0,
        completedAttempts: 0,
        eligibleStudents: 0,
      });
    }

    // Include current user only if Super Admin or offline fallback
    const selfKey = facultyIdValue.toLowerCase();
    if ((!facultyAuthoritative || user.role === 'super_admin') && !map.has(selfKey)) {
      map.set(selfKey, {
        facultyId: facultyIdValue,
        facultyName: user.name,
        department: departmentName,
        email: user.email,
        testsCreated: 0,
        completedAttempts: 0,
        eligibleStudents: 0,
      });
    }

    for (const ex of exams) {
      const fKey = (ex.facultyId || facultyIdValue).trim().toLowerCase();
      const row = map.get(fKey) || {
        facultyId: ex.facultyId || facultyIdValue,
        facultyName: ex.createdByName || 'Faculty',
        department: ex.department || departmentName,
        email: ex.createdByEmail || '',
        testsCreated: 0,
        completedAttempts: 0,
        eligibleStudents: 0,
      };
      row.testsCreated += 1;
      row.completedAttempts += ex.submissionCount;
      row.eligibleStudents += ex.allowedStudents?.length || ex.logbookEligibleStudents || 0;
      map.set(fKey, row);
    }

    return Array.from(map.values()).sort(
      (a, b) => b.testsCreated - a.testsCreated || a.facultyId.localeCompare(b.facultyId)
    );
  }, [facultyDirectory, facultyAuthoritative, exams, facultyIdValue, user, departmentName]);

  // Per-exam Attendance stats
  const attendanceSummaries = useMemo(() => {
    const targetExams =
      attendanceExamFilter === 'all'
        ? exams
        : exams.filter((e) => e.id === attendanceExamFilter);

    return targetExams.map((ex) => {
      const subs = allSubmissions.filter((s) => s.examId === ex.id);
      const submitted = subs.filter((s) => isSubmissionCountedAsOfficial(s, ex));
      const confirmed = submitted.filter((s) => s.syncStatus === 'confirmed').length;
      const pendingSync = submitted.filter((s) => s.syncStatus === 'pending_sync').length;
      const localRecorded = submitted.length - confirmed - pendingSync;
      const inProgress = subs.filter(
        (s) => s.status === 'in_progress' && !isSubmissionCountedAsOfficial(s, ex)
      ).length;

      const logbookMatch = logbookEntries.find(
        (le) =>
          (ex.subSheetName &&
            le.resultTabName.trim().toLowerCase() === ex.subSheetName.trim().toLowerCase()) ||
          (ex.testCode &&
            le.testCode.trim().toLowerCase() === ex.testCode.trim().toLowerCase())
      );

      const eligible =
        (ex.allowedStudents?.length || 0) > 0
          ? ex.allowedStudents!.length
          : logbookMatch?.eligibleStudents || 0;
      const effectiveExMarks = getEffectiveExamTotalMarks(ex);
      const maxMarks =
        effectiveExMarks > 0 ? effectiveExMarks : logbookMatch?.totalMarks || 0;

      const useLogbookFallback =
        submitted.length === 0 && (logbookMatch?.attended || 0) > 0;
      const attended = useLogbookFallback
        ? logbookMatch!.attended
        : submitted.length;
      const notAppeared = Math.max(0, eligible - attended - inProgress);

      const computedAvgMark =
        submitted.length > 0
          ? Math.round(
              (submitted.reduce((acc, s) => acc + (Number(s.totalMarksObtained) || 0), 0) /
                submitted.length) *
                10
            ) / 10
          : 0;
      const avgMark =
        useLogbookFallback || (computedAvgMark === 0 && (logbookMatch?.averageMark || 0) > 0)
          ? Number(logbookMatch?.averageMark || 0)
          : computedAvgMark;

      return {
        exam: ex,
        eligible,
        maxMarks,
        attended,
        confirmed: useLogbookFallback ? logbookMatch!.attended : confirmed + localRecorded,
        pendingSync,
        inProgress,
        notAppeared,
        avgMark,
        submissions: subs,
      };
    });
  }, [exams, allSubmissions, attendanceExamFilter, logbookEntries]);

  // Historical Papers (Strictly from Exam_Logbook when online, newest first)
  const mergedHistoricalRows = useMemo<LogbookEntry[]>(() => {
    const sortNewestFirst = (list: LogbookEntry[]): LogbookEntry[] => {
      return list
        .map((row, idx) => ({ row, idx }))
        .sort((a, b) => {
          const aDate = String(a.row.createdDate || a.row.examDate || '').trim();
          const bDate = String(b.row.createdDate || b.row.examDate || '').trim();
          if (aDate && bDate && aDate !== bDate) {
            return bDate.localeCompare(aDate);
          }
          // Exam_Logbook appends newer rows at the bottom, so higher row index = newer paper
          return b.idx - a.idx;
        })
        .map((x) => x.row);
    };

    if (logbookAuthoritative) {
      return sortNewestFirst(logbookEntries);
    }
    const seen = new Set<string>();
    const combined: LogbookEntry[] = [];

    for (const row of logbookEntries) {
      const k = (row.resultTabName || row.testCode || row.examName).toLowerCase();
      seen.add(k);
      combined.push(row);
    }

    for (const ex of exams) {
      const k = (ex.subSheetName || ex.testCode || ex.title).toLowerCase();
      if (seen.has(k)) continue;
      const subs = allSubmissions.filter(
        (s) => s.examId === ex.id && isSubmissionCountedAsOfficial(s, ex)
      );
      const eligible = ex.allowedStudents?.length || 0;
      const attended = subs.length;
      const avg =
        attended > 0
          ? Math.round((subs.reduce((s, x) => s + x.totalMarksObtained, 0) / attended) * 10) / 10
          : 0;
      const high =
        attended > 0 ? Math.max(...subs.map((x) => x.totalMarksObtained)) : 0;

      combined.push({
        testCode: ex.testCode || '—',
        examName: ex.title,
        facultyId: ex.facultyId || facultyIdValue,
        facultyName: ex.createdByName || user.name,
        createdDate: ex.createdAt.slice(0, 10),
        examDate: ex.examDate || ex.createdAt.slice(0, 10),
        scheduleWindow: `${ex.windowStart || '09:00'} - ${ex.windowEnd || '11:00'}`,
        totalMarks: getEffectiveExamTotalMarks(ex) || ex.totalMarks,
        eligibleStudents: eligible,
        attended,
        notAppeared: Math.max(0, eligible - attended),
        averageMark: avg,
        highestMark: high,
        googleDocName: ex.googleDocName || `${ex.testCode || ex.title} QuestionPaper`,
        googleDocId: ex.googleDocId || '',
        configFileId: ex.configFileId || '',
        resultTabName: ex.subSheetName || ex.slug,
        distributionType:
          ex.distributionType === 'link'
            ? 'Link (Restricted)'
            : 'HTML',
        driveFolderId: ex.driveFolderId,
      });
    }

    return sortNewestFirst(combined);
  }, [logbookAuthoritative, logbookEntries, exams, allSubmissions, facultyIdValue, user.name]);

  const handleSaveDepartmentConfig = () => {
    saveDepartmentSheetConfig({
      department: departmentName,
      spreadsheetId: deptSpreadsheetId,
      deploymentId: deptDeploymentId,
      scriptUrl: deptScriptUrl,
    });
    setStatusMessage(`Saved Google DataBase settings for department "${departmentName}".`);
  };

  const handleDownloadOfflineHtml = async (exam: AdminExamSummary) => {
    setError(null);
    try {
      let examToExport: AdminExamSummary = exam;
      let syncMsg = '';
      if (navigator.onLine) {
        const syncRes = await syncExamToDriveAndLogbook(exam);
        if (syncRes.ok) {
          let rosterMessage = '';
          if (
            syncRes.subSheetSynced === undefined &&
            (exam.allowedStudents?.length || 0) > 0 &&
            (syncRes.tabName || exam.subSheetName)
          ) {
            const rosterRes = await syncRosterToGoogleSheet({
              ...exam,
              subSheetName: syncRes.tabName || exam.subSheetName,
            });
            if (rosterRes.ok) {
              rosterMessage = ` Pre-populated ${exam.allowedStudents!.length} student row(s).`;
            }
          }
          const { exam: updated } = await adminApi.updateExam(exam.id, {
            subSheetName: syncRes.tabName || exam.subSheetName,
            subSheetSyncStatus: 'created',
            subSheetSyncMessage: syncRes.message,
            driveFolderId: syncRes.driveFolderId || exam.driveFolderId,
            driveFolderUrl: syncRes.driveFolderUrl || exam.driveFolderUrl,
            googleDocName: syncRes.googleDocName || exam.googleDocName,
            googleDocId: syncRes.googleDocId || exam.googleDocId,
            googleDocUrl: syncRes.googleDocUrl || exam.googleDocUrl,
            configFileId: syncRes.configFileId || exam.configFileId,
            questionsSyncedAt: new Date().toISOString(),
            logbookSyncedAt: syncRes.logbookSyncedAt || exam.logbookSyncedAt,
          });
          examToExport = {
            ...exam,
            ...updated,
          };
          await loadLocalState();
          syncMsg = syncRes.docError
            ? ` Synced to Exam_Logbook (${syncRes.docError}).${rosterMessage}`
            : ` Synced Exam_Logbook & Drive Doc.${rosterMessage}`;
        }
      }
      const res = await downloadEncryptedOfflineExamHtml(examToExport);
      const timeNote =
        examToExport.timeLockEnabled !== false
          ? `locked to ${examToExport.examDate || 'scheduled date'} (${examToExport.windowStart || '00:00'}–${examToExport.windowEnd || '23:59'})`
          : 'Open Anytime (Time Lock OFF)';
      const geoNote = examToExport.geoLockEnabled
        ? ` + Location Lock (${examToExport.geoRadiusMeters ?? 200}m via Exam_Logbook)`
        : '';
      const passNote = examToExport.passcodeLockEnabled ? ' + Faculty Passcode Lock' : '';
      const randomLimitNote =
        examToExport.randomQuestionLimit && examToExport.randomQuestionLimit > 0
          ? ` + ${Math.min(examToExport.randomQuestionLimit, examToExport.questions.length)}/${examToExport.questions.length} Random Questions`
          : '';
      setStatusMessage(
        `Downloaded "${res.filename}" (${timeNote}${geoNote}${passNote}${randomLimitNote}; coordinates & passcode stay in Exam_Logbook only).${syncMsg}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate offline exam HTML.');
    }
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const isMasterPaperOnly = newCreateKind === 'paper';
    const isLiveQuizCreate = newCreateKind === 'live_quiz';
    const resolvedSessionMode: SessionMode = isLiveQuizCreate ? 'live_quiz' : 'exam';
    const resolvedSlotName = isMasterPaperOnly
      ? undefined
      : isLiveQuizCreate
        ? newSlotName.trim() || 'Live Quiz'
        : newSlotName.trim() || 'Slot 1';

    if (!isMasterPaperOnly && newGeoLockEnabled) {
      const validLat =
        typeof newGeoLatitude === 'number' &&
        Number.isFinite(newGeoLatitude) &&
        newGeoLatitude >= -90 &&
        newGeoLatitude <= 90;
      const validLon =
        typeof newGeoLongitude === 'number' &&
        Number.isFinite(newGeoLongitude) &&
        newGeoLongitude >= -180 &&
        newGeoLongitude <= 180;
      if (!validLat || !validLon) {
        setError(
          'Location Lock is enabled. Please click "Detect Current Location" or enter valid Latitude and Longitude.'
        );
        return;
      }
    }
    if (!isMasterPaperOnly && newPasscodeLockEnabled && newExamPasscode.trim().length < 4) {
      setError(
        'Passcode Lock is enabled. Please enter or generate a faculty passcode of at least 4 characters.'
      );
      return;
    }
    setIsCreating(true);
    setError(null);
    setStatusMessage(null);
    try {
      saveDepartmentSheetConfig({
        department: departmentName,
        spreadsheetId: deptSpreadsheetId,
        deploymentId: deptDeploymentId,
        scriptUrl: deptScriptUrl,
      });

      const targetSubSheet = isMasterPaperOnly
        ? undefined
        : buildSubSheetName({
            examTitle: newTitle.trim(),
            slotName: resolvedSlotName,
            examDate: newExamDate,
            windowStart: newStartTime,
            windowEnd: newEndTime,
            facultyId: facultyIdValue,
          });

      const resolvedTestCode = newTestCode.trim() || generateTestCode(exams.length);
      const resolvedRandomLimit = newRandomLimitEnabled
        ? Math.max(1, Math.floor(Number(newRandomQuestionLimit) || 1))
        : undefined;
      const effectiveStudents = isMasterPaperOnly ? [] : newAllowedStudents;

      const { exam: createdExam } = await adminApi.createExam({
        testCode: resolvedTestCode,
        title: newTitle.trim(),
        subject: newSubject.trim() || 'General Assessment',
        durationMinutes: newDuration,
        passingPercentage: newPassingPct,
        distributionType: newDistributionType,
        sessionMode: resolvedSessionMode,
        paperRole: isMasterPaperOnly ? 'paper' : 'slot',
        slotName: resolvedSlotName,
        shuffleQuestions: resolvedRandomLimit ? true : newRandomizeQuestions,
        randomizeOptions: newRandomizeOptions,
        randomQuestionLimit: resolvedRandomLimit,
        questions: newImportedQuestions,
        examDate: newExamDate,
        windowStart: newStartTime,
        windowEnd: newEndTime,
        department: departmentName,
        facultyId: facultyIdValue,
        subSheetName: targetSubSheet,
        spreadsheetId: deptSpreadsheetId.trim(),
        scriptUrl: deptScriptUrl.trim(),
        deploymentId: deptDeploymentId.trim(),
        timeLockEnabled: isMasterPaperOnly ? true : newTimeLockEnabled,
        geoLockEnabled: isMasterPaperOnly ? false : newGeoLockEnabled,
        geoLatitude: isMasterPaperOnly ? undefined : newGeoLatitude,
        geoLongitude: isMasterPaperOnly ? undefined : newGeoLongitude,
        geoRadiusMeters: newGeoRadiusMeters,
        passcodeLockEnabled: isMasterPaperOnly ? false : newPasscodeLockEnabled,
        examPasscode:
          !isMasterPaperOnly && newPasscodeLockEnabled ? newExamPasscode.trim() : undefined,
        allowedStudents: effectiveStudents,
      });

      // Sync Exam_Logbook + MCQstore Drive Doc (+ Department sub-sheet & student roster for Sessions/Live Quizzes)
      const logbookSync = await syncExamToDriveAndLogbook(createdExam);
      let resolvedSubSheetName = logbookSync.tabName || targetSubSheet;
      let syncStatus: 'created' | 'pending' | 'error' = 'pending';
      let syncMsg = logbookSync.message;
      let syncSucceeded = logbookSync.ok;
      let rosterNote = '';

      if (isMasterPaperOnly) {
        resolvedSubSheetName = undefined;
        syncStatus = logbookSync.ok ? 'created' : 'error';
      } else if (logbookSync.ok) {
        syncStatus = 'created';
        if (logbookSync.subSheetSynced === undefined && effectiveStudents.length > 0) {
          const rosterRes = await syncRosterToGoogleSheet({
            ...createdExam,
            subSheetName: resolvedSubSheetName,
          });
          if (rosterRes.ok) {
            rosterNote = ` · Pre-populated ${effectiveStudents.length} student row(s) in "${resolvedSubSheetName}".`;
          } else {
            rosterNote = ` · Roster sync pending (${rosterRes.message}).`;
          }
        } else if (effectiveStudents.length > 0) {
          rosterNote = ` · Pre-populated ${effectiveStudents.length} student row(s) in "${resolvedSubSheetName}".`;
        }
      } else {
        const fallbackSubSheet = await ensureDepartmentSubSheet({
          department: departmentName,
          spreadsheetId: deptSpreadsheetId.trim(),
          scriptUrl: deptScriptUrl.trim(),
          examTitle: createdExam.title,
          slotName: resolvedSlotName,
          examDate: newExamDate,
          windowStart: newStartTime,
          windowEnd: newEndTime,
          facultyId: facultyIdValue,
          subSheetName: targetSubSheet || '',
        });
        resolvedSubSheetName = fallbackSubSheet.subSheetName;
        if (fallbackSubSheet.status === 'created') {
          syncStatus = 'created';
          syncSucceeded = true;
          if (effectiveStudents.length > 0) {
            const rosterRes = await syncRosterToGoogleSheet({
              ...createdExam,
              subSheetName: resolvedSubSheetName,
            });
            if (rosterRes.ok) {
              rosterNote = ` · Pre-populated ${effectiveStudents.length} student row(s).`;
            }
          }
          syncMsg = `${fallbackSubSheet.message}${rosterNote} (Exam_Logbook sync note: ${logbookSync.message})`;
        } else {
          syncStatus = 'error';
          syncSucceeded = false;
          syncMsg = `${fallbackSubSheet.message} (${logbookSync.message})`;
        }
      }

      const { exam: finalExam } = await adminApi.updateExam(createdExam.id, {
        subSheetName: resolvedSubSheetName,
        subSheetSyncStatus: syncStatus,
        subSheetSyncMessage: syncMsg,
        ...(logbookSync.ok
          ? {
              driveFolderId: logbookSync.driveFolderId,
              driveFolderUrl: logbookSync.driveFolderUrl,
              googleDocName: logbookSync.googleDocName,
              googleDocId: logbookSync.googleDocId,
              googleDocUrl: logbookSync.googleDocUrl,
              configFileId: logbookSync.configFileId,
              questionsSyncedAt: new Date().toISOString(),
              logbookSyncedAt: logbookSync.logbookSyncedAt,
            }
          : {}),
      });

      setShowCreateModal(false);
      setNewTitle('');
      setNewTestCode(generateTestCode(exams.length + 1));
      setNewSubject('');
      setNewDuration(30);
      setNewPassingPct(40);
      setNewDistributionType('html');
      setNewCreateKind('paper');
      setNewSessionMode('exam');
      setNewSlotName('Slot 1');
      setNewExamDate(new Date().toISOString().slice(0, 10));
      setNewStartTime('09:00');
      setNewEndTime('11:00');
      setNewRandomizeQuestions(true);
      setNewRandomizeOptions(true);
      setNewRandomLimitEnabled(false);
      setNewRandomQuestionLimit(25);
      setNewImportedQuestions([]);
      setNewAllowedStudents([]);
      setNewTimeLockEnabled(true);
      setNewGeoLockEnabled(false);
      setNewGeoLatitude(undefined);
      setNewGeoLongitude(undefined);
      setNewGeoRadiusMeters(200);
      setNewPasscodeLockEnabled(false);
      setNewExamPasscode('');
      setShowSheetSettings(false);
      await loadLocalState();
      syncRemoteDirectories(true);
      if (syncSucceeded) {
        setStatusMessage(
          isMasterPaperOnly
            ? `Master Paper "${finalExam.title}" saved & synced to Exam_Logbook + MCQstore Drive Doc${logbookSync.docError ? ` (${logbookSync.docError})` : ''}.`
            : `${resolvedSubSheetName ? `Session Sub-Sheet "${resolvedSubSheetName}" ready` : 'Session created'}${rosterNote} · ${logbookSync.ok ? logbookSync.message : syncMsg}`
        );
      } else {
        setError(
          `Saved "${finalExam.title}" locally, but Google Data Base sync failed: ${syncMsg}`
        );
      }
      setView({ type: 'editor', exam: finalExam });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create examination.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleOpenEditor = async (
    examId: string,
    openSlotCreator = false,
    openConvertQuiz = false
  ) => {
    try {
      const { exam } = await adminApi.getExam(examId);
      setView({ type: 'editor', exam, openSlotCreator, openConvertQuiz });

      // Refresh authoritative questions and [CORRECT] markers from Drive Doc/Config in background
      if (navigator.onLine && (exam.configFileId || exam.googleDocId || exam.testCode)) {
        try {
          const cfgRes = await fetchExamConfigFromDrive({
            scriptUrl: exam.scriptUrl || deptScriptUrl,
            configFileId: exam.configFileId,
            googleDocId: exam.googleDocId,
            testCode: exam.testCode,
          });
          if (cfgRes.ok && (cfgRes.config || cfgRes.googleDocText)) {
            const hasBrokenLocal = exam.questions.some(
              (q) =>
                (q.type === 'single_choice' ||
                  q.type === 'multiple_choice' ||
                  q.type === 'true_false') &&
                q.options.length > 0 &&
                (!Array.isArray(q.correctOptionIds) ||
                  q.correctOptionIds.length === 0 ||
                  !q.correctOptionIds.some((cid) => q.options.some((o) => o.id === cid)))
            );
            const hasUnsyncedLocalEdits =
              !hasBrokenLocal &&
              exam.questions.length > 0 &&
              (exam.subSheetSyncStatus === 'pending' ||
                !exam.logbookSyncedAt ||
                (Boolean(exam.logbookSyncedAt && exam.updatedAt) &&
                  new Date(exam.updatedAt).getTime() -
                    new Date(exam.logbookSyncedAt as string).getTime() >
                    5000));

            const logEntry = logbookEntries.find(
              (le) =>
                (exam.subSheetName &&
                  le.resultTabName.trim().toLowerCase() ===
                    exam.subSheetName.trim().toLowerCase()) ||
                (exam.testCode &&
                  le.testCode.trim().toLowerCase() === exam.testCode.trim().toLowerCase())
            ) || {
              testCode: exam.testCode || '',
              examName: exam.title,
              facultyId: exam.facultyId || facultyIdValue,
              facultyName: exam.createdByName || user.name,
              createdDate: (exam.createdAt || '').slice(0, 10),
              examDate: exam.examDate || '',
              scheduleWindow: `${exam.windowStart || '09:00'} - ${exam.windowEnd || '11:00'}`,
              totalMarks: getEffectiveExamTotalMarks(exam) || exam.totalMarks,
              eligibleStudents: exam.allowedStudents?.length || 0,
              attended: 0,
              notAppeared: 0,
              averageMark: 0,
              highestMark: 0,
              googleDocName: cfgRes.googleDocName || exam.googleDocName || '',
              googleDocId: cfgRes.googleDocId || exam.googleDocId || '',
              configFileId: cfgRes.configFileId || exam.configFileId || '',
              resultTabName: exam.subSheetName || '',
              distributionType: 'HTML',
              driveFolderId: exam.driveFolderId,
            };

            const hydrated = await adminApi.hydrateExamFromDriveConfig(
              logEntry,
              cfgRes.config,
              {
                googleDocText: cfgRes.googleDocText,
                forceRefreshQuestions: !hasUnsyncedLocalEdits,
              }
            );
            setView((cur) =>
              cur.type === 'editor' && cur.exam.id === examId
                ? {
                    type: 'editor',
                    exam: hydrated.exam,
                    openSlotCreator: cur.openSlotCreator,
                    openConvertQuiz: cur.openConvertQuiz,
                  }
                : cur
            );
          }
        } catch {
          // Non-fatal fallback; local exam stays open
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open examination.');
    }
  };

  useEffect(() => {
    if (!pendingUrlView || exams.length === 0) return;
    const matched = exams.find((ex) => ex.id === pendingUrlView.examId);
    if (!matched) {
      if (!isLoading) setPendingUrlView(null);
      return;
    }
    const target = pendingUrlView;
    setPendingUrlView(null);
    if (target.view === 'results') {
      setView({ type: 'results', examId: matched.id });
    } else {
      setView({ type: 'editor', exam: matched });
      void handleOpenEditor(matched.id);
    }
  }, [pendingUrlView, exams, isLoading]);

  useEffect(() => {
    if (typeof window === 'undefined' || pendingUrlView) return;
    const params = new URLSearchParams();
    params.set('section', activeSection);

    if (view.type === 'results') {
      params.set('view', 'results');
      params.set('examId', view.examId);
    } else if (view.type === 'editor') {
      params.set('view', 'editor');
      params.set('examId', view.exam.id);
    } else if (activeSection === 'dashboard') {
      if (analyticsUrlState) {
        params.set('level', analyticsUrlState.level);
        if (analyticsUrlState.deptFilter && analyticsUrlState.deptFilter !== 'all') {
          params.set('dept', analyticsUrlState.deptFilter);
        }
        if (analyticsUrlState.subjectFilter && analyticsUrlState.subjectFilter !== 'all') {
          params.set('subject', analyticsUrlState.subjectFilter);
        }
        if (analyticsUrlState.questionTypeFilter && analyticsUrlState.questionTypeFilter !== 'all') {
          params.set('qtype', analyticsUrlState.questionTypeFilter);
        }
        if (analyticsUrlState.sessionFilter && analyticsUrlState.sessionFilter !== 'all') {
          params.set('session', analyticsUrlState.sessionFilter);
        }
        if (analyticsUrlState.outcomeFilter && analyticsUrlState.outcomeFilter !== 'all') {
          params.set('outcome', analyticsUrlState.outcomeFilter);
        }
        if (analyticsUrlState.constellationTopic && analyticsUrlState.constellationTopic !== 'all') {
          params.set('topic', analyticsUrlState.constellationTopic);
        }
        if (analyticsUrlState.studentQuery && analyticsUrlState.studentQuery.trim()) {
          params.set('q', analyticsUrlState.studentQuery.trim());
        }
        if (analyticsUrlState.level === 'session' && analyticsUrlState.examId) {
          params.set('exam', analyticsUrlState.examId);
        } else if (analyticsUrlState.level === 'student' && analyticsUrlState.studentKey) {
          params.set('student', analyticsUrlState.studentKey);
          if (analyticsUrlState.registerNumber) params.set('reg', analyticsUrlState.registerNumber);
          if (analyticsUrlState.name) params.set('name', analyticsUrlState.name);
        }
      } else {
        const cur = new URLSearchParams(window.location.search);
        for (const key of ['level', 'exam', 'student', 'reg', 'name', 'dept', 'subject', 'qtype', 'session', 'outcome', 'topic', 'q']) {
          const val = cur.get(key);
          if (val) params.set(key, val);
        }
      }
    }

    const nextQs = params.toString();
    const nextUrl = `${window.location.pathname}${nextQs ? `?${nextQs}` : ''}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [activeSection, view, analyticsUrlState, pendingUrlView]);

  const handleToggleStatus = async (exam: AdminExamSummary) => {
    const nextStatus = exam.status === 'open' ? 'closed' : 'open';
    setError(null);
    try {
      const { exam: updated } = await adminApi.updateExamStatus(exam.id, nextStatus);
      setExams((prev) =>
        prev.map((item) => (item.id === exam.id ? { ...item, ...updated } : item))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const getChildSlotsForPaper = useCallback(
    (paper: Exam | AdminExamSummary): AdminExamSummary[] => {
      if (paper.paperRole === 'slot') return [];
      const paperCode = (paper.testCode || '').trim().toLowerCase();
      return exams.filter(
        (e) =>
          e.id !== paper.id &&
          e.paperRole === 'slot' &&
          (e.parentPaperId === paper.id ||
            (Boolean(paperCode) &&
              (e.parentPaperTestCode || '').trim().toLowerCase() === paperCode))
      );
    },
    [exams]
  );

  const openDeleteConfirmation = (exam: AdminExamSummary) => {
    setDeleteChildSlotsChecked(false);
    setExamPendingDelete(exam);
  };

  const handleConfirmDelete = async () => {
    if (!examPendingDelete) return;
    setIsDeleting(true);
    setError(null);
    setStatusMessage(null);
    try {
      const childSlots = getChildSlotsForPaper(examPendingDelete);
      const isLiveQuiz = examPendingDelete.sessionMode === 'live_quiz';
      const isSlot = examPendingDelete.paperRole === 'slot' || isLiveQuiz;
      const entityType: 'Slot' | 'Paper' | 'Session' | 'LiveQuiz' = isLiveQuiz
        ? 'LiveQuiz'
        : isSlot
          ? 'Slot'
          : 'Paper';
      const shouldCascade = !isSlot && deleteChildSlotsChecked && childSlots.length > 0;

      const deletedBy = {
        name: user.name,
        facultyId: user.facultyId,
        email: user.email,
        role: user.role,
      };

      if (shouldCascade) {
        await Promise.allSettled(
          childSlots.map((sl) =>
            deleteExamFromLogbookAndSheet(
              {
                testCode: sl.testCode,
                title: sl.title,
                examName: sl.title,
                subSheetName: sl.subSheetName,
                department: sl.department || departmentName,
                spreadsheetId: sl.spreadsheetId || deptSpreadsheetId,
                scriptUrl: sl.scriptUrl || deptScriptUrl,
                googleDocId: sl.googleDocId,
                configFileId: sl.configFileId,
                driveFolderId: sl.driveFolderId,
                paperRole: 'slot',
                slotName: sl.slotName,
                parentPaperTestCode: sl.parentPaperTestCode || examPendingDelete.testCode,
                eligibleStudents: sl.allowedStudents?.length || 0,
                attended: sl.submissionCount,
              },
              {
                entityType: sl.sessionMode === 'live_quiz' ? 'LiveQuiz' : 'Slot',
                deleteSubSheet: true,
                deletedBy,
                note: `Cascade-deleted with Master Paper ${examPendingDelete.testCode || examPendingDelete.title}`,
              }
            )
          )
        );
      }

      const remoteRes = await deleteExamFromLogbookAndSheet(
        {
          testCode: examPendingDelete.testCode,
          title: examPendingDelete.title,
          examName: examPendingDelete.title,
          subSheetName: examPendingDelete.subSheetName,
          department: examPendingDelete.department || departmentName,
          spreadsheetId: examPendingDelete.spreadsheetId || deptSpreadsheetId,
          scriptUrl: examPendingDelete.scriptUrl || deptScriptUrl,
          googleDocId: examPendingDelete.googleDocId,
          configFileId: examPendingDelete.configFileId,
          driveFolderId: examPendingDelete.driveFolderId,
          paperRole: examPendingDelete.paperRole || 'paper',
          slotName: examPendingDelete.slotName,
          parentPaperTestCode: examPendingDelete.parentPaperTestCode,
          eligibleStudents: examPendingDelete.allowedStudents?.length || 0,
          attended: examPendingDelete.submissionCount,
        },
        {
          entityType,
          deleteSubSheet: isSlot,
          deletedBy,
          note: shouldCascade
            ? `Deleted Master Paper and ${childSlots.length} linked session(s)`
            : !isSlot
              ? `Deleted Master Paper${childSlots.length > 0 ? `; kept ${childSlots.length} session(s) standalone` : '; kept conducted session sub-sheets intact'}`
              : `Deleted ${entityType} session & sub-sheet from Google Data Base`,
        }
      );

      const { detachedSlots } = await adminApi.deleteExam(examPendingDelete.id, {
        deleteChildSlots: shouldCascade,
      });

      const deletedTitle = examPendingDelete.title;
      setExamPendingDelete(null);
      await loadLocalState();
      syncRemoteDirectories(true);
      const summaryBase = `Deleted ${
        entityType === 'LiveQuiz' ? 'live quiz' : entityType === 'Slot' ? 'session' : 'paper'
      } "${deletedTitle}"${
        shouldCascade
          ? ` + ${childSlots.length} linked session(s)`
          : detachedSlots > 0
            ? ` (${detachedSlots} linked session(s) preserved as standalone)`
            : ''
      }`;
      if (remoteRes.ok) {
        setStatusMessage(
          `${summaryBase} — ${isSlot ? 'Sub-Sheet & Data Base updated' : 'Paper retired from usable pool'} and logged in Deletion_Log.`
        );
      } else {
        setError(
          `${summaryBase} locally, but Google Data Base deletion failed: ${remoteRes.error || 'Unable to reach Data Base script'}`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete examination.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmDeleteLogbookEntry = async () => {
    if (!logbookEntryPendingDelete) return;
    setIsDeletingLogbookEntry(true);
    setError(null);
    setStatusMessage(null);
    try {
      const row = logbookEntryPendingDelete;
      const isLogbookLiveQuiz = row.sessionMode === 'live_quiz';
      const isLogbookSlot = row.paperRole === 'slot' || isLogbookLiveQuiz;
      const entityType: 'Slot' | 'Paper' | 'Session' | 'LiveQuiz' = isLogbookLiveQuiz
        ? 'LiveQuiz'
        : isLogbookSlot
          ? 'Slot'
          : 'Paper';
      const matchedLocal = exams.find(
        (ex) =>
          (row.resultTabName &&
            (ex.subSheetName || '').trim().toLowerCase() ===
              row.resultTabName.trim().toLowerCase()) ||
          (row.testCode &&
            (ex.testCode || '').trim().toLowerCase() === row.testCode.trim().toLowerCase())
      );

      const remoteRes = await deleteExamFromLogbookAndSheet(
        {
          testCode: row.testCode,
          title: row.examName,
          examName: row.examName,
          subSheetName: row.resultTabName,
          resultTabName: row.resultTabName,
          department: matchedLocal?.department || departmentName,
          spreadsheetId: matchedLocal?.spreadsheetId || deptSpreadsheetId,
          scriptUrl: matchedLocal?.scriptUrl || deptScriptUrl,
          googleDocId: row.googleDocId,
          configFileId: row.configFileId,
          driveFolderId: row.driveFolderId || matchedLocal?.driveFolderId,
          paperRole: row.paperRole || 'paper',
          slotName: row.slotName,
          parentPaperTestCode: row.parentPaperTestCode,
          eligibleStudents: row.eligibleStudents,
          attended: row.attended,
        },
        {
          entityType,
          deleteSubSheet: isLogbookSlot,
          deletedBy: {
            name: user.name,
            facultyId: user.facultyId,
            email: user.email,
            role: user.role,
          },
          note: isLogbookSlot
            ? 'Deleted Session from Historical Papers / Exam_Logbook & removed sub-sheet'
            : 'Retired Paper from Historical Papers / Exam_Logbook (session sub-sheets preserved)',
        }
      );

      if (matchedLocal) {
        await adminApi.deleteExam(matchedLocal.id, { deleteChildSlots: false });
      }

      setLogbookEntryPendingDelete(null);
      await loadLocalState();
      syncRemoteDirectories(true);
      if (remoteRes.ok) {
        setStatusMessage(
          `Removed "${row.examName}" (${row.testCode || row.resultTabName}) from Exam_Logbook${
            isLogbookSlot ? ' & deleted its Data Base sub-sheet' : ''
          } and logged entry in Deletion_Log.`
        );
      } else {
        setError(
          `Removed local entry for "${row.examName}", but Data Base script returned an error: ${remoteRes.error || 'Unable to reach Data Base script'}`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete record from Exam_Logbook.'
      );
    } finally {
      setIsDeletingLogbookEntry(false);
    }
  };

  const handleLoadHistoricalExam = async (row: LogbookEntry) => {
    const actionKey = `load:${row.testCode || row.resultTabName}`;
    setIsLoadingHistoricalAction(actionKey);
    setError(null);
    setStatusMessage(null);
    try {
      const cfgRes = await fetchExamConfigFromDrive({
        scriptUrl: deptScriptUrl,
        configFileId: row.configFileId,
        googleDocId: row.googleDocId,
        testCode: row.testCode,
      });
      const hydrated = await adminApi.hydrateExamFromDriveConfig(
        row,
        cfgRes.ok ? cfgRes.config : null,
        {
          googleDocText: cfgRes.ok ? cfgRes.googleDocText : undefined,
          forceRefreshQuestions: true,
        }
      );
      if (navigator.onLine && (hydrated.exam.subSheetName || hydrated.exam.spreadsheetId)) {
        const res = await fetchSheetSubmissionsForExam(hydrated.exam);
        if (res.ok) {
          await adminApi.mergeSheetSubmissions(hydrated.exam.id, res.rows, res.found);
        }
      }
      await loadLocalState();
      setStatusMessage(
        hydrated.exam.questions.length > 0
          ? `Loaded "${hydrated.exam.title}" (${hydrated.exam.questions.length} question(s)) from Drive & DataBase.`
          : `Linked "${hydrated.exam.title}" from Exam_Logbook. Deploy updated Code.gs to load full Drive Config JSON.`
      );
      setView(
        hydrated.exam.questions.length > 0
          ? { type: 'editor', exam: hydrated.exam }
          : { type: 'results', examId: hydrated.exam.id }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load historical examination.');
    } finally {
      setIsLoadingHistoricalAction(null);
    }
  };

  const handlePreviewHistoricalDoc = async (row: LogbookEntry) => {
    const actionKey = `doc:${row.testCode || row.resultTabName}`;
    setIsLoadingHistoricalAction(actionKey);
    setError(null);
    try {
      const res = await fetchExamConfigFromDrive({
        scriptUrl: deptScriptUrl,
        spreadsheetId: deptSpreadsheetId,
        configFileId: row.configFileId,
        googleDocId: row.googleDocId,
        testCode: row.testCode,
        includeDocText: true,
      });
      if (res.ok && res.googleDocText) {
        setDocPreviewModal({
          title: res.googleDocName || row.googleDocName || `${row.testCode} — ${row.examName}`,
          docId: res.googleDocId || row.googleDocId,
          text: res.googleDocText,
          entry: row,
        });
      } else if (row.googleDocId) {
        setDocPreviewModal({
          title: row.googleDocName || `${row.testCode} — ${row.examName}`,
          docId: row.googleDocId,
          text:
            res.error ||
            'Direct text preview requires the updated Data Base script deployment (dynamic-16). Click "Open in Drive Docs" below to view the document directly.',
          entry: row,
        });
      } else {
        setError(res.error || 'Drive Doc ID not yet synced for this exam.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to preview Drive Doc.');
    } finally {
      setIsLoadingHistoricalAction(null);
    }
  };

  const examLookupForCounts = new Map(exams.map((ex) => [ex.id, ex]));
  const submittedList = allSubmissions.filter((s) =>
    isSubmissionCountedAsOfficial(s, examLookupForCounts.get(s.examId))
  );
  const localConfirmedCount = submittedList.filter(
    (s) => s.syncStatus === 'confirmed' || !s.syncStatus || s.syncStatus === 'local_only'
  ).length;
  const totalExamAttendanceCount = exams.reduce(
    (sum, ex) => sum + (Number(ex.submissionCount) || 0),
    0
  );
  const pendingSyncCount = submittedList.filter((s) => s.syncStatus === 'pending_sync').length;
  const confirmedSubmissionsCount = Math.max(
    localConfirmedCount,
    totalExamAttendanceCount - pendingSyncCount
  );
  const openExamCount = exams.filter((e) => e.status === 'open').length;

  const sectionTabs: Array<{ id: DashboardSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'papers', label: `Papers${masterPapersCount > 0 ? ` (${masterPapersCount})` : ''}`, icon: GitBranch },
    { id: 'examinations', label: 'Examinations', icon: Layers },
    { id: 'live_quiz', label: `Live Quiz${liveQuizCount > 0 ? ` (${liveQuizCount})` : ''}`, icon: Radio },
    { id: 'students', label: 'Students', icon: GraduationCap },
    { id: 'faculty', label: 'Faculty', icon: Users },
    { id: 'question_analytics', label: 'Questions', icon: BarChart3 },
    { id: 'attendance', label: 'Attendance', icon: UserCheck },
    { id: 'historical', label: 'Archives', icon: Archive },
  ];

  return (
    <div className="min-h-screen text-[#1D1D1F] flex flex-col">
      {/* Translucent Frosted Top Bar */}
      <header className="apple-glass sticky top-0 z-40 border-x-0 border-t-0">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-3.5">
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setView({ type: 'list' });
                setActiveSection('overview');
                loadLocalState();
              }}
              className="font-display text-lg font-bold tracking-tight text-[#1D1D1F] whitespace-nowrap shrink-0"
            >
              Talent-IQ
            </button>
            <PlaygroundSticker />
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[#6E6E73]">
            {onGoHome && (
              <button
                type="button"
                onClick={onGoHome}
                className="hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0"
              >
                Home
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setView({ type: 'list' });
                loadLocalState();
              }}
              className={`hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0 ${
                view.type === 'list' ? 'text-[#1D1D1F] font-semibold' : ''
              }`}
            >
              Faculty Console
            </button>
            <span className="text-[#86868B] truncate max-w-[240px]">
              {user.name} ({user.facultyId})
            </span>
            <button
              type="button"
              onClick={onSignOut}
              className="hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <HeaderSettingsControl />
            <button
              type="button"
              onClick={() => {
                setNewCreateKind('paper');
                setNewSessionMode('exam');
                setNewTestCode(generateTestCode(exams.length));
                setShowCreateModal(true);
              }}
              className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              New Exam
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {view.type === 'editor' ? (
          <ExamEditor
            exam={view.exam}
            initialShowSlotCreator={view.openSlotCreator}
            initialShowConvertQuiz={view.openConvertQuiz}
            onExamUpdated={(updated) => {
              setView({ type: 'editor', exam: updated });
              loadLocalState();
            }}
            onBack={() => {
              setView({ type: 'list' });
              loadLocalState();
            }}
            onDeleted={(_deletedExam, msg) => {
              setView({ type: 'list' });
              if (msg) setStatusMessage(msg);
              void loadLocalState();
              void syncRemoteDirectories(true);
            }}
            onOpenResults={(examId) => setView({ type: 'results', examId })}
            onOpenExamById={(targetId) => void handleOpenEditor(targetId)}
            onOpenDashboard={(examId) => {
              setDashboardJumpRequest({ examId, nonce: Date.now() });
              setActiveSection('dashboard');
              setView({ type: 'list' });
              loadLocalState();
            }}
            onOpenLiveQuizLeaderboard={(quizId) => {
              setSelectedLiveQuizId(quizId);
              setActiveSection('live_quiz');
              setView({ type: 'list' });
              void loadLocalState();
              void syncRemoteDirectories(true);
            }}
          />
        ) : view.type === 'results' ? (
          <ResultsDashboard
            examId={view.examId}
            onBack={() => {
              setView({ type: 'list' });
              loadLocalState();
            }}
            onEditExam={(exam) => setView({ type: 'editor', exam })}
            onOpenDashboard={(examId) => {
              setDashboardJumpRequest({ examId, nonce: Date.now() });
              setActiveSection('dashboard');
              setView({ type: 'list' });
              loadLocalState();
            }}
          />
        ) : (
          <div className="mx-auto max-w-7xl px-6 py-8 space-y-6">
            {/* Identity Header & Quick Workspace Links */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-bold tracking-[-0.025em] text-[#1D1D1F]">
                  {user.role === 'super_admin'
                    ? 'Talent-IQ Master Console'
                    : 'Faculty Examination Dashboard'}
                </h1>
                <p className="text-sm text-[#6E6E73] mt-1">
                  Playground Sandbox over read-only Google Sheets — edits, new tests, and simulated live student marks reset on page refresh.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="apple-card-static flex items-center gap-2.5 px-3.5 py-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#248A3D]" />
                  <span className="text-xs font-semibold text-[#1D1D1F]">
                    {user.name} · {user.facultyId} · {departmentName}
                  </span>
                </div>
              </div>
            </div>

            {/* Section Navigation Tabs + 15s Auto Refresh Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-black/[0.06] pb-3">
              <div className="flex flex-wrap items-center gap-1 min-w-0">
                {sectionTabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeSection === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveSection(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#1D1D1F] text-white shadow-sm'
                          : 'text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-white/80'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-xs shrink-0">
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-[11px] font-medium text-[#6E6E73] cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={autoRefreshEnabled}
                    onChange={(e) => setAutoRefreshEnabled(e.target.checked)}
                    className="h-3 w-3 rounded border-black/20 text-[#0071E3]"
                  />
                  Auto-refresh (15s)
                </label>
                <button
                  type="button"
                  onClick={() => syncRemoteDirectories(false)}
                  disabled={isRefreshingRemote}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.1] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${isRefreshingRemote ? 'animate-spin' : ''}`} />
                  {lastRefreshedAt ? `Synced ${lastRefreshedAt}` : 'Refresh'}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-2xl border border-[#D70015]/20 bg-[#FFECEE]/90 backdrop-blur-md px-4 py-3 text-sm text-[#D70015]"
              >
                {error}
              </div>
            )}

            {statusMessage && (
              <div
                role="status"
                className="rounded-2xl border border-[#248A3D]/20 bg-[#EBF9EE]/90 backdrop-blur-md px-4 py-3 text-sm text-[#1E6F31]"
              >
                {statusMessage}
              </div>
            )}

            {/* SECTION 1: OVERVIEW */}
            {activeSection === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="apple-card-static p-5">
                    <p className="text-xs font-medium text-[#86868B]">Total Students</p>
                    <p className="mt-1.5 font-display text-3xl font-bold text-[#1D1D1F] tabular-nums">
                      {studentProfiles.length}
                    </p>
                    <p className="mt-1 text-[11px] text-[#6E6E73]">
                      Unique candidates across rosters &amp; attempts
                    </p>
                  </div>
                  <div className="apple-card-static p-5">
                    <p className="text-xs font-medium text-[#86868B]">Papers &amp; Session Slots</p>
                    <p className="mt-1.5 font-display text-3xl font-bold text-[#1D1D1F] tabular-nums">
                      {masterPapersCount} <span className="text-base font-semibold text-[#6E6E73]">/ {slotSessionsCount} slots</span>
                    </p>
                    <p className="mt-1 text-[11px] text-[#248A3D] font-medium">
                      {openExamCount} open · {liveQuizCount} live quiz · {logbookEntries.length} in Exam_Logbook
                    </p>
                  </div>
                  <div className="apple-card-static p-5">
                    <p className="text-xs font-medium text-[#86868B]">Faculty</p>
                    <p className="mt-1.5 font-display text-3xl font-bold text-[#1D1D1F] tabular-nums">
                      {facultyRows.length}
                    </p>
                    <p className="mt-1 text-[11px] text-[#6E6E73]">
                      Synced from faculty directory
                    </p>
                  </div>
                  <div className="apple-card-static p-5">
                    <p className="text-xs font-medium text-[#86868B]">Completed Attempts</p>
                    <p className="mt-1.5 font-display text-3xl font-bold text-[#1D1D1F] tabular-nums">
                      {submittedList.length}
                    </p>
                    <p className="mt-1 text-[11px] text-[#6E6E73]">
                      <span className="text-[#248A3D] font-semibold">{confirmedSubmissionsCount} confirmed</span>
                      {pendingSyncCount > 0 && (
                        <span className="text-[#B25000] font-semibold"> · {pendingSyncCount} pending sync</span>
                      )}
                    </p>
                  </div>
                </div>

                {/* Examination Activity Chart + Recent Exams */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="apple-card-static lg:col-span-5 p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="font-display text-base font-bold text-[#1D1D1F]">
                          Examination Activity
                        </h2>
                        <p className="text-xs text-[#6E6E73]">Attended vs. Not Appeared per test</p>
                      </div>
                      <span className="text-[11px] text-[#86868B]">Latest tests</span>
                    </div>

                    {attendanceSummaries.length === 0 ? (
                      <p className="text-xs text-[#6E6E73] py-6">
                        Create an examination to visualize attendance activity.
                      </p>
                    ) : (
                      <div className="space-y-3.5">
                        {attendanceSummaries.slice(0, 5).map((row) => {
                          const totalBar = Math.max(1, row.eligible, row.attended + row.inProgress);
                          const attendedPct = Math.round((row.attended / totalBar) * 100);
                          const pendingPct = Math.round((row.notAppeared / totalBar) * 100);
                          return (
                            <div key={row.exam.id} className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-[#1D1D1F] truncate max-w-[200px]">
                                  {row.exam.testCode ? `${row.exam.testCode} · ` : ''}
                                  {row.exam.title}
                                </span>
                                <span className="font-mono text-[11px] text-[#6E6E73] tabular-nums">
                                  {row.attended} attended / {row.eligible || row.attended} eligible
                                </span>
                              </div>
                              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-black/[0.06]">
                                <div
                                  className="bg-[#248A3D] transition-all"
                                  style={{ width: `${attendedPct}%` }}
                                  title={`Attended: ${row.attended}`}
                                />
                                <div
                                  className="bg-[#D1D1D6] transition-all"
                                  style={{ width: `${pendingPct}%` }}
                                  title={`Not Appeared: ${row.notAppeared}`}
                                />
                              </div>
                            </div>
                          );
                        })}
                        <div className="flex items-center gap-4 pt-1 text-[11px] text-[#6E6E73]">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-full bg-[#248A3D]" />
                            Attended
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-full bg-[#D1D1D6]" />
                            Not Appeared
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="apple-card-static lg:col-span-7 p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-base font-bold text-[#1D1D1F]">
                          Recent Examinations &amp; Session Slots
                        </h2>
                        <p className="text-xs text-[#6E6E73]">
                          Individual slots, master papers, Data Base tabs, and quick actions
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center rounded-full border border-black/[0.08] bg-[#F5F5F7] p-0.5 text-[11px]">
                              {(
                              [
                                { id: 'all', label: `All (${exams.length})` },
                                { id: 'slot', label: `Slots (${slotSessionsCount})` },
                                { id: 'paper', label: `Papers (${masterPapersCount})` },
                                { id: 'live_quiz', label: `Live Quiz (${liveQuizCount})` },
                              ] as const
                            ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setRecentRoleFilter(opt.id)}
                              className={`rounded-full px-2.5 py-1 font-semibold transition-colors ${
                                recentRoleFilter === opt.id
                                  ? 'bg-white text-[#1D1D1F] shadow-sm'
                                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveSection('examinations')}
                          className="text-xs font-semibold text-[#0071E3] hover:underline"
                        >
                          View All ({exams.length})
                        </button>
                      </div>
                    </div>

                    {recentExaminations.length === 0 ? (
                      <p className="text-xs text-[#6E6E73] py-6">
                        {exams.length === 0
                          ? 'No examinations created yet.'
                          : 'No papers or slots match the selected filter.'}
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-black/[0.08] text-[#86868B]">
                              <th className="py-2 pr-3 font-medium">Test Code</th>
                              <th className="py-2 pr-3 font-medium">Exam / Slot</th>
                              <th className="py-2 pr-3 font-medium">Type</th>
                              <th className="py-2 pr-3 font-medium">Schedule &amp; Tab</th>
                              <th className="py-2 text-right font-medium">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-black/[0.06]">
                            {recentExaminations.slice(0, 10).map((ex) => {
                              const isSlot = ex.paperRole === 'slot';
                              const isLiveQuiz = ex.sessionMode === 'live_quiz';
                              const slotCnt = childSlotCountByPaper.get(ex.id) || 0;
                              return (
                                <tr key={ex.id}>
                                  <td className="py-2.5 pr-3 font-mono font-semibold text-[#0071E3] whitespace-nowrap">
                                    {ex.testCode || '—'}
                                  </td>
                                  <td className="py-2.5 pr-3">
                                    <p className="font-semibold text-[#1D1D1F] truncate max-w-[190px]">
                                      {ex.title}
                                    </p>
                                    <p className="text-[11px] text-[#86868B]">
                                      {ex.submissionCount} attended ·{' '}
                                      {ex.allowedStudents?.length || ex.logbookEligibleStudents || 0}{' '}
                                      eligible
                                    </p>
                                  </td>
                                  <td className="py-2.5 pr-3 whitespace-nowrap">
                                    {isLiveQuiz ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FFECEE] px-2 py-0.5 text-[10px] font-semibold text-[#D70015]">
                                        <Radio className="h-2.5 w-2.5" />
                                        Live Quiz
                                      </span>
                                    ) : isSlot ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[10px] font-semibold text-[#1967D2]">
                                        <GitBranch className="h-2.5 w-2.5" />
                                        Slot: {ex.slotName || 'Session'}
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-semibold text-[#1D1D1F]">
                                        Paper{slotCnt > 0 ? ` (${slotCnt} slot${slotCnt === 1 ? '' : 's'})` : ''}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 pr-3 text-[11px] text-[#6E6E73]">
                                    <p className="font-mono whitespace-nowrap">
                                      {ex.examDate || '—'}{' '}
                                      {ex.windowStart ? `(${ex.windowStart}–${ex.windowEnd || ''})` : ''}
                                    </p>
                                    {ex.subSheetName && (
                                      <p className="font-mono text-[10px] text-[#1E6F31] truncate max-w-[170px]">
                                        {ex.subSheetName}
                                      </p>
                                    )}
                                  </td>
                                  <td className="py-2.5 text-right whitespace-nowrap space-x-1.5">
                                    {isLiveQuiz && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedLiveQuizId(ex.id);
                                          setActiveSection('live_quiz');
                                        }}
                                        className="rounded-full border border-[#D70015]/25 bg-[#FFECEE] px-2.5 py-1 text-[11px] font-semibold text-[#D70015] hover:bg-[#FFD9DD]"
                                      >
                                        Leaderboard
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setShareModalExam(ex)}
                                      className="rounded-full border border-[#0071E3]/25 bg-[#0071E3]/[0.06] px-2.5 py-1 text-[11px] font-semibold text-[#0071E3] hover:bg-[#0071E3]/10"
                                    >
                                      Share
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditor(ex.id)}
                                      className="rounded-full border border-black/[0.1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setView({ type: 'results', examId: ex.id })}
                                      className="rounded-full bg-[#1D1D1F] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#3A3A3C]"
                                    >
                                      Results
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openDeleteConfirmation(ex)}
                                      className="inline-flex items-center justify-center rounded-full p-1.5 text-[#86868B] hover:bg-[#FFECEE] hover:text-[#D70015] transition-colors align-middle"
                                      title={
                                        isLiveQuiz
                                          ? 'Delete Live Quiz'
                                          : isSlot
                                            ? 'Delete Exam Session'
                                            : 'Delete Paper'
                                      }
                                      aria-label={`Delete ${ex.title}`}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 1B: 3-LEVEL VISUALIZATION DASHBOARD */}
            {activeSection === 'dashboard' && (
              <AnalyticsDashboardSection
                exams={exams}
                allSubmissions={allSubmissions}
                logbookEntries={logbookEntries}
                studentProfiles={studentProfiles}
                defaultDepartment={departmentName}
                onOpenResults={(examId) => setView({ type: 'results', examId })}
                initialLevel={initialUrlAnalyticsLevel}
                initialSessionExamId={dashboardJumpRequest?.examId}
                jumpNonce={dashboardJumpRequest?.nonce}
                initialStudentJump={studentJumpRequest}
                initialFilters={initialUrlFilters}
                isLoadingData={isLoading}
                onUrlStateChange={setAnalyticsUrlState}
              />
            )}

            {/* SECTION 1C: PAPER STORY — BRANCH & TIMELINE LINEAGE */}
            {activeSection === 'papers' && (
              <PaperStoryDashboardSection
                exams={exams}
                allSubmissions={allSubmissions}
                logbookEntries={logbookEntries}
                selectedPaperId={selectedPaperStoryId}
                onSelectPaper={setSelectedPaperStoryId}
                onOpenEditor={(examId, openSlot, openQuiz) =>
                  void handleOpenEditor(examId, openSlot, openQuiz)
                }
                onOpenResults={(examId) => setView({ type: 'results', examId })}
                onOpenAnalyticsDashboard={(examId) => {
                  setDashboardJumpRequest({ examId, nonce: Date.now() });
                  setActiveSection('dashboard');
                }}
                onOpenLiveQuizLeaderboard={(quizId) => {
                  setSelectedLiveQuizId(quizId);
                  setActiveSection('live_quiz');
                }}
                onDownloadOfflineHtml={(targetExam) => void handleDownloadOfflineHtml(targetExam)}
                onDeleteExam={(targetExam) => openDeleteConfirmation(targetExam)}
                onCreateNewPaper={() => {
                  setNewCreateKind('paper');
                  setNewSessionMode('exam');
                  setNewTestCode(generateTestCode(exams.length));
                  setShowCreateModal(true);
                }}
                onRefreshData={() => {
                  void loadLocalState();
                  void syncRemoteDirectories(true);
                }}
              />
            )}

            {/* SECTION 2: EXAMINATIONS */}
            {activeSection === 'examinations' && (
              <div className="space-y-5">
                {/* Filter, Status & Search Toolbar */}
                <div className="apple-card-static p-4 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="apple-segmented-container flex flex-wrap items-center gap-1 w-fit">
                      {(
                        [
                          { id: 'all', label: `All (${exams.length})` },
                          { id: 'paper', label: `Exam Papers (${masterPapersCount})` },
                          { id: 'slot', label: `Exam Sessions / Slots (${slotSessionsCount})` },
                          { id: 'live_quiz', label: `Live Quizzes (${liveQuizCount})` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setRoleFilter(tab.id)}
                          className={`rounded-full px-3.5 py-1.5 text-xs transition-all whitespace-nowrap shrink-0 ${
                            roleFilter === tab.id
                              ? 'apple-segmented-item-active'
                              : 'text-[#6E6E73] hover:text-[#1D1D1F] font-medium'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="apple-segmented-container flex items-center gap-1 w-fit">
                      {(['all', 'open', 'draft', 'closed'] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setStatusFilter(tab)}
                          className={`rounded-full px-3.5 py-1.5 text-xs capitalize transition-all whitespace-nowrap shrink-0 ${
                            statusFilter === tab
                              ? 'apple-segmented-item-active'
                              : 'text-[#6E6E73] hover:text-[#1D1D1F] font-medium'
                          }`}
                        >
                          {tab === 'all' ? 'All Status' : tab}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                    <div className="relative flex-1 sm:w-80">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter by title, slot, Data Base tab, or Test Code..."
                        className="w-full rounded-full border border-black/[0.1] bg-[#F5F5F7]/70 pl-10 pr-8 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label="Clear search"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[#86868B] hover:text-[#1D1D1F]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setNewCreateKind('paper');
                        setNewSessionMode('exam');
                        setNewTestCode(generateTestCode(exams.length));
                        setShowCreateModal(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-all whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      New Exam Paper
                    </button>
                  </div>
                </div>

                {/* Filtered Summary Strip */}
                {!isLoading && exams.length > 0 && (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="apple-card-static px-4 py-3">
                      <p className="text-[11px] font-medium text-[#86868B]">Showing Assessments</p>
                      <p className="mt-0.5 font-display text-xl font-bold text-[#1D1D1F] tabular-nums">
                        {filteredExams.length}{' '}
                        <span className="text-xs font-medium text-[#6E6E73]">
                          of {exams.length} total
                        </span>
                      </p>
                    </div>
                    <div className="apple-card-static px-4 py-3">
                      <p className="text-[11px] font-medium text-[#86868B]">Open for Candidates</p>
                      <p className="mt-0.5 font-display text-xl font-bold text-[#248A3D] tabular-nums">
                        {filteredExams.filter((e) => e.status === 'open').length}{' '}
                        <span className="text-xs font-medium text-[#6E6E73]">active</span>
                      </p>
                    </div>
                    <div className="apple-card-static px-4 py-3">
                      <p className="text-[11px] font-medium text-[#86868B]">Question Bank Items</p>
                      <p className="mt-0.5 font-display text-xl font-bold text-[#1D1D1F] tabular-nums">
                        {filteredExams.reduce((acc, e) => acc + e.questions.length, 0)}{' '}
                        <span className="text-xs font-medium text-[#6E6E73]">questions</span>
                      </p>
                    </div>
                    <div className="apple-card-static px-4 py-3">
                      <p className="text-[11px] font-medium text-[#86868B]">Recorded Submissions</p>
                      <p className="mt-0.5 font-display text-xl font-bold text-[#0071E3] tabular-nums">
                        {filteredExams.reduce((acc, e) => acc + (e.submissionCount || 0), 0)}{' '}
                        <span className="text-xs font-medium text-[#6E6E73]">attempts</span>
                      </p>
                    </div>
                  </div>
                )}

                {isLoading ? (
                  <div className="rounded-2xl border border-black/[0.06] bg-white py-16 flex items-center justify-center gap-3 text-sm text-[#6E6E73]">
                    <Loader2 className="h-5 w-5 animate-spin text-[#0071E3]" />
                    Loading examinations...
                  </div>
                ) : filteredExams.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-black/[0.15] bg-white px-6 py-16 text-center space-y-4">
                    <p className="font-display text-lg font-semibold text-[#1D1D1F]">
                      {exams.length === 0
                        ? 'Create your first examination paper'
                        : 'No papers or slots match your filter'}
                    </p>
                    <p className="text-sm text-[#6E6E73] max-w-md mx-auto">
                      {exams.length === 0
                        ? 'Create multi-format assessments with Test Codes, Question Types, MCQstore Drive Docs, session Slots, and encrypted offline HTML files.'
                        : 'Try adjusting your search term or switching the paper/slot filter.'}
                    </p>
                    {exams.length === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setNewTestCode(generateTestCode(0));
                          setShowCreateModal(true);
                        }}
                        className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0077ED] transition-all active:scale-[0.985]"
                      >
                        <Plus className="h-4 w-4" />
                        Create Exam Paper
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredExams.map((exam) => {
                      const isSlot = exam.paperRole === 'slot';
                      const isLiveQuiz = exam.sessionMode === 'live_quiz';
                      const slotCount = !isSlot ? childSlotCountByPaper.get(exam.id) || 0 : 0;
                      const masterForSlot = isSlot
                        ? exams.find(
                            (p) =>
                              (exam.parentPaperId && p.id === exam.parentPaperId) ||
                              (p.paperRole !== 'slot' &&
                                exam.parentPaperTestCode &&
                                (p.testCode || '').trim().toLowerCase() ===
                                  exam.parentPaperTestCode.trim().toLowerCase())
                          )
                        : undefined;
                      const masterHasDiff =
                        isSlot && masterForSlot
                          ? compareMasterAndSlotQuestions(masterForSlot.questions, exam.questions)
                              .hasChanges
                          : false;

                      const effectiveMarks = getEffectiveExamTotalMarks(exam);
                      const eligibleCount =
                        (exam.allowedStudents?.length || 0) > 0
                          ? exam.allowedStudents!.length
                          : exam.logbookEligibleStudents || 0;
                      const questionSummary =
                        typeof exam.randomQuestionLimit === 'number' &&
                        exam.randomQuestionLimit >= 1 &&
                        exam.randomQuestionLimit < exam.questions.length
                          ? `${Math.floor(exam.randomQuestionLimit)}/${exam.questions.length} random Qs`
                          : `${exam.questions.length} question${exam.questions.length === 1 ? '' : 's'}`;

                      return (
                        <article
                          key={exam.id}
                          className="apple-card p-5 sm:p-6 space-y-4"
                        >
                          {/* Row 1: Identity Kicker, Full Title & Primary Inspection Actions */}
                          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E73]">
                                {isLiveQuiz ? (
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#D70015] whitespace-nowrap shrink-0">
                                    <Radio className="h-3.5 w-3.5" />
                                    Live Quiz{exam.slotName ? ` · ${exam.slotName}` : ''}
                                  </span>
                                ) : isSlot ? (
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#1967D2] whitespace-nowrap shrink-0">
                                    <GitBranch className="h-3.5 w-3.5" />
                                    Exam Session · {exam.slotName || 'Slot'}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#1D1D1F] whitespace-nowrap shrink-0">
                                    <Layers className="h-3.5 w-3.5 text-[#0071E3]" />
                                    Exam Paper
                                    {slotCount > 0
                                      ? ` (${slotCount} slot${slotCount === 1 ? '' : 's'})`
                                      : ''}
                                  </span>
                                )}

                                {exam.testCode && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono font-semibold text-[#0071E3] whitespace-nowrap shrink-0">
                                      {exam.testCode}
                                    </span>
                                  </>
                                )}

                                <span aria-hidden="true">·</span>
                                <span
                                  className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0 ${
                                    exam.status === 'open'
                                      ? 'text-[#248A3D]'
                                      : exam.status === 'closed'
                                        ? 'text-[#6E6E73]'
                                        : 'text-[#B25000]'
                                  }`}
                                >
                                  {exam.status === 'open' ? (
                                    <>
                                      <Globe className="h-3.5 w-3.5" />
                                      Open
                                    </>
                                  ) : exam.status === 'closed' ? (
                                    <>
                                      <Lock className="h-3.5 w-3.5" />
                                      Closed
                                    </>
                                  ) : (
                                    'Draft'
                                  )}
                                </span>

                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-[#1D1D1F]">{exam.subject}</span>

                                {isSlot && (masterForSlot || exam.parentPaperTestCode) && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#6E6E73]">
                                      Master:{' '}
                                      <strong className="font-mono text-[#1D1D1F]">
                                        {masterForSlot?.testCode || exam.parentPaperTestCode}
                                      </strong>
                                    </span>
                                  </>
                                )}

                                {masterHasDiff && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-semibold text-[#B06000] whitespace-nowrap shrink-0">
                                      Master Updated
                                    </span>
                                  </>
                                )}
                              </div>

                              <h2 className="font-display text-lg font-bold text-[#1D1D1F] leading-snug break-words">
                                {exam.title}
                              </h2>
                            </div>

                            {/* Top-Right Primary Actions */}
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleOpenEditor(exam.id)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
                              >
                                <Edit3 className="h-3.5 w-3.5 text-[#6E6E73]" />
                                {isLiveQuiz ? 'Edit Quiz' : isSlot ? 'Edit Slot' : 'Edit Paper'}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setDashboardJumpRequest({ examId: exam.id, nonce: Date.now() });
                                  setActiveSection('dashboard');
                                }}
                                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
                              >
                                <LayoutDashboard className="h-3.5 w-3.5 text-[#0071E3]" />
                                Analytics
                              </button>

                              <button
                                type="button"
                                onClick={() => setView({ type: 'results', examId: exam.id })}
                                className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#3A3A3C] transition-colors whitespace-nowrap shrink-0"
                              >
                                <BarChart3 className="h-3.5 w-3.5" />
                                Results
                              </button>

                              <button
                                type="button"
                                onClick={() => openDeleteConfirmation(exam)}
                                className="inline-flex items-center justify-center rounded-full border border-black/[0.08] bg-white p-2 text-[#86868B] hover:border-[#D70015]/30 hover:bg-[#FFECEE] hover:text-[#D70015] transition-colors shrink-0"
                                title={
                                  isLiveQuiz
                                    ? 'Delete Live Quiz'
                                    : isSlot
                                      ? 'Delete Exam Session'
                                      : 'Delete Paper'
                                }
                                aria-label={`Delete ${exam.title}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          {/* Row 2: 4-Column Structured Telemetry Grid */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-black/[0.06] bg-[#F5F5F7]/70 p-3.5 text-xs">
                            <div className="space-y-0.5 min-w-0">
                              <p className="text-[11px] font-medium text-[#86868B]">
                                Assessment Structure
                              </p>
                              <p className="font-semibold text-[#1D1D1F] tabular-nums">
                                {questionSummary} · {effectiveMarks} marks · {exam.durationMinutes} min
                              </p>
                              <p className="text-[11px] text-[#6E6E73] tabular-nums">
                                Pass {exam.passingPercentage ?? 40}%
                                {exam.shuffleQuestions ? ' · Shuffled Qs' : ''}
                              </p>
                            </div>

                            <div className="space-y-0.5 min-w-0">
                              <p className="text-[11px] font-medium text-[#86868B]">
                                Attendance &amp; Roster
                              </p>
                              <p className="font-semibold text-[#1D1D1F] tabular-nums">
                                {exam.submissionCount} submission(s)
                                {eligibleCount > 0 ? ` / ${eligibleCount} registered` : ''}
                              </p>
                              <p className="text-[11px] text-[#6E6E73] tabular-nums">
                                {typeof exam.logbookAverageMark === 'number' &&
                                exam.logbookAverageMark > 0
                                  ? `Avg ${exam.logbookAverageMark} / ${effectiveMarks} · High ${exam.logbookHighestMark ?? exam.logbookAverageMark}`
                                  : eligibleCount > 0
                                    ? `${Math.max(0, eligibleCount - exam.submissionCount)} pending / not appeared`
                                    : 'Open candidate entry'}
                              </p>
                            </div>

                            <div className="space-y-0.5 min-w-0">
                              <p className="text-[11px] font-medium text-[#86868B]">
                                Schedule &amp; Security Locks
                              </p>
                              {exam.timeLockEnabled === false ? (
                                <p className="inline-flex items-center gap-1 font-semibold text-[#1E6F31]">
                                  <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                                  Open Anytime (Time Lock Off)
                                </p>
                              ) : (
                                <p className="inline-flex items-center gap-1 font-semibold text-[#1D1D1F] tabular-nums">
                                  <CalendarClock className="h-3.5 w-3.5 text-[#6E6E73] shrink-0" />
                                  {exam.examDate || 'Unscheduled'} ({exam.windowStart || '00:00'}–
                                  {exam.windowEnd || '23:59'})
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6E6E73]">
                                {exam.geoLockEnabled && (
                                  <span className="inline-flex items-center gap-1 font-medium text-[#0071E3] tabular-nums">
                                    <MapPin className="h-3 w-3 shrink-0" />
                                    Geo ({exam.geoRadiusMeters ?? 200}m)
                                  </span>
                                )}
                                {exam.passcodeLockEnabled && (
                                  <span className="inline-flex items-center gap-1 font-medium text-[#0071E3]">
                                    <KeyRound className="h-3 w-3 shrink-0" />
                                    Passcode Lock
                                  </span>
                                )}
                                {!exam.geoLockEnabled && !exam.passcodeLockEnabled && (
                                  <span>Standard schedule verification</span>
                                )}
                              </div>
                            </div>

                            <div className="space-y-0.5 min-w-0">
                              <p className="text-[11px] font-medium text-[#86868B]">
                                Google DataBase Sub-Sheet
                              </p>
                              {exam.subSheetName ? (
                                <p
                                  className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#1E6F31] max-w-full"
                                  title={exam.subSheetName}
                                >
                                  <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                                  <span className="truncate">{exam.subSheetName}</span>
                                </p>
                              ) : (
                                <p className="text-[11px] text-[#86868B]">No sub-sheet bound</p>
                              )}
                              <p className="text-[11px] text-[#6E6E73] truncate">
                                {exam.googleDocId
                                  ? `Drive Doc: ${exam.googleDocName || exam.testCode || 'Synced'}`
                                  : exam.department || departmentName}
                              </p>
                            </div>
                          </div>

                          {/* Row 3: Distribution, Export & Branching Footer Bar */}
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-t border-black/[0.06] pt-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setShareModalExam(exam)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/30 bg-[#0071E3]/[0.08] px-3.5 py-1.5 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/15 transition-colors whitespace-nowrap shrink-0"
                              >
                                <Send className="h-3.5 w-3.5" />
                                Share &amp; Email
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDownloadOfflineHtml(exam)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#248A3D]/30 bg-[#EBF9EE] px-3.5 py-1.5 text-xs font-semibold text-[#1E6F31] hover:bg-[#DCF4E1] transition-colors whitespace-nowrap shrink-0"
                              >
                                <FileCode2 className="h-3.5 w-3.5" />
                                Offline HTML
                              </button>

                              <button
                                type="button"
                                onClick={() => downloadExamJson(exam)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
                              >
                                <FileDown className="h-3.5 w-3.5 text-[#6E6E73]" />
                                JSON
                              </button>

                              <button
                                type="button"
                                onClick={() => handleToggleStatus(exam)}
                                className="rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
                              >
                                {exam.status === 'open' ? 'Close Exam' : 'Open Exam'}
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {isLiveQuiz ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedLiveQuizId(exam.id);
                                    setActiveSection('live_quiz');
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D70015]/25 bg-[#FFECEE] px-3.5 py-1.5 text-xs font-semibold text-[#D70015] hover:bg-[#FFD9DD] transition-colors whitespace-nowrap shrink-0"
                                >
                                  <Trophy className="h-3.5 w-3.5" />
                                  Live Leaderboard
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditor(exam.id, false, true)}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D70015]/25 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#D70015] hover:bg-[#FFECEE] transition-colors whitespace-nowrap shrink-0"
                                >
                                  <Radio className="h-3.5 w-3.5" />
                                  Convert to Live Quiz
                                </button>
                              )}

                              {!isSlot ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedPaperStoryId(exam.id);
                                      setActiveSection('papers');
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
                                  >
                                    <GitBranch className="h-3.5 w-3.5 text-[#0071E3]" />
                                    Paper Story
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditor(exam.id, true)}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/[0.08] transition-colors whitespace-nowrap shrink-0"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    Add Slot
                                  </button>
                                </>
                              ) : (
                                masterForSlot && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedPaperStoryId(masterForSlot.id);
                                      setActiveSection('papers');
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
                                  >
                                    <GitBranch className="h-3.5 w-3.5 text-[#0071E3]" />
                                    Master Paper Story
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* SECTION 2B: LIVE QUIZ DASHBOARD & CLAN LEADERBOARD */}
            {activeSection === 'live_quiz' && (
              <LiveQuizDashboardSection
                exams={exams}
                selectedQuizId={selectedLiveQuizId}
                onSelectQuiz={setSelectedLiveQuizId}
                onOpenEditor={(id) => void handleOpenEditor(id)}
                onOpenResults={(id) => setView({ type: 'results', examId: id })}
                onConvertExamClick={(srcId) => void handleOpenEditor(srcId, false, true)}
                onDownloadHtml={(targetExam) => {
                  const matched =
                    exams.find((item) => item.id === targetExam.id) || {
                      ...targetExam,
                      submissionCount: 0,
                      pendingManualCount: 0,
                    };
                  void handleDownloadOfflineHtml({
                    ...matched,
                    sessionMode: 'live_quiz',
                  });
                }}
                onDeleteQuiz={(targetQuiz) => openDeleteConfirmation(targetQuiz)}
                onRefreshParent={() => {
                  void loadLocalState();
                  void syncRemoteDirectories(true);
                }}
              />
            )}

            {/* SECTION 3: STUDENTS + STUDENT PROFILE */}
            {activeSection === 'students' && (
              <StudentProfileDirectorySection
                exams={exams}
                allSubmissions={allSubmissions}
                logbookEntries={logbookEntries}
                studentProfiles={studentProfiles}
                selectedStudentKey={selectedStudentKey}
                onSelectStudent={setSelectedStudentKey}
                onOpenResults={(examId) => setView({ type: 'results', examId })}
                onOpenDeepAnalytics={(stu) => {
                  setStudentJumpRequest({
                    studentKey: stu.key,
                    registerNumber: stu.registerNumber,
                    name: stu.name,
                    nonce: Date.now(),
                  });
                  setActiveSection('dashboard');
                }}
              />
            )}

            {/* SECTION 4: FACULTY ACTIVITY */}
            {activeSection === 'faculty' && (
              <div className="apple-card-static p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#1D1D1F]">
                      Faculty Directory &amp; Examination Activity
                    </h2>
                    <p className="text-xs text-[#6E6E73]">
                      Live directory combined with created assessments and completed submissions
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-black/[0.08] text-[#86868B]">
                        <th className="py-2.5 pr-4 font-medium">Faculty ID</th>
                        <th className="py-2.5 pr-4 font-medium">Name</th>
                        <th className="py-2.5 pr-4 font-medium">Department</th>
                        <th className="py-2.5 pr-4 font-medium">Email</th>
                        <th className="py-2.5 pr-4 font-medium">Tests Created</th>
                        <th className="py-2.5 pr-4 font-medium">Eligible Roster</th>
                        <th className="py-2.5 text-right font-medium">Completed Attempts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06]">
                      {facultyRows.map((fac) => (
                        <tr key={fac.facultyId}>
                          <td className="py-3 pr-4 font-mono font-semibold text-[#0071E3]">
                            {fac.facultyId}
                          </td>
                          <td className="py-3 pr-4 font-semibold text-[#1D1D1F]">{fac.facultyName}</td>
                          <td className="py-3 pr-4 text-[#6E6E73]">{fac.department}</td>
                          <td className="py-3 pr-4 text-[#6E6E73]">{fac.email || '—'}</td>
                          <td className="py-3 pr-4 font-mono tabular-nums font-semibold">
                            {fac.testsCreated}
                          </td>
                          <td className="py-3 pr-4 font-mono tabular-nums">{fac.eligibleStudents}</td>
                          <td className="py-3 text-right font-mono tabular-nums font-semibold text-[#248A3D]">
                            {fac.completedAttempts}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SECTION 5: QUESTION ANALYTICS */}
            {activeSection === 'question_analytics' && (
              <div className="apple-card-static p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#1D1D1F]">
                      Question Type Analytics (Across All Tests)
                    </h2>
                    <p className="text-xs text-[#6E6E73]">
                      Aggregated student accuracy, score rate, and time spent per Question Type
                    </p>
                  </div>
                </div>

                {topicAnalytics.length === 0 ? (
                  <p className="text-xs text-[#6E6E73] py-8 text-center">
                    Add tagged questions and collect submissions to view cross-test Question Type analytics.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-black/[0.08] text-[#86868B]">
                          <th className="py-2.5 pr-4 font-medium">Question Type / Topic</th>
                          <th className="py-2.5 pr-4 font-medium">Questions</th>
                          <th className="py-2.5 pr-4 font-medium">Attempts</th>
                          <th className="py-2.5 pr-4 font-medium">Accuracy</th>
                          <th className="py-2.5 pr-4 font-medium">Avg Score %</th>
                          <th className="py-2.5 text-right font-medium">Avg Time / Question</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.06]">
                        {topicAnalytics.map((row) => (
                          <tr key={row.topic}>
                            <td className="py-3 pr-4 font-semibold text-[#1D1D1F]">{row.topic}</td>
                            <td className="py-3 pr-4 font-mono tabular-nums">{row.questionCount}</td>
                            <td className="py-3 pr-4 font-mono tabular-nums">{row.attempts}</td>
                            <td className="py-3 pr-4 w-52">
                              <div className="flex items-center gap-2.5">
                                <div className="h-2 flex-1 rounded-full bg-black/[0.06] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[#248A3D]"
                                    style={{ width: `${row.accuracyPct}%` }}
                                  />
                                </div>
                                <span className="font-mono text-[11px] font-semibold tabular-nums w-9 text-right">
                                  {row.accuracyPct}%
                                </span>
                              </div>
                            </td>
                            <td className="py-3 pr-4 font-mono tabular-nums">{row.avgScorePct}%</td>
                            <td className="py-3 text-right font-mono tabular-nums text-[#6E6E73]">
                              {row.avgTimeSec}s
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* SECTION 6: ATTENDANCE */}
            {activeSection === 'attendance' && (
              <div className="apple-card-static p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#1D1D1F]">
                      Examination Attendance Tracking
                    </h2>
                    <p className="text-xs text-[#6E6E73]">
                      Confirmed vs. Pending Sync vs. Not Appeared candidates
                    </p>
                  </div>
                  <select
                    value={attendanceExamFilter}
                    onChange={(e) => setAttendanceExamFilter(e.target.value)}
                    className="rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  >
                    <option value="all">All Examinations ({exams.length})</option>
                    {exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.testCode ? `${ex.testCode} · ` : ''}
                        {ex.paperRole === 'slot'
                          ? `[Slot: ${ex.slotName || 'Session'}] ${ex.title}`
                          : ex.title}
                      </option>
                    ))}
                  </select>
                </div>

                {attendanceSummaries.length === 0 ? (
                  <p className="text-xs text-[#6E6E73] py-6">No examinations available.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-black/[0.08] text-[#86868B]">
                          <th className="py-2.5 pr-4 font-medium">Test Code</th>
                          <th className="py-2.5 pr-4 font-medium">Examination</th>
                          <th className="py-2.5 pr-4 font-medium">Eligible</th>
                          <th className="py-2.5 pr-4 font-medium text-[#248A3D]">Confirmed</th>
                          <th className="py-2.5 pr-4 font-medium text-[#B25000]">Pending Sync</th>
                          <th className="py-2.5 pr-4 font-medium">In Progress</th>
                          <th className="py-2.5 pr-4 font-medium">Not Appeared</th>
                          <th className="py-2.5 text-right font-medium">Avg Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.06]">
                        {attendanceSummaries.map((row) => (
                          <tr key={row.exam.id}>
                            <td className="py-3 pr-4 font-mono font-semibold text-[#0071E3]">
                              {row.exam.testCode || '—'}
                            </td>
                            <td className="py-3 pr-4 font-semibold text-[#1D1D1F]">
                              {row.exam.title}
                            </td>
                            <td className="py-3 pr-4 font-mono tabular-nums">{row.eligible}</td>
                            <td className="py-3 pr-4 font-mono tabular-nums font-semibold text-[#248A3D]">
                              {row.confirmed}
                            </td>
                            <td className="py-3 pr-4 font-mono tabular-nums font-semibold text-[#B25000]">
                              {row.pendingSync}
                            </td>
                            <td className="py-3 pr-4 font-mono tabular-nums">{row.inProgress}</td>
                            <td className="py-3 pr-4 font-mono tabular-nums text-[#6E6E73]">
                              {row.notAppeared}
                            </td>
                            <td className="py-3 text-right font-mono tabular-nums">
                              {row.avgMark} / {row.maxMarks}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* SECTION 7: HISTORICAL PAPERS (EXAM LOGBOOK + PERMANENT DOC IDS) */}
            {activeSection === 'historical' && (
              <div className="apple-card-static p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#1D1D1F] inline-flex items-center gap-2">
                      <BookOpenCheck className="h-4 w-4 text-[#0071E3]" />
                      Historical Papers &amp; Master Examination Logbook
                    </h2>
                    <p className="text-xs text-[#6E6E73] mt-0.5">
                      Permanent Drive Doc IDs, Config JSON File IDs, Result Tabs, and delivery metrics
                    </p>
                  </div>
                </div>

                {mergedHistoricalRows.length === 0 ? (
                  <p className="text-xs text-[#6E6E73] py-8 text-center">
                    No historical records found yet. Create and sync an exam to populate the Master Logbook.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-black/[0.08] text-[#86868B]">
                          <th className="py-2.5 pr-3 font-medium">Test Code</th>
                          <th className="py-2.5 pr-3 font-medium">Exam Name</th>
                          <th className="py-2.5 pr-3 font-medium">Faculty</th>
                          <th className="py-2.5 pr-3 font-medium">Schedule</th>
                          <th className="py-2.5 pr-3 font-medium">Attended / Eligible</th>
                          <th className="py-2.5 pr-3 font-medium">Avg / High</th>
                          <th className="py-2.5 pr-3 font-medium">Result Tab</th>
                          <th className="py-2.5 pr-3 font-medium">Drive Doc</th>
                          <th className="py-2.5 pr-3 font-medium">Delivery</th>
                          <th className="py-2.5 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.06]">
                        {mergedHistoricalRows.map((row, idx) => {
                          const loadKey = `load:${row.testCode || row.resultTabName}`;
                          const docKey = `doc:${row.testCode || row.resultTabName}`;
                          return (
                            <tr key={`${row.testCode}-${row.resultTabName}-${idx}`}>
                              <td className="py-3 pr-3 font-mono font-semibold text-[#0071E3] whitespace-nowrap">
                                {row.testCode}
                              </td>
                              <td className="py-3 pr-3 font-semibold text-[#1D1D1F]">
                                <p>{row.examName}</p>
                                {row.paperRole === 'slot' ? (
                                  <span className="inline-flex items-center gap-1 mt-0.5 rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[10px] font-semibold text-[#1967D2]">
                                    Slot: {row.slotName || 'Session'}
                                    {row.parentPaperTestCode ? ` · Master ${row.parentPaperTestCode}` : ''}
                                  </span>
                                ) : (
                                  <span className="inline-block mt-0.5 text-[10px] font-medium text-[#86868B]">
                                    Exam Paper
                                  </span>
                                )}
                              </td>
                              <td className="py-3 pr-3 text-[#6E6E73] whitespace-nowrap">
                                {row.facultyName} ({row.facultyId})
                              </td>
                              <td className="py-3 pr-3 font-mono text-[11px] text-[#6E6E73] whitespace-nowrap">
                                {row.examDate} · {row.scheduleWindow}
                              </td>
                              <td className="py-3 pr-3 font-mono tabular-nums">
                                {row.attended} / {row.eligibleStudents}
                              </td>
                              <td className="py-3 pr-3 font-mono tabular-nums">
                                {row.averageMark} / {row.highestMark}
                              </td>
                              <td className="py-3 pr-3 font-mono text-[11px] text-[#1E6F31]">
                                {row.resultTabName}
                              </td>
                              <td className="py-3 pr-3">
                                {row.googleDocId ? (
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handlePreviewHistoricalDoc(row)}
                                      disabled={isLoadingHistoricalAction === docKey}
                                      className="inline-flex items-center gap-1 font-mono text-[11px] text-[#0071E3] hover:underline disabled:opacity-60"
                                      title={row.googleDocName}
                                    >
                                      <FileText className="h-3 w-3" />
                                      {isLoadingHistoricalAction === docKey
                                        ? 'Loading…'
                                        : `${row.googleDocId.slice(0, 12)}…`}
                                    </button>
                                    <a
                                      href={`https://docs.google.com/document/d/${encodeURIComponent(row.googleDocId)}/edit`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label={`Open ${row.googleDocName || row.examName} in Drive Docs`}
                                      className="text-[#86868B] hover:text-[#0071E3]"
                                    >
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                  </div>
                                ) : (
                                  <span className="text-[11px] text-[#86868B]">Local Draft</span>
                                )}
                              </td>
                              <td className="py-3 pr-3 text-[11px] font-medium text-[#1D1D1F]">
                                {row.distributionType}
                              </td>
                              <td className="py-3 text-right whitespace-nowrap space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleLoadHistoricalExam(row)}
                                  disabled={isLoadingHistoricalAction === loadKey}
                                  className="inline-flex items-center gap-1 rounded-full border border-black/[0.1] bg-white px-3 py-1 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:opacity-60"
                                >
                                  {isLoadingHistoricalAction === loadKey ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <BookOpenCheck className="h-3 w-3 text-[#0071E3]" />
                                  )}
                                  Load Paper
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setLogbookEntryPendingDelete(row)}
                                  className="inline-flex items-center gap-1 rounded-full border border-[#D70015]/25 bg-[#FFECEE] px-2.5 py-1 text-[11px] font-semibold text-[#D70015] hover:bg-[#FFD9DD] transition-colors"
                                  aria-label={`Delete ${row.examName} from Data Base`}
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Delete
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Deletion Audit Trail (Deletion_Log) */}
                <div className="pt-4 border-t border-black/[0.08] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#1D1D1F] inline-flex items-center gap-2">
                        <Trash2 className="h-3.5 w-3.5 text-[#D70015]" />
                        Data Base Deletion Audit Log (`Deletion_Log`)
                      </h3>
                      <p className="text-[11px] text-[#6E6E73]">
                        Records every deleted Slot, Paper, and Session with the faculty identity, Data Base tab, Drive cleanup status, and timestamp.
                      </p>
                    </div>
                    <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E6E73] tabular-nums">
                      {deletionLogs.length} record{deletionLogs.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  {deletionLogs.length === 0 ? (
                    <p className="text-xs text-[#6E6E73] rounded-xl bg-[#F5F5F7]/70 px-4 py-5 text-center">
                      No deletions logged in `Deletion_Log` yet (or deploy Data Base script v15 to enable audit log reading).
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-black/[0.08] text-[#86868B]">
                            <th className="py-2 pr-3 font-medium">Deleted At</th>
                            <th className="py-2 pr-3 font-medium">Type</th>
                            <th className="py-2 pr-3 font-medium">Test Code</th>
                            <th className="py-2 pr-3 font-medium">Title / Slot</th>
                            <th className="py-2 pr-3 font-medium">Deleted By</th>
                            <th className="py-2 pr-3 font-medium">Data Base Tab</th>
                            <th className="py-2 pr-3 font-medium">Cleanup &amp; Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.06]">
                          {deletionLogs.slice(0, 50).map((entry, dlIdx) => (
                            <tr key={`${entry.deletedAt}-${entry.testCode}-${dlIdx}`}>
                              <td className="py-2.5 pr-3 font-mono text-[11px] text-[#6E6E73] whitespace-nowrap">
                                {entry.deletedAt
                                  ? entry.deletedAt.replace('T', ' ').slice(0, 19)
                                  : '—'}
                              </td>
                              <td className="py-2.5 pr-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    entry.entityType === 'Slot' || entry.entityType === 'Session'
                                      ? 'bg-[#E8F0FE] text-[#1967D2]'
                                      : entry.entityType === 'LiveQuiz' || entry.entityType === 'Paper'
                                        ? 'bg-[#FFECEE] text-[#D70015]'
                                        : 'bg-[#F5F5F7] text-[#1D1D1F]'
                                  }`}
                                >
                                  {entry.entityType === 'LiveQuiz'
                                    ? 'Live Quiz'
                                    : entry.entityType || 'Paper'}
                                </span>
                              </td>
                              <td className="py-2.5 pr-3 font-mono font-semibold text-[#0071E3] whitespace-nowrap">
                                {entry.testCode || '—'}
                              </td>
                              <td className="py-2.5 pr-3">
                                <p className="font-semibold text-[#1D1D1F]">
                                  {entry.examTitle || '—'}
                                </p>
                                {(entry.slotName || entry.parentTestCode) && (
                                  <p className="text-[11px] text-[#6E6E73]">
                                    {entry.slotName ? `Slot: ${entry.slotName}` : ''}
                                    {entry.parentTestCode ? ` · Master: ${entry.parentTestCode}` : ''}
                                  </p>
                                )}
                              </td>
                              <td className="py-2.5 pr-3 whitespace-nowrap">
                                <p className="font-semibold text-[#1D1D1F]">
                                  {entry.deletedByName || 'Unknown'}
                                  {entry.deletedById ? ` (${entry.deletedById})` : ''}
                                </p>
                                <p className="text-[11px] text-[#6E6E73]">
                                  {entry.deletedByEmail || entry.deletedByRole || ''}
                                </p>
                              </td>
                              <td className="py-2.5 pr-3 font-mono text-[11px] text-[#1E6F31]">
                                {entry.resultTabName || '—'}
                                <p className="text-[10px] text-[#86868B]">
                                  {entry.attended}/{entry.eligibleStudents} attended
                                </p>
                              </td>
                              <td className="py-2.5 pr-3 text-[11px] text-[#6E6E73]">
                                <p className="text-[#1D1D1F] font-medium">
                                  {entry.driveCleaned || '—'}
                                </p>
                                {entry.note && <p>{entry.note}</p>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Share & Email Modal */}
      {shareModalExam && (
        <ShareExamModal
          exam={shareModalExam}
          isOpen={Boolean(shareModalExam)}
          onClose={() => setShareModalExam(null)}
          onExamUpdated={(updated) => {
            setShareModalExam(updated);
            loadLocalState();
          }}
        />
      )}

      {/* Create Examination Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-exam-title"
        >
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl border border-black/[0.08] bg-white/95 backdrop-blur-2xl shadow-[0_24px_64px_rgba(0,0,0,0.18)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-black/[0.06] px-6 py-4 shrink-0">
              <h2 id="create-exam-title" className="font-display text-base font-semibold text-[#1D1D1F]">
                {newCreateKind === 'paper'
                  ? 'Create Master Question Paper'
                  : newCreateKind === 'live_quiz'
                    ? 'Create Live Quiz Session'
                    : 'Create Examination Session'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowCreateModal(false);
                  setNewCreateKind('paper');
                  setNewSessionMode('exam');
                  setNewSlotName('Slot 1');
                  setNewRandomizeQuestions(true);
                  setNewRandomizeOptions(true);
                  setNewRandomLimitEnabled(false);
                  setNewRandomQuestionLimit(25);
                  setNewImportedQuestions([]);
                  setNewAllowedStudents([]);
                  setNewTimeLockEnabled(true);
                  setNewGeoLockEnabled(false);
                  setNewGeoLatitude(undefined);
                  setNewGeoLongitude(undefined);
                  setNewGeoRadiusMeters(200);
                  setNewPasscodeLockEnabled(false);
                  setNewExamPasscode('');
                }}
                className="rounded-full p-1.5 text-[#86868B] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateExam} className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/75 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#1D1D1F]">Assessment Blueprint vs. Conducted Session</p>
                  <p className="text-[11px] text-[#6E6E73]">
                    {newCreateKind === 'paper'
                      ? 'Master Question Paper stores only questions, options & answers in MCQstore Drive Doc. Add schedule locks or students later to launch a Session.'
                      : newCreateKind === 'live_quiz'
                        ? 'Live Quiz Session creates a Google Sheet sub-sheet, pre-populates student/clan rows, and syncs live answers every 1s.'
                        : 'Examination Session creates a Google Sheet sub-sheet and pre-populates eligible student details so marks write directly under their row.'}
                  </p>
                </div>
                <div className="inline-flex rounded-full border border-black/[0.08] bg-white p-0.5 text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setNewCreateKind('paper');
                      setNewSessionMode('exam');
                    }}
                    className={`rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                      newCreateKind === 'paper'
                        ? 'bg-[#1D1D1F] text-white'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    Question Paper
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewCreateKind('session');
                      setNewSessionMode('exam');
                      if (!newSlotName.trim() || newSlotName === 'Live Quiz') setNewSlotName('Slot 1');
                    }}
                    className={`rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                      newCreateKind === 'session'
                        ? 'bg-[#0071E3] text-white'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    Exam Session
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewCreateKind('live_quiz');
                      setNewSessionMode('live_quiz');
                      if (!newSlotName.trim() || newSlotName === 'Slot 1') setNewSlotName('Live Quiz');
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold transition-colors ${
                      newCreateKind === 'live_quiz'
                        ? 'bg-[#D70015] text-white'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    <Radio className="h-3 w-3" />
                    Live Quiz
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className={newCreateKind === 'paper' ? 'md:col-span-4' : 'md:col-span-3'}>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    {newCreateKind === 'paper' ? 'Paper Title' : 'Session / Examination Title'}
                  </label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g., Operating Systems Mid-Term"
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                  />
                </div>

                {newCreateKind !== 'paper' && (
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                      Session / Slot Name
                    </label>
                    <input
                      type="text"
                      value={newSlotName}
                      onChange={(e) => setNewSlotName(e.target.value)}
                      placeholder={newCreateKind === 'live_quiz' ? 'Live Quiz' : 'Slot 1'}
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2.5 text-xs font-semibold text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                    />
                  </div>
                )}

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Test Code
                  </label>
                  <input
                    type="text"
                    required
                    value={newTestCode}
                    onChange={(e) => setNewTestCode(e.target.value)}
                    placeholder="TIQ-2026-001"
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2.5 font-mono text-xs text-[#0071E3] font-semibold focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                  />
                </div>

                <div className={newCreateKind === 'paper' ? 'md:col-span-2' : 'md:col-span-2'}>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Subject / Course
                  </label>
                  <input
                    type="text"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder="e.g., CS-301"
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                  />
                </div>

                <div className={newCreateKind === 'paper' ? 'md:col-span-2' : 'md:col-span-1'}>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Min
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={newDuration}
                    onChange={(e) => setNewDuration(Math.max(1, Number(e.target.value) || 30))}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2.5 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    {newCreateKind === 'paper' ? 'Pass (%)' : 'Delivery'}
                  </label>
                  {newCreateKind === 'paper' ? (
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={newPassingPct}
                      onChange={(e) =>
                        setNewPassingPct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                      }
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2.5 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  ) : (
                    <select
                      value="html"
                      onChange={() => setNewDistributionType('html')}
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-2.5 py-2.5 text-xs font-medium text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    >
                      <option value="html">HTML File</option>
                      <option value="both" disabled>Link &amp; HTML (Restricted)</option>
                      <option value="link" disabled>Exam Link (Restricted)</option>
                    </select>
                  )}
                </div>
              </div>

              {/* Paper Mode vs Session Mode Schedule & Department DataBase Binding */}
              <div className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/75 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-[#0071E3]" />
                    <h3 className="text-xs font-semibold text-[#1D1D1F]">
                      {newCreateKind === 'paper'
                        ? 'Paper Question Randomization & MCQstore Drive Doc Binding'
                        : 'Stage 1 · Schedule Window, MCQstore Drive Doc & Google Sheet Sub-Sheet Routing'}
                    </h3>
                  </div>
                  <div className="flex items-center gap-3">
                    {newCreateKind !== 'paper' && (
                      <label className="inline-flex items-center gap-2 rounded-full border border-black/[0.1] bg-white px-3 py-1 text-[11px] font-semibold text-[#1D1D1F] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newTimeLockEnabled}
                          onChange={(e) => setNewTimeLockEnabled(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-black/20 text-[#0071E3]"
                        />
                        Enable Stage 1 Time Lock
                      </label>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowSheetSettings((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3] hover:underline"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      {showSheetSettings ? 'Hide DataBase Settings' : 'Configure Department DataBase'}
                    </button>
                  </div>
                </div>

                {newCreateKind === 'paper' ? (
                  <p className="rounded-xl border border-[#0071E3]/20 bg-[#0071E3]/[0.06] px-3 py-2 text-[11px] text-[#1D1D1F]">
                    <strong>Questions, Options &amp; Answers Only:</strong> Creating a Master Question Paper will not create an empty student sub-sheet tab yet. Whenever you edit its schedule or add students later, Talent-IQ automatically launches a dedicated <strong>Examination Session</strong> with its own Google Sheet tab.
                  </p>
                ) : (
                  <>
                    {!newTimeLockEnabled && (
                      <p className="rounded-xl border border-[#248A3D]/25 bg-[#EBF9EE]/80 px-3 py-2 text-[11px] text-[#1E6F31]">
                        Stage 1 Time Lock is <strong>OFF</strong> — students can open the offline HTML anytime without date/time restriction. The date/time values below are still used to name the Sub-Sheet tab.
                      </p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                          Exam Date (c)
                        </label>
                        <input
                          type="date"
                          required={newTimeLockEnabled}
                          value={newExamDate}
                          onChange={(e) => setNewExamDate(e.target.value)}
                          className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                          Start Time (a)
                        </label>
                        <input
                          type="time"
                          required={newTimeLockEnabled}
                          value={newStartTime}
                          onChange={(e) => setNewStartTime(e.target.value)}
                          className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                          End Time (b)
                        </label>
                        <input
                          type="time"
                          required={newTimeLockEnabled}
                          value={newEndTime}
                          onChange={(e) => setNewEndTime(e.target.value)}
                          className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                          Pass (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={newPassingPct}
                          onChange={(e) =>
                            setNewPassingPct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                          }
                          className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-black/[0.08] bg-white px-3.5 py-2.5 space-y-0.5">
                    <span className="text-[11px] font-medium text-[#86868B]">
                      Department DataBase (d) · Faculty {facultyIdValue}
                    </span>
                    <p className="font-semibold text-[#1D1D1F] truncate">{departmentName}</p>
                    <p className="font-mono text-[11px] text-[#6E6E73] truncate">
                      ID: {deptSpreadsheetId}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#248A3D]/25 bg-[#EBF9EE]/70 px-3.5 py-2.5 space-y-0.5">
                    <span className="text-[11px] font-medium text-[#1E6F31]">
                      {newCreateKind === 'paper'
                        ? 'Google Sheet Sub-Sheet Policy'
                        : 'Sub-DataBase Tab Name (e) · Pre-populates Roster + Syncs Logbook'}
                    </span>
                    <p className="font-mono text-xs font-semibold text-[#1E6F31] break-all">
                      {newCreateKind === 'paper'
                        ? 'No empty sub-sheet created for Master Paper'
                        : previewSubSheetName}
                    </p>
                    <p className="text-[10px] text-[#6E6E73]">
                      {newCreateKind === 'paper'
                        ? 'Creates MCQstore QuestionPaper Drive Doc + ExamConfig JSON; conduct later via Sessions.'
                        : 'Eligible students added below are written immediately into this Google Sheet tab.'}
                    </p>
                  </div>
                </div>

                <div className="space-y-3 pt-0.5">
                  <div className="flex flex-wrap items-center gap-5">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1D1D1F] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newRandomLimitEnabled ? true : newRandomizeQuestions}
                        disabled={newRandomLimitEnabled}
                        onChange={(e) => setNewRandomizeQuestions(e.target.checked)}
                        className="h-4 w-4 rounded border-black/20 text-[#0071E3] disabled:opacity-60"
                      />
                      Randomize Question Order
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1D1D1F] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newRandomizeOptions}
                        onChange={(e) => setNewRandomizeOptions(e.target.checked)}
                        className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                      />
                      Randomize Option Order
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1D1D1F] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newRandomLimitEnabled}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setNewRandomLimitEnabled(checked);
                          if (checked) {
                            setNewRandomizeQuestions(true);
                          }
                        }}
                        className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                      />
                      Random Question Limit per Student
                    </label>
                  </div>

                  {newRandomLimitEnabled && (
                    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#0071E3]/25 bg-white px-3.5 py-2.5 text-xs">
                      <label className="font-semibold text-[#1D1D1F] shrink-0">
                        Questions Served per Student:
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={newRandomQuestionLimit}
                        onChange={(e) =>
                          setNewRandomQuestionLimit(Math.max(1, Math.floor(Number(e.target.value) || 1)))
                        }
                        className="w-24 rounded-lg border border-black/[0.15] bg-white px-2.5 py-1 text-xs font-semibold tabular-nums text-[#0071E3] focus:border-[#0071E3] focus:outline-none"
                      />
                      <span className="text-[11px] text-[#6E6E73]">
                        {newImportedQuestions.length > 0
                          ? newRandomQuestionLimit < newImportedQuestions.length
                            ? `Each student will receive ${newRandomQuestionLimit} random questions out of ${newImportedQuestions.length} uploaded.`
                            : `${newImportedQuestions.length} uploaded so far — all ${newImportedQuestions.length} will be served until bank exceeds ${newRandomQuestionLimit}.`
                          : `Example: create 50 questions in the paper and serve ${newRandomQuestionLimit} random questions to each student.`}
                      </span>
                    </div>
                  )}
                </div>

                {showSheetSettings && (
                  <div className="border-t border-black/[0.08] pt-3 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                          Department DataBase ID ({departmentName})
                        </label>
                        <input
                          type="text"
                          value={deptSpreadsheetId}
                          onChange={(e) => setDeptSpreadsheetId(e.target.value)}
                          className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                          Data Base Script Deployment ID
                        </label>
                        <input
                          type="text"
                          value={deptDeploymentId}
                          onChange={(e) => setDeptDeploymentId(e.target.value)}
                          className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                      <div className="flex-1">
                        <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                          Data Base Script Web App URL (`scriptUrl`)
                        </label>
                        <input
                          type="url"
                          value={deptScriptUrl}
                          onChange={(e) => setDeptScriptUrl(e.target.value)}
                          className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleSaveDepartmentConfig}
                        className="rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] shrink-0"
                      >
                        Save Dept DataBase
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <ExamDocumentImportPanel
                mode="create"
                stagedQuestions={newImportedQuestions}
                onStagedQuestionsChange={(qs) => setNewImportedQuestions(qs)}
              />

              {newCreateKind !== 'paper' && (
                <>
                  <GeoSecurityCard
                    enabled={newGeoLockEnabled}
                    latitude={newGeoLatitude}
                    longitude={newGeoLongitude}
                    radiusMeters={newGeoRadiusMeters}
                    onChange={(geo) => {
                      setNewGeoLockEnabled(geo.geoLockEnabled);
                      setNewGeoLatitude(geo.geoLatitude);
                      setNewGeoLongitude(geo.geoLongitude);
                      setNewGeoRadiusMeters(geo.geoRadiusMeters);
                    }}
                  />

                  <PasscodeSecurityCard
                    enabled={newPasscodeLockEnabled}
                    passcode={newExamPasscode}
                    onChange={(nextPass) => {
                      setNewPasscodeLockEnabled(nextPass.passcodeLockEnabled);
                      setNewExamPasscode(nextPass.examPasscode ?? '');
                    }}
                  />

                  <div className="border-t border-black/[0.08] pt-5">
                    <StudentRosterManager
                      students={newAllowedStudents}
                      onChange={setNewAllowedStudents}
                      compact
                      isLiveQuiz={newCreateKind === 'live_quiz'}
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-between gap-3 border-t border-black/[0.06] pt-4">
                <span className="text-xs text-[#6E6E73]">
                  {newImportedQuestions.length > 0 && (
                    <strong className="text-[#1D1D1F]">
                      {newImportedQuestions.length} document question(s) ready ·{' '}
                    </strong>
                  )}
                  {newCreateKind === 'paper'
                    ? 'Master Paper stores questions, options & answers cleanly. Schedule & students can be added anytime inside the studio to create an Exam Session.'
                    : newAllowedStudents.length > 0
                      ? `${newAllowedStudents.length} eligible student(s) will be pre-populated in Google Sheet "${previewSubSheetName}".`
                      : newCreateKind === 'live_quiz'
                        ? 'Roster optional for Live Quiz — participants can enter with their Student ID, Mail, Name, Phone & Clan Name.'
                        : 'Add eligible students above or inside the Session editor so their rows are pre-populated in Google Sheets.'}
                </span>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateModal(false);
                      setNewCreateKind('paper');
                      setNewSessionMode('exam');
                      setNewSlotName('Slot 1');
                      setNewRandomizeQuestions(true);
                      setNewRandomizeOptions(true);
                      setNewRandomLimitEnabled(false);
                      setNewRandomQuestionLimit(25);
                      setNewImportedQuestions([]);
                      setNewAllowedStudents([]);
                      setNewTimeLockEnabled(true);
                      setNewGeoLockEnabled(false);
                      setNewGeoLatitude(undefined);
                      setNewGeoLongitude(undefined);
                      setNewGeoRadiusMeters(200);
                      setNewPasscodeLockEnabled(false);
                      setNewExamPasscode('');
                    }}
                    className="rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isCreating}
                    className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-all active:scale-[0.985] disabled:opacity-60"
                  >
                    {isCreating && <Loader2 className="h-4 w-4 animate-spin" />}
                    {newCreateKind === 'paper'
                      ? 'Create Question Paper'
                      : newCreateKind === 'live_quiz'
                        ? 'Create Live Quiz Session'
                        : 'Create Examination Session'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Drive Doc Question Paper Preview Modal */}
      {docPreviewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="doc-preview-title"
        >
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-2xl border border-black/[0.08] bg-white/95 backdrop-blur-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-black/[0.06] px-6 py-4">
              <div>
                <h2 id="doc-preview-title" className="font-display text-base font-semibold text-[#1D1D1F]">
                  {docPreviewModal.title}
                </h2>
                {docPreviewModal.docId && (
                  <p className="font-mono text-[11px] text-[#6E6E73]">
                    Drive Doc ID: {docPreviewModal.docId}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDocPreviewModal(null)}
                className="rounded-full p-1.5 text-[#86868B] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                aria-label="Close document preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#1D1D1F] rounded-xl border border-black/[0.08] bg-[#F5F5F7] p-4">
                {docPreviewModal.text}
              </pre>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] bg-[#FBFBFD] px-6 py-3.5">
              {docPreviewModal.docId ? (
                <a
                  href={`https://docs.google.com/document/d/${encodeURIComponent(docPreviewModal.docId)}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0071E3] hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open in Drive Docs
                </a>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDocPreviewModal(null)}
                  className="rounded-full border border-black/[0.12] bg-white px-4 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const entry = docPreviewModal.entry;
                    setDocPreviewModal(null);
                    handleLoadHistoricalExam(entry);
                  }}
                  className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs"
                >
                  <BookOpenCheck className="h-3.5 w-3.5" />
                  Load Paper into Studio
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Examination / Slot / Paper / Live Quiz Confirmation Modal */}
      {examPendingDelete &&
        (() => {
          const pendingChildSlots = getChildSlotsForPaper(examPendingDelete);
          const pendingIsLiveQuiz = examPendingDelete.sessionMode === 'live_quiz';
          const pendingIsSlot = examPendingDelete.paperRole === 'slot' || pendingIsLiveQuiz;
          const pendingEntityLabel = pendingIsLiveQuiz
            ? 'Live Quiz'
            : pendingIsSlot
              ? 'Exam Session'
              : 'Exam Paper';
          const guidedConfirmText =
            (pendingIsSlot && examPendingDelete.slotName
              ? examPendingDelete.slotName
              : examPendingDelete.title) ||
            examPendingDelete.testCode ||
            'DELETE';
          return (
            <ConfirmModal
              isOpen={Boolean(examPendingDelete)}
              title={`Delete ${pendingEntityLabel} "${
                pendingIsSlot && examPendingDelete.slotName
                  ? `${examPendingDelete.slotName} (${examPendingDelete.title})`
                  : examPendingDelete.title
              }"?`}
              description={
                pendingIsSlot
                  ? `This permanently deletes this ${pendingEntityLabel.toLowerCase()} from the database — removing its Google Sheet sub-sheet tab, student rows/submissions, Exam_Logbook row, and Drive session artifacts while keeping the Master Question Paper intact and usable.`
                  : `This permanently retires and removes the Master Question Paper from the usable paper pool (questions, options, answers, Exam_Logbook row, and Drive QuestionPaper artifacts). Conducted Session sub-sheets remain intact unless explicitly checked below.`
              }
              details={[
                ...(pendingIsSlot
                  ? [
                      `${examPendingDelete.submissionCount} student submission(s) in this session will be deleted`,
                      ...(examPendingDelete.subSheetName
                        ? [`Google Sheet Sub-Sheet to Delete: ${examPendingDelete.subSheetName}`]
                        : []),
                    ]
                  : [
                      'Master Question Paper will be removed from usable papers',
                      ...(examPendingDelete.subSheetName
                        ? [`Existing Sub-Sheet Preserved: ${examPendingDelete.subSheetName}`]
                        : []),
                    ]),
                ...(examPendingDelete.testCode
                  ? [`Test Code: ${examPendingDelete.testCode}`]
                  : []),
                ...(!pendingIsSlot && pendingChildSlots.length > 0
                  ? [
                      `${pendingChildSlots.length} conducted Session(s) linked to this paper will stay usable unless cascade-deleted`,
                    ]
                  : []),
              ]}
              checkbox={
                !pendingIsSlot && pendingChildSlots.length > 0
                  ? {
                      label: `Also delete all ${pendingChildSlots.length} linked Exam Session(s) & their Google Sheet sub-sheets`,
                      helperText:
                        'Leave unchecked to keep conducted Session sub-sheets & results in Google Sheets while deleting only the Master Paper.',
                      checked: deleteChildSlotsChecked,
                      onChange: setDeleteChildSlotsChecked,
                    }
                  : undefined
              }
              typedConfirmation={{
                expectedValue: guidedConfirmText,
                label: `Step 1 (Guidance): Write the exact ${pendingEntityLabel.toLowerCase()} name shown below to confirm deletion:`,
              }}
              acceptConfirmationLabel={`I consciously accept to permanently delete this ${pendingEntityLabel} ("${guidedConfirmText}")${pendingIsSlot ? ' and its Google Sheet sub-sheet' : ''}.`}
              confirmLabel={`Delete ${pendingEntityLabel}`}
              variant="danger"
              isLoading={isDeleting}
              onConfirm={handleConfirmDelete}
              onCancel={() => setExamPendingDelete(null)}
            />
          );
        })()}

      {/* Delete Historical Logbook Entry Confirmation Modal */}
      {logbookEntryPendingDelete &&
        (() => {
          const isLogbookLiveQuiz = logbookEntryPendingDelete.sessionMode === 'live_quiz';
          const isLogbookSlot =
            logbookEntryPendingDelete.paperRole === 'slot' || isLogbookLiveQuiz;
          const logbookEntityLabel = isLogbookLiveQuiz
            ? 'Live Quiz'
            : isLogbookSlot
              ? 'Exam Session'
              : 'Exam Paper';
          const logbookGuidedText =
            (isLogbookSlot && logbookEntryPendingDelete.slotName
              ? logbookEntryPendingDelete.slotName
              : logbookEntryPendingDelete.examName) ||
            logbookEntryPendingDelete.testCode ||
            'DELETE';
          return (
            <ConfirmModal
              isOpen={Boolean(logbookEntryPendingDelete)}
              title={`Delete ${logbookEntityLabel} "${logbookEntryPendingDelete.examName}" from Data Base?`}
              description={
                isLogbookSlot
                  ? 'This permanently deletes this session row from Exam_Logbook, removes its Department Google Sheet sub-sheet tab and session Drive artifacts, cleans any matching local record, and logs the deletion in Deletion_Log.'
                  : 'This permanently retires this Master Paper from Exam_Logbook and Drive QuestionPaper artifacts while keeping conducted Session sub-sheets intact, and logs the deletion in Deletion_Log.'
              }
              details={[
                `Type: ${
                  isLogbookLiveQuiz
                    ? `Live Quiz (${logbookEntryPendingDelete.slotName || 'Quiz'})`
                    : isLogbookSlot
                      ? `Exam Session (${logbookEntryPendingDelete.slotName || 'Slot'})`
                      : 'Master Question Paper'
                }`,
                `Test Code: ${logbookEntryPendingDelete.testCode || '—'}`,
                `${isLogbookSlot ? 'Sub-Sheet Tab to Delete' : 'Sub-Sheet Tab (Preserved)'}: ${
                  logbookEntryPendingDelete.resultTabName || '—'
                }`,
                `Submissions recorded: ${logbookEntryPendingDelete.attended} / ${logbookEntryPendingDelete.eligibleStudents}`,
              ]}
              typedConfirmation={{
                expectedValue: logbookGuidedText,
                label: `Step 1 (Guidance): Write the exact ${logbookEntityLabel.toLowerCase()} name shown below to confirm deletion from Data Base:`,
              }}
              acceptConfirmationLabel={`I consciously accept to permanently delete "${logbookGuidedText}" from Exam_Logbook${
                isLogbookSlot ? ' and delete its Department Data Base sub-sheet' : ''
              }.`}
              confirmLabel={
                isLogbookLiveQuiz
                  ? 'Delete Live Quiz from Data Base'
                  : isLogbookSlot
                    ? 'Delete Session from Data Base'
                    : 'Delete Paper from Data Base'
              }
              variant="danger"
              isLoading={isDeletingLogbookEntry}
              onConfirm={handleConfirmDeleteLogbookEntry}
              onCancel={() => setLogbookEntryPendingDelete(null)}
            />
          );
        })()}
    </div>
  );
};
