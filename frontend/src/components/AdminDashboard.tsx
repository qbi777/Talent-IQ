import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  Globe,
  GraduationCap,
  Layers,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { adminApi, publicApi, type AdminExamSummary } from '../services/api';
import type { AdminUser } from '../services/authSession';
import { downloadExamJson } from '../services/exportBundle';
import {
  buildSubSheetName,
  deleteExamFromLogbookAndSheet,
  ensureDepartmentSubSheet,
  fetchExamConfigFromDrive,
  fetchExamLogbookState,
  fetchFacultyDirectoryState,
  fetchSheetSubmissionsForExam,
  generateTestCode,
  getDepartmentSheetConfig,
  saveDepartmentSheetConfig,
  syncExamToDriveAndLogbook,
  type FacultyDirectoryEntry,
} from '../services/googleSheetsService';
import { downloadEncryptedOfflineExamHtml } from '../services/offlineExamBuilder';
import type {
  AllowedStudent,
  DistributionType,
  Exam,
  LogbookEntry,
  Submission,
} from '../types';
import { ConfirmModal } from './ConfirmModal';
import { ExamEditor } from './ExamEditor';
import { ResultsDashboard } from './ResultsDashboard';
import { ShareExamModal } from './ShareExamModal';
import { StudentRosterManager } from './StudentRosterManager';

interface AdminDashboardProps {
  user: AdminUser;
  onSignOut: () => void;
  onGoHome?: () => void;
}

type AdminView =
  | { type: 'list' }
  | { type: 'editor'; exam: Exam }
  | { type: 'results'; examId: string };

type DashboardSection =
  | 'overview'
  | 'examinations'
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

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  onSignOut,
  onGoHome,
}) => {
  const [view, setView] = useState<AdminView>({ type: 'list' });
  const [activeSection, setActiveSection] = useState<DashboardSection>('overview');

  const [exams, setExams] = useState<AdminExamSummary[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<Submission[]>([]);
  const [logbookEntries, setLogbookEntries] = useState<LogbookEntry[]>([]);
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
  const [shareModalExam, setShareModalExam] = useState<Exam | null>(null);

  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentKey, setSelectedStudentKey] = useState<string | null>(null);
  const [attendanceExamFilter, setAttendanceExamFilter] = useState<string>('all');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTestCode, setNewTestCode] = useState(() => generateTestCode(0));
  const [newSubject, setNewSubject] = useState('');
  const [newDuration, setNewDuration] = useState(30);
  const [newPassingPct, setNewPassingPct] = useState(40);
  const [newDistributionType, setNewDistributionType] = useState<DistributionType>('html');
  const [newExamDate, setNewExamDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newStartTime, setNewStartTime] = useState('09:00');
  const [newEndTime, setNewEndTime] = useState('11:00');
  const [newRandomizeQuestions, setNewRandomizeQuestions] = useState(true);
  const [newRandomizeOptions, setNewRandomizeOptions] = useState(true);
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
  const [isCreating, setIsCreating] = useState(false);

  const [examPendingDelete, setExamPendingDelete] = useState<AdminExamSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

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

  const syncRemoteDirectories = useCallback(
    async (silent = false) => {
      if (!silent) setIsRefreshingRemote(true);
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

          const initialExamsRes = await adminApi.listExams();
          const existingExams = initialExamsRes.exams;

          for (const entry of logbookRes.entries) {
            const targetTab = (entry.resultTabName || '').trim().toLowerCase();
            const targetCode = (entry.testCode || '').trim().toLowerCase();
            const existingMatch = existingExams.find(
              (ex) =>
                (targetTab && (ex.subSheetName || '').trim().toLowerCase() === targetTab) ||
                (targetCode && (ex.testCode || '').trim().toLowerCase() === targetCode)
            );

            if (!existingMatch || (existingMatch.questions.length === 0 && entry.configFileId)) {
              if (entry.configFileId || entry.testCode) {
                const cfgRes = await fetchExamConfigFromDrive({
                  scriptUrl: deptScriptUrl,
                  configFileId: entry.configFileId,
                  googleDocId: entry.googleDocId,
                  testCode: entry.testCode,
                });
                if (cfgRes.ok && cfgRes.config) {
                  await adminApi.hydrateExamFromDriveConfig(entry, cfgRes.config);
                } else {
                  await adminApi.hydrateExamFromDriveConfig(entry, null);
                }
              } else {
                await adminApi.hydrateExamFromDriveConfig(entry, null);
              }
            } else if (
              (!existingMatch.googleDocId && entry.googleDocId) ||
              (!existingMatch.configFileId && entry.configFileId) ||
              (!existingMatch.driveFolderId && entry.driveFolderId) ||
              (entry.examName && existingMatch.title !== entry.examName)
            ) {
              await adminApi.hydrateExamFromDriveConfig(entry, null);
            }
          }
        }

        const afterHydrationRes = await adminApi.listExams();
        const sheetTargets = afterHydrationRes.exams.filter((ex) =>
          Boolean(ex.subSheetName || ex.spreadsheetId)
        );

        if (navigator.onLine && sheetTargets.length > 0) {
          await Promise.allSettled(
            sheetTargets.map(async (ex) => {
              const res = await fetchSheetSubmissionsForExam(ex);
              if (res.ok) {
                await adminApi.mergeSheetSubmissions(ex.id, res.rows, res.found);
              }
            })
          );
        }

        const snapshot = publicApi.getLocalSnapshot();
        const finalRes = await adminApi.listExams();
        setExams(finalRes.exams);
        setAllSubmissions(snapshot.submissions);
        setLastRefreshedAt(new Date().toLocaleTimeString());
      } finally {
        if (!silent) setIsRefreshingRemote(false);
        setIsLoading(false);
      }
    },
    [deptScriptUrl]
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

  const filteredExams = useMemo(() => {
    return exams.filter((ex) => {
      if (statusFilter !== 'all' && ex.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          ex.title.toLowerCase().includes(q) ||
          ex.subject.toLowerCase().includes(q) ||
          (ex.testCode || '').toLowerCase().includes(q) ||
          ex.slug.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [exams, statusFilter, searchQuery]);

  const previewSubSheetName = useMemo(
    () =>
      buildSubSheetName({
        examTitle: newTitle || 'ExaminationName',
        examDate: newExamDate,
        windowStart: newStartTime,
        windowEnd: newEndTime,
        facultyId: facultyIdValue,
      }),
    [newTitle, newExamDate, newStartTime, newEndTime, facultyIdValue]
  );

  // Cross-exam Student Profiles
  const studentProfiles = useMemo<StudentAggregatedProfile[]>(() => {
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

    for (const ex of exams) {
      for (const stu of ex.allowedStudents || []) {
        const key = stu.registerNumber.trim().toLowerCase();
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
      }
    }

    for (const sub of allSubmissions) {
      const key = sub.registerNumber.trim().toLowerCase();
      if (!key) continue;
      const ex = exams.find((e) => e.id === sub.examId);
      const cur = profileMap.get(key) || {
        key,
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
      profileMap.set(key, cur);
    }

    // Rank map per exam
    const ranksByExam = new Map<string, Map<string, { rank: number; total: number }>>();
    for (const ex of exams) {
      const submittedForEx = allSubmissions
        .filter((s) => s.examId === ex.id && s.status === 'submitted')
        .sort((a, b) => b.totalMarksObtained - a.totalMarksObtained);
      const rMap = new Map<string, { rank: number; total: number }>();
      submittedForEx.forEach((s, idx) => {
        rMap.set(s.registerNumber.trim().toLowerCase(), {
          rank: idx + 1,
          total: submittedForEx.length,
        });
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
          const sub = allSubmissions.find(
            (s) => s.examId === ex.id && s.registerNumber.trim().toLowerCase() === entry.key
          );
          const rankInfo = ranksByExam.get(ex.id)?.get(entry.key);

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

          if (sub && sub.status === 'submitted') {
            pctSum += sub.percentage;
            pctCount++;
            for (const q of ex.questions) {
              const rec = sub.answers[q.id];
              if (!rec || rec.evaluationState === 'unanswered') continue;
              const topicLabel = (q.topic || ex.subject || 'General').trim();
              const prev = topicMap.get(topicLabel) || { attempts: 0, correct: 0 };
              prev.attempts += 1;
              if (rec.isCorrect === true || (rec.marksAwarded !== null && rec.marksAwarded >= q.marks && q.marks > 0)) {
                prev.correct += 1;
              }
              topicMap.set(topicLabel, prev);
            }
          }

          testRecords.push({
            examId: ex.id,
            testCode: ex.testCode || '—',
            examTitle: ex.title,
            examDate: ex.examDate || ex.createdAt.slice(0, 10),
            status,
            marksObtained: sub && sub.status === 'submitted' ? sub.totalMarksObtained : null,
            maxMarks: ex.totalMarks,
            percentage: sub && sub.status === 'submitted' ? sub.percentage : null,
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
  }, [exams, allSubmissions, departmentName]);

  const filteredStudents = useMemo(() => {
    if (!studentSearch.trim()) return studentProfiles;
    const q = studentSearch.toLowerCase();
    return studentProfiles.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.registerNumber.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q)
    );
  }, [studentProfiles, studentSearch]);

  const activeStudentProfile = useMemo(
    () =>
      studentProfiles.find((s) => s.key === selectedStudentKey) ||
      filteredStudents[0] ||
      null,
    [studentProfiles, selectedStudentKey, filteredStudents]
  );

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
      const subs = allSubmissions.filter((s) => s.examId === ex.id && s.status === 'submitted');
      for (const q of ex.questions) {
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
          const rec = sub.answers[q.id];
          if (!rec || rec.evaluationState === 'unanswered') continue;
          row.attempts += 1;
          if (rec.isCorrect === true || (rec.marksAwarded !== null && rec.marksAwarded >= q.marks && q.marks > 0)) {
            row.correct += 1;
          }
          row.marksSum += rec.marksAwarded ?? 0;
          row.maxMarksSum += q.marks;
          row.timeSum += rec.timeSpentSeconds || 0;
        }
        map.set(topic, row);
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
      row.eligibleStudents += ex.allowedStudents?.length || 0;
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
      const submitted = subs.filter((s) => s.status === 'submitted');
      const confirmed = submitted.filter((s) => s.syncStatus === 'confirmed').length;
      const pendingSync = submitted.filter((s) => s.syncStatus === 'pending_sync').length;
      const localRecorded = submitted.length - confirmed - pendingSync;
      const inProgress = subs.filter((s) => s.status === 'in_progress').length;
      const eligible = ex.allowedStudents?.length || 0;
      const notAppeared = Math.max(0, eligible - submitted.length - inProgress);
      const avgMark =
        submitted.length > 0
          ? Math.round(
              (submitted.reduce((acc, s) => acc + s.totalMarksObtained, 0) / submitted.length) * 10
            ) / 10
          : 0;

      return {
        exam: ex,
        eligible,
        attended: submitted.length,
        confirmed: confirmed + localRecorded,
        pendingSync,
        inProgress,
        notAppeared,
        avgMark,
        submissions: subs,
      };
    });
  }, [exams, allSubmissions, attendanceExamFilter]);

  // Historical Papers (Strictly from Exam_Logbook when online)
  const mergedHistoricalRows = useMemo<LogbookEntry[]>(() => {
    if (logbookAuthoritative) {
      return logbookEntries;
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
      const subs = allSubmissions.filter((s) => s.examId === ex.id && s.status === 'submitted');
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
        totalMarks: ex.totalMarks,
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

    return combined;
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
      const res = await downloadEncryptedOfflineExamHtml(exam);
      let syncMsg = '';
      if (navigator.onLine) {
        const syncRes = await syncExamToDriveAndLogbook(exam);
        if (syncRes.ok) {
          await adminApi.updateExam(exam.id, {
            subSheetName: syncRes.tabName || exam.subSheetName,
            subSheetSyncStatus: 'created',
            subSheetSyncMessage: syncRes.message,
            driveFolderId: syncRes.driveFolderId || exam.driveFolderId,
            driveFolderUrl: syncRes.driveFolderUrl || exam.driveFolderUrl,
            googleDocName: syncRes.googleDocName || exam.googleDocName,
            googleDocId: syncRes.googleDocId || exam.googleDocId,
            googleDocUrl: syncRes.googleDocUrl || exam.googleDocUrl,
            configFileId: syncRes.configFileId || exam.configFileId,
            logbookSyncedAt: syncRes.logbookSyncedAt || exam.logbookSyncedAt,
          });
          await loadLocalState();
          syncMsg = syncRes.docError
            ? ` Synced to DataBase (${syncRes.docError}).`
            : ' Synced Drive Doc & DataBase.';
        }
      }
      setStatusMessage(
        `Downloaded "${res.filename}" with Base64 embedded images, locked to ${exam.examDate || 'scheduled date'} (${exam.windowStart || '00:00'}–${exam.windowEnd || '23:59'}).${syncMsg}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate offline exam HTML.');
    }
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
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

      const targetSubSheet = buildSubSheetName({
        examTitle: newTitle.trim(),
        examDate: newExamDate,
        windowStart: newStartTime,
        windowEnd: newEndTime,
        facultyId: facultyIdValue,
      });

      const resolvedTestCode = newTestCode.trim() || generateTestCode(exams.length);

      const { exam: createdExam } = await adminApi.createExam({
        testCode: resolvedTestCode,
        title: newTitle.trim(),
        subject: newSubject.trim() || 'General Assessment',
        durationMinutes: newDuration,
        passingPercentage: newPassingPct,
        distributionType: newDistributionType,
        shuffleQuestions: newRandomizeQuestions,
        randomizeOptions: newRandomizeOptions,
        examDate: newExamDate,
        windowStart: newStartTime,
        windowEnd: newEndTime,
        department: departmentName,
        facultyId: facultyIdValue,
        subSheetName: targetSubSheet,
        spreadsheetId: deptSpreadsheetId.trim(),
        scriptUrl: deptScriptUrl.trim(),
        deploymentId: deptDeploymentId.trim(),
        allowedStudents: newAllowedStudents,
      });

      // Sync Exam_Logbook + MCQstore Drive Doc + Dept sub-sheet sequentially (avoids Apps Script lock contention)
      const logbookSync = await syncExamToDriveAndLogbook(createdExam);
      const fallbackSubSheet = logbookSync.ok
        ? {
            status: 'created' as const,
            subSheetName: logbookSync.tabName || targetSubSheet,
            message: `Sub-DataBase "${logbookSync.tabName || targetSubSheet}" bound inside "${departmentName}".`,
          }
        : await ensureDepartmentSubSheet({
            department: departmentName,
            spreadsheetId: deptSpreadsheetId.trim(),
            scriptUrl: deptScriptUrl.trim(),
            examTitle: createdExam.title,
            examDate: newExamDate,
            windowStart: newStartTime,
            windowEnd: newEndTime,
            facultyId: facultyIdValue,
            subSheetName: targetSubSheet,
          });

      const { exam: finalExam } = await adminApi.updateExam(createdExam.id, {
        subSheetName: fallbackSubSheet.subSheetName,
        subSheetSyncStatus: fallbackSubSheet.status,
        subSheetSyncMessage: logbookSync.ok ? logbookSync.message : fallbackSubSheet.message,
        ...(logbookSync.ok
          ? {
              driveFolderId: logbookSync.driveFolderId,
              driveFolderUrl: logbookSync.driveFolderUrl,
              googleDocName: logbookSync.googleDocName,
              googleDocId: logbookSync.googleDocId,
              googleDocUrl: logbookSync.googleDocUrl,
              configFileId: logbookSync.configFileId,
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
      setNewExamDate(new Date().toISOString().slice(0, 10));
      setNewStartTime('09:00');
      setNewEndTime('11:00');
      setNewAllowedStudents([]);
      setShowSheetSettings(false);
      await loadLocalState();
      syncRemoteDirectories(true);
      setStatusMessage(
        logbookSync.ok
          ? logbookSync.docError
            ? `${fallbackSubSheet.message} · Exam_Logbook updated (${logbookSync.docError})`
            : `${fallbackSubSheet.message} · ${logbookSync.message}`
          : `${fallbackSubSheet.message} (${logbookSync.message})`
      );
      setView({ type: 'editor', exam: finalExam });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create examination.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleOpenEditor = async (examId: string) => {
    try {
      const { exam } = await adminApi.getExam(examId);
      setView({ type: 'editor', exam });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open examination.');
    }
  };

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

  const handleConfirmDelete = async () => {
    if (!examPendingDelete) return;
    setIsDeleting(true);
    setError(null);
    try {
      await deleteExamFromLogbookAndSheet(examPendingDelete);
      await adminApi.deleteExam(examPendingDelete.id);
      setExamPendingDelete(null);
      await loadLocalState();
      syncRemoteDirectories(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete examination.');
    } finally {
      setIsDeleting(false);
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
        cfgRes.ok ? cfgRes.config : null
      );
      if (navigator.onLine && (hydrated.exam.subSheetName || hydrated.exam.spreadsheetId)) {
        const res = await fetchSheetSubmissionsForExam(hydrated.exam);
        if (res.ok && res.rows.length > 0) {
          await adminApi.mergeSheetSubmissions(hydrated.exam.id, res.rows);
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
        configFileId: row.configFileId,
        googleDocId: row.googleDocId,
        testCode: row.testCode,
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
            'Direct text preview requires the updated Apps Script deployment (dynamic-12). Click "Open in Drive Docs" below to view the document directly.',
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

  const submittedList = allSubmissions.filter((s) => s.status === 'submitted');
  const confirmedSubmissionsCount = submittedList.filter(
    (s) => s.syncStatus === 'confirmed' || !s.syncStatus || s.syncStatus === 'local_only'
  ).length;
  const pendingSyncCount = submittedList.filter((s) => s.syncStatus === 'pending_sync').length;
  const openExamCount = exams.filter((e) => e.status === 'open').length;

  const sectionTabs: Array<{ id: DashboardSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'examinations', label: 'Examinations', icon: Layers },
    { id: 'students', label: 'Students', icon: GraduationCap },
    { id: 'faculty', label: 'Faculty', icon: Users },
    { id: 'question_analytics', label: 'Question Analytics', icon: BarChart3 },
    { id: 'attendance', label: 'Attendance', icon: UserCheck },
    { id: 'historical', label: 'Historical Papers', icon: Archive },
  ];

  return (
    <div className="min-h-screen text-[#1D1D1F] flex flex-col">
      {/* Translucent Frosted Top Bar */}
      <header className="apple-glass sticky top-0 z-30 border-x-0 border-t-0">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-3.5">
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

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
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
            onExamUpdated={(updated) => {
              setView({ type: 'editor', exam: updated });
              loadLocalState();
            }}
            onBack={() => {
              setView({ type: 'list' });
              loadLocalState();
            }}
            onOpenResults={(examId) => setView({ type: 'results', examId })}
          />
        ) : view.type === 'results' ? (
          <ResultsDashboard
            examId={view.examId}
            onBack={() => {
              setView({ type: 'list' });
              loadLocalState();
            }}
            onEditExam={(exam) => setView({ type: 'editor', exam })}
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
                  Manage tests, Question Type analytics, Drive Docs, and student attendance.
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
              <div className="flex flex-wrap items-center gap-1.5">
                {sectionTabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeSection === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveSection(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                        active
                          ? 'bg-[#1D1D1F] text-white shadow-sm'
                          : 'bg-white/80 border border-black/[0.08] text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-xs shrink-0">
                <label className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 py-1.5 text-[11px] font-medium text-[#6E6E73] cursor-pointer">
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
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:opacity-60"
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
                    <p className="text-xs font-medium text-[#86868B]">Examinations</p>
                    <p className="mt-1.5 font-display text-3xl font-bold text-[#1D1D1F] tabular-nums">
                      {exams.length}
                    </p>
                    <p className="mt-1 text-[11px] text-[#248A3D] font-medium">
                      {openExamCount} open · {logbookEntries.length} in Exam_Logbook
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
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="font-display text-base font-bold text-[#1D1D1F]">
                          Recent Examinations
                        </h2>
                        <p className="text-xs text-[#6E6E73]">
                          Quick access to editing, sharing, and live scoring
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSection('examinations')}
                        className="text-xs font-semibold text-[#0071E3] hover:underline"
                      >
                        View All ({exams.length})
                      </button>
                    </div>

                    {exams.length === 0 ? (
                      <p className="text-xs text-[#6E6E73] py-6">No examinations created yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-black/[0.08] text-[#86868B]">
                              <th className="py-2 pr-3 font-medium">Test Code</th>
                              <th className="py-2 pr-3 font-medium">Exam</th>
                              <th className="py-2 pr-3 font-medium">Schedule</th>
                              <th className="py-2 pr-3 font-medium">Delivery</th>
                              <th className="py-2 text-right font-medium">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-black/[0.06]">
                            {exams.slice(0, 6).map((ex) => (
                              <tr key={ex.id}>
                                <td className="py-2.5 pr-3 font-mono font-semibold text-[#0071E3] whitespace-nowrap">
                                  {ex.testCode || '—'}
                                </td>
                                <td className="py-2.5 pr-3">
                                  <p className="font-semibold text-[#1D1D1F] truncate max-w-[180px]">
                                    {ex.title}
                                  </p>
                                  <p className="text-[11px] text-[#86868B]">
                                    {ex.submissionCount} attended · {ex.allowedStudents?.length || 0} eligible
                                  </p>
                                </td>
                                <td className="py-2.5 pr-3 font-mono text-[11px] text-[#6E6E73] whitespace-nowrap">
                                  {ex.examDate || '—'}
                                </td>
                                <td className="py-2.5 pr-3 text-[11px] text-[#1D1D1F]">
                                  {ex.distributionType === 'link' ? 'Link (Restricted)' : 'Offline HTML'}
                                </td>
                                <td className="py-2.5 text-right whitespace-nowrap space-x-1.5">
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
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 2: EXAMINATIONS */}
            {activeSection === 'examinations' && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="apple-segmented-container flex items-center gap-1 w-fit">
                    {(['all', 'open', 'draft', 'closed'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setStatusFilter(tab)}
                        className={`rounded-full px-4 py-1.5 text-xs capitalize transition-all whitespace-nowrap shrink-0 ${
                          statusFilter === tab
                            ? 'apple-segmented-item-active'
                            : 'text-[#6E6E73] hover:text-[#1D1D1F] font-medium'
                        }`}
                      >
                        {tab === 'all' ? 'All Exams' : tab}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter by title, subject, or Test Code..."
                      className="w-full sm:w-80 rounded-full border border-black/[0.1] bg-white pl-10 pr-4 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                    />
                  </div>
                </div>

                {isLoading ? (
                  <div className="rounded-2xl border border-black/[0.06] bg-white py-16 flex items-center justify-center gap-3 text-sm text-[#6E6E73]">
                    <Loader2 className="h-5 w-5 animate-spin text-[#0071E3]" />
                    Loading examinations...
                  </div>
                ) : filteredExams.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-black/[0.15] bg-white px-6 py-16 text-center space-y-4">
                    <p className="font-display text-lg font-semibold text-[#1D1D1F]">
                      {exams.length === 0
                        ? 'Create your first examination'
                        : 'No examinations match your filter'}
                    </p>
                    <p className="text-sm text-[#6E6E73] max-w-md mx-auto">
                      {exams.length === 0
                        ? 'Create multi-format assessments with Test Codes, Question Types, MCQstore Drive Docs, and encrypted offline HTML files.'
                        : 'Try adjusting your search term or switching the status filter.'}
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
                        Create Examination
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredExams.map((exam) => {
                      return (
                        <div
                          key={exam.id}
                          className="apple-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5"
                        >
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2.5">
                              {exam.testCode && (
                                <span className="rounded-full bg-[#0071E3]/[0.08] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0071E3]">
                                  {exam.testCode}
                                </span>
                              )}
                              <h2 className="font-display text-base font-bold text-[#1D1D1F] truncate">
                                {exam.title}
                              </h2>
                              <span
                                className={`inline-flex items-center gap-1 text-xs font-semibold ${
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
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E73]">
                              <span>{exam.subject}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{exam.questions.length} questions</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{exam.totalMarks} marks</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{exam.durationMinutes} min</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums font-medium text-[#1D1D1F]">
                                {exam.submissionCount} submission(s)
                              </span>
                              {exam.examDate && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 tabular-nums text-[#1D1D1F]">
                                    <CalendarClock className="h-3 w-3 text-[#6E6E73]" />
                                    {exam.examDate} ({exam.windowStart || '00:00'}–{exam.windowEnd || '23:59'})
                                  </span>
                                </>
                              )}
                              {exam.subSheetName && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#1E6F31]">
                                    <FileSpreadsheet className="h-3 w-3" />
                                    {exam.subSheetName}
                                  </span>
                                </>
                              )}
                              {exam.allowedStudents && exam.allowedStudents.length > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-medium text-[#0071E3] tabular-nums">
                                    {exam.allowedStudents.length} registered student(s)
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setShareModalExam(exam)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/30 bg-[#0071E3]/[0.08] px-3.5 py-1.5 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/15 transition-colors whitespace-nowrap"
                            >
                              <Send className="h-3.5 w-3.5" />
                              Share &amp; Email
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDownloadOfflineHtml(exam)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#248A3D]/30 bg-[#EBF9EE] px-3.5 py-1.5 text-xs font-semibold text-[#1E6F31] hover:bg-[#DCF4E1] transition-colors whitespace-nowrap"
                            >
                              <FileCode2 className="h-3.5 w-3.5" />
                              Offline HTML
                            </button>

                            <button
                              type="button"
                              onClick={() => downloadExamJson(exam)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap"
                            >
                              <FileDown className="h-3.5 w-3.5 text-[#6E6E73]" />
                              JSON
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleStatus(exam)}
                              className="rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap"
                            >
                              {exam.status === 'open' ? 'Close Exam' : 'Open Exam'}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenEditor(exam.id)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap"
                            >
                              <Edit3 className="h-3.5 w-3.5 text-[#6E6E73]" />
                              Edit Paper
                            </button>

                            <button
                              type="button"
                              onClick={() => setView({ type: 'results', examId: exam.id })}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#3A3A3C] transition-colors whitespace-nowrap"
                            >
                              <BarChart3 className="h-3.5 w-3.5" />
                              Results
                            </button>

                            <button
                              type="button"
                              onClick={() => setExamPendingDelete(exam)}
                              className="rounded-full p-2 text-[#86868B] hover:bg-[#FFECEE] hover:text-[#D70015] transition-colors"
                              aria-label={`Delete ${exam.title}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* SECTION 3: STUDENTS + STUDENT PROFILE */}
            {activeSection === 'students' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="apple-card-static lg:col-span-5 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-[#1D1D1F]">
                      Student Directory ({filteredStudents.length})
                    </h2>
                  </div>

                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Search by student ID, name, or email..."
                      className="w-full rounded-full border border-black/[0.1] bg-white pl-10 pr-4 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>

                  {filteredStudents.length === 0 ? (
                    <p className="text-xs text-[#6E6E73] py-6">
                      No students found in rosters or submissions yet.
                    </p>
                  ) : (
                    <div className="max-h-[540px] overflow-y-auto divide-y divide-black/[0.06] pr-1">
                      {filteredStudents.map((stu) => {
                        const isSelected = activeStudentProfile?.key === stu.key;
                        return (
                          <button
                            key={stu.key}
                            type="button"
                            onClick={() => setSelectedStudentKey(stu.key)}
                            className={`w-full text-left py-3 px-3 rounded-xl transition-colors flex items-center justify-between gap-3 ${
                              isSelected ? 'bg-[#0071E3]/[0.08]' : 'hover:bg-[#F5F5F7]'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#1D1D1F] truncate">
                                {stu.name}
                              </p>
                              <p className="font-mono text-[11px] text-[#6E6E73] truncate">
                                {stu.registerNumber} {stu.email ? `· ${stu.email}` : ''}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="block font-mono text-xs font-semibold text-[#0071E3] tabular-nums">
                                {stu.attendedCount}/{stu.eligibleCount}
                              </span>
                              <span className="text-[10px] text-[#86868B]">
                                {stu.averagePct !== null ? `${stu.averagePct}% avg` : 'Pending'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="apple-card-static lg:col-span-7 p-6 space-y-6">
                  {!activeStudentProfile ? (
                    <p className="text-sm text-[#6E6E73] py-12 text-center">
                      Select a student from the directory to view their cross-test profile and Question Type accuracy.
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-black/[0.06] pb-4">
                        <div>
                          <p className="text-xs font-semibold text-[#0071E3]">Student Profile</p>
                          <h2 className="font-display text-2xl font-bold text-[#1D1D1F]">
                            {activeStudentProfile.name}
                          </h2>
                          <p className="text-xs text-[#6E6E73] mt-1 font-mono">
                            ID: {activeStudentProfile.registerNumber} · {activeStudentProfile.email || 'No email'} · {activeStudentProfile.department}
                          </p>
                        </div>

                        <div className="grid grid-cols-4 gap-3 text-center">
                          <div className="rounded-xl bg-[#F5F5F7] px-3 py-2">
                            <p className="text-[10px] text-[#86868B]">Eligible</p>
                            <p className="font-mono text-sm font-bold text-[#1D1D1F] tabular-nums">
                              {activeStudentProfile.eligibleCount}
                            </p>
                          </div>
                          <div className="rounded-xl bg-[#EBF9EE] px-3 py-2">
                            <p className="text-[10px] text-[#1E6F31]">Attended</p>
                            <p className="font-mono text-sm font-bold text-[#1E6F31] tabular-nums">
                              {activeStudentProfile.attendedCount}
                            </p>
                          </div>
                          <div className="rounded-xl bg-[#F5F5F7] px-3 py-2">
                            <p className="text-[10px] text-[#86868B]">Missed</p>
                            <p className="font-mono text-sm font-bold text-[#6E6E73] tabular-nums">
                              {activeStudentProfile.notAppearedCount}
                            </p>
                          </div>
                          <div className="rounded-xl bg-[#0071E3]/[0.08] px-3 py-2">
                            <p className="text-[10px] text-[#0071E3]">Avg Score</p>
                            <p className="font-mono text-sm font-bold text-[#0071E3] tabular-nums">
                              {activeStudentProfile.averagePct !== null
                                ? `${activeStudentProfile.averagePct}%`
                                : '—'}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <h3 className="text-xs font-semibold text-[#1D1D1F]">
                          Test Attendance &amp; Rank Breakdown
                        </h3>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-black/[0.08] text-[#86868B]">
                                <th className="py-2 pr-3 font-medium">Test Code</th>
                                <th className="py-2 pr-3 font-medium">Examination</th>
                                <th className="py-2 pr-3 font-medium">Status</th>
                                <th className="py-2 pr-3 font-medium">Score</th>
                                <th className="py-2 text-right font-medium">Rank</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-black/[0.06]">
                              {activeStudentProfile.testRecords.map((rec) => (
                                <tr key={rec.examId}>
                                  <td className="py-2 pr-3 font-mono text-[11px] text-[#0071E3]">
                                    {rec.testCode}
                                  </td>
                                  <td className="py-2 pr-3 font-medium text-[#1D1D1F]">
                                    {rec.examTitle}
                                  </td>
                                  <td className="py-2 pr-3">
                                    <span
                                      className={`font-semibold ${
                                        rec.status === 'Confirmed' || rec.status === 'Attended'
                                          ? 'text-[#248A3D]'
                                          : rec.status === 'Pending Sync'
                                            ? 'text-[#B25000]'
                                            : 'text-[#86868B]'
                                      }`}
                                    >
                                      {rec.status}
                                    </span>
                                  </td>
                                  <td className="py-2 pr-3 font-mono tabular-nums">
                                    {rec.marksObtained !== null
                                      ? `${rec.marksObtained} / ${rec.maxMarks} (${rec.percentage}%)`
                                      : '—'}
                                  </td>
                                  <td className="py-2 text-right font-mono tabular-nums">
                                    {rec.rank ? `#${rec.rank} / ${rec.totalCandidates}` : '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {activeStudentProfile.topicPerformance.length > 0 && (
                        <div className="space-y-3 border-t border-black/[0.06] pt-4">
                          <h3 className="text-xs font-semibold text-[#1D1D1F]">
                            Accuracy by Question Type / Topic
                          </h3>
                          <div className="space-y-2.5">
                            {activeStudentProfile.topicPerformance.map((tp) => (
                              <div key={tp.topic} className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-medium text-[#1D1D1F]">{tp.topic}</span>
                                  <span className="font-mono text-[#6E6E73] tabular-nums">
                                    {tp.correct}/{tp.attempts} correct ({tp.accuracyPct}%)
                                  </span>
                                </div>
                                <div className="h-2 w-full rounded-full bg-black/[0.06] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[#0071E3]"
                                    style={{ width: `${tp.accuracyPct}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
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
                        {ex.title}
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
                              {row.avgMark} / {row.exam.totalMarks}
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
                                {row.examName}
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
                              <td className="py-3 text-right whitespace-nowrap">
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
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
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
                Create New Examination
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowCreateModal(false);
                  setNewAllowedStudents([]);
                }}
                className="rounded-full p-1.5 text-[#86868B] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateExam} className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Examination Title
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

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Subject / Course
                  </label>
                  <input
                    type="text"
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder="e.g., CS-301"
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Duration (min)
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
                    Delivery
                  </label>
                  <select
                    value="html"
                    onChange={() => setNewDistributionType('html')}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-2.5 py-2.5 text-xs font-medium text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  >
                    <option value="html">HTML File</option>
                    <option value="both" disabled>Link &amp; HTML (Restricted)</option>
                    <option value="link" disabled>Exam Link (Restricted)</option>
                  </select>
                </div>
              </div>

              {/* Schedule Window & Department Google DataBase Binding */}
              <div className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/75 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-[#0071E3]" />
                    <h3 className="text-xs font-semibold text-[#1D1D1F]">
                      Schedule Window, MCQstore Drive Doc &amp; Department DataBase Routing
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSheetSettings((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3] hover:underline"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    {showSheetSettings ? 'Hide DataBase Settings' : 'Configure Department DataBase'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                      Exam Date (c)
                    </label>
                    <input
                      type="date"
                      required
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
                      required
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
                      required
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
                      Sub-DataBase Tab Name (e) · Syncs Exam_Logbook + MCQstore Doc
                    </span>
                    <p className="font-mono text-xs font-semibold text-[#1E6F31] break-all">
                      {previewSubSheetName}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-5 pt-0.5">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1D1D1F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newRandomizeQuestions}
                      onChange={(e) => setNewRandomizeQuestions(e.target.checked)}
                      className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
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
                          Apps Script Deployment ID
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
                          Apps Script Web App URL (`scriptUrl`)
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

              <div className="border-t border-black/[0.08] pt-5">
                <StudentRosterManager
                  students={newAllowedStudents}
                  onChange={setNewAllowedStudents}
                  compact
                />
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-black/[0.06] pt-4">
                <span className="text-xs text-[#6E6E73]">
                  {newAllowedStudents.length > 0
                    ? `${newAllowedStudents.length} authorized student(s) will be required to match their details to attend.`
                    : 'No students added yet — add authorized students above or in the editor before downloading the offline HTML exam file.'}
                </span>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateModal(false);
                      setNewAllowedStudents([]);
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
                    Create &amp; Add Questions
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

      {/* Delete Confirmation Modal */}
      {examPendingDelete && (
        <ConfirmModal
          isOpen={Boolean(examPendingDelete)}
          title={`Delete "${examPendingDelete.title}"?`}
          description="This permanently deletes the examination, its questions, and all recorded student submissions from Talent-IQ."
          details={[`${examPendingDelete.submissionCount} student submission(s) will be deleted`]}
          confirmLabel="Delete Examination"
          variant="danger"
          isLoading={isDeleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => setExamPendingDelete(null)}
        />
      )}
    </div>
  );
};
