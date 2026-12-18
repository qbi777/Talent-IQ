import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  FileSpreadsheet,
  FileText,
  GitBranch,
  GitMerge,
  Layers,
  Lock,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Trash2,
  Trophy,
} from 'lucide-react';
import { adminApi, type AdminExamSummary } from '../services/api';
import {
  getEffectiveExamTotalMarks,
  isSubmissionCountedAsOfficial,
} from '../services/evaluationEngine';
import {
  compareMasterAndSlotQuestions,
  type MasterSlotQuestionDiff,
} from '../services/storage/staticStore';
import type { LogbookEntry, Submission } from '../types';

export interface PaperStoryDashboardSectionProps {
  exams: AdminExamSummary[];
  allSubmissions: Submission[];
  logbookEntries: LogbookEntry[];
  selectedPaperId?: string | null;
  onSelectPaper?: (paperId: string | null) => void;
  onOpenEditor: (examId: string, openSlotCreator?: boolean, openConvertQuiz?: boolean) => void;
  onOpenResults: (examId: string) => void;
  onOpenAnalyticsDashboard: (examId: string) => void;
  onOpenLiveQuizLeaderboard: (quizId: string) => void;
  onDownloadOfflineHtml: (exam: AdminExamSummary) => void;
  onDeleteExam?: (exam: AdminExamSummary) => void;
  onCreateNewPaper: () => void;
  onCreateNewExam?: () => void;
  onCreateExamFromPaper?: (paperId: string) => void;
  onRefreshData: () => void;
}

type StoryViewMode = 'combined' | 'branch_tree' | 'timeline_feed';
type PaperUsageFilter = 'all' | 'branched' | 'with_sessions' | 'with_quizzes' | 'unused';

interface BranchSessionStats {
  totalSubmissions: number;
  eligibleRosterCount: number;
  averagePct: number | null;
  highestMarks: number | null;
  maxMarks: number;
}

interface PaperBranchUsageNode {
  id: string;
  exam?: AdminExamSummary;
  logbookOnlyEntry?: LogbookEntry;
  kind: 'direct_run' | 'exam_slot' | 'live_quiz';
  title: string;
  slotLabel: string;
  testCode: string;
  status: 'open' | 'closed' | 'draft' | 'archived';
  examDate: string;
  windowStart: string;
  windowEnd: string;
  createdAt: string;
  sortTimestamp: number;
  questionCount: number;
  servedQuestionCount: number;
  randomSampled: boolean;
  totalMarks: number;
  durationMinutes: number;
  subSheetName?: string;
  previousSubSheetName?: string;
  subSheetDatabaseMode?: 'continue_old_rename' | 'create_new_sheet';
  stats: BranchSessionStats;
  questionDiff: MasterSlotQuestionDiff | null;
}

interface PaperTimelineEvent {
  id: string;
  paperId: string;
  paperTitle: string;
  paperTestCode: string;
  eventKind: 'paper_created' | 'direct_exam_run' | 'slot_branched' | 'quiz_branched' | 'paper_updated';
  timestamp: number;
  dateLabel: string;
  timeWindowLabel: string;
  title: string;
  subtitle: string;
  testCode: string;
  status?: 'open' | 'closed' | 'draft' | 'archived';
  branchNode?: PaperBranchUsageNode;
}

interface PaperStoryLineage {
  paperId: string;
  paper?: AdminExamSummary;
  testCode: string;
  title: string;
  subject: string;
  department: string;
  facultyName: string;
  facultyId: string;
  createdAt: string;
  updatedAt: string;
  examDate: string;
  windowStart: string;
  windowEnd: string;
  status: 'open' | 'closed' | 'draft' | 'archived';
  questionCount: number;
  lockedQuestionCount: number;
  totalMarks: number;
  durationMinutes: number;
  googleDocName?: string;
  googleDocId?: string;
  subSheetName?: string;
  directRunNode: PaperBranchUsageNode | null;
  examSlotNodes: PaperBranchUsageNode[];
  liveQuizNodes: PaperBranchUsageNode[];
  allBranchNodes: PaperBranchUsageNode[];
  timelineEvents: PaperTimelineEvent[];
  totalRunsCount: number;
  totalCandidatesAttempted: number;
  overallAveragePct: number | null;
  lastActivityTimestamp: number;
}

function parseSortableTimestamp(dateStr?: string, timeStr?: string, fallbackIso?: string): number {
  const cleanDate = (dateStr || '').trim();
  const cleanTime = (timeStr || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    const hhmm = /^\d{2}:\d{2}$/.test(cleanTime) ? cleanTime : '09:00';
    const parsed = Date.parse(`${cleanDate}T${hhmm}:00`);
    if (Number.isFinite(parsed)) return parsed;
  }
  if (fallbackIso) {
    const parsedIso = Date.parse(fallbackIso);
    if (Number.isFinite(parsedIso)) return parsedIso;
  }
  return 0;
}

function formatReadableDate(dateStr?: string, fallbackIso?: string): string {
  const clean = (dateStr || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const d = new Date(`${clean}T00:00:00`);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
    return clean;
  }
  if (fallbackIso) {
    const d = new Date(fallbackIso);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }
  return 'Unscheduled';
}

export const PaperStoryDashboardSection: React.FC<PaperStoryDashboardSectionProps> = ({
  exams,
  allSubmissions,
  logbookEntries,
  selectedPaperId: controlledSelectedPaperId,
  onSelectPaper,
  onOpenEditor,
  onOpenResults,
  onOpenAnalyticsDashboard,
  onOpenLiveQuizLeaderboard,
  onDownloadOfflineHtml,
  onDeleteExam,
  onCreateNewPaper,
  onCreateNewExam,
  onCreateExamFromPaper,
  onRefreshData,
}) => {
  const [internalSelectedPaperId, setInternalSelectedPaperId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<StoryViewMode>('combined');
  const [usageFilter, setUsageFilter] = useState<PaperUsageFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [syncingSlotId, setSyncingSlotId] = useState<string | null>(null);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  const activePaperId =
    controlledSelectedPaperId !== undefined ? controlledSelectedPaperId : internalSelectedPaperId;

  const setActivePaperId = (id: string | null) => {
    setInternalSelectedPaperId(id);
    onSelectPaper?.(id);
  };

  // Compute per-exam official submission statistics (with Exam_Logbook fallback when local sheet rows haven't been fetched yet)
  const statsByExamId = useMemo(() => {
    const map = new Map<string, BranchSessionStats>();
    const examById = new Map(exams.map((e) => [e.id, e]));

    const logbookByCode = new Map<string, LogbookEntry>();
    const logbookByTab = new Map<string, LogbookEntry>();
    for (const entry of logbookEntries) {
      if (entry.testCode) logbookByCode.set(entry.testCode.trim().toLowerCase(), entry);
      if (entry.resultTabName) logbookByTab.set(entry.resultTabName.trim().toLowerCase(), entry);
    }

    const grouped = new Map<string, Submission[]>();
    for (const sub of allSubmissions) {
      const ex = examById.get(sub.examId);
      if (!isSubmissionCountedAsOfficial(sub, ex)) continue;
      const list = grouped.get(sub.examId) || [];
      list.push(sub);
      grouped.set(sub.examId, list);
    }

    for (const ex of exams) {
      const subs = grouped.get(ex.id) || [];
      const matchedLb: LogbookEntry | undefined =
        (ex.testCode ? logbookByCode.get(ex.testCode.trim().toLowerCase()) : undefined) ||
        (ex.subSheetName ? logbookByTab.get(ex.subSheetName.trim().toLowerCase()) : undefined) ||
        (ex.previousSubSheetName
          ? logbookByTab.get(ex.previousSubSheetName.trim().toLowerCase())
          : undefined);
      const effectiveMax = getEffectiveExamTotalMarks(ex) || Number(matchedLb?.totalMarks) || 0;
      const count = Math.max(
        subs.length,
        ex.submissionCount || 0,
        Number(matchedLb?.attended) || 0
      );
      let avgPct: number | null = null;
      let highest: number | null = null;

      if (subs.length > 0) {
        const totalPct = subs.reduce((acc, s) => acc + (Number(s.percentage) || 0), 0);
        avgPct = Number((totalPct / subs.length).toFixed(1));
        highest = subs.reduce(
          (max, s) => Math.max(max, Number(s.totalMarksObtained) || 0),
          0
        );
      } else if (
        matchedLb &&
        Number(matchedLb.attended) > 0 &&
        effectiveMax > 0 &&
        Number(matchedLb.averageMark) > 0
      ) {
        avgPct = Number(
          Math.min(100, (Number(matchedLb.averageMark) / effectiveMax) * 100).toFixed(1)
        );
      }

      map.set(ex.id, {
        totalSubmissions: count,
        eligibleRosterCount: Math.max(
          ex.allowedStudents?.length || 0,
          Number(matchedLb?.eligibleStudents) || 0
        ),
        averagePct: avgPct,
        highestMarks: highest,
        maxMarks: effectiveMax,
      });
    }

    return map;
  }, [exams, allSubmissions, logbookEntries]);

  // Build complete Paper Story Lineages
  const paperLineages = useMemo<PaperStoryLineage[]>(() => {
    const masterPapers = exams.filter((e) => e.paperRole !== 'slot');
    const slotExams = exams.filter((e) => e.paperRole === 'slot');

    const paperById = new Map<string, AdminExamSummary>();
    const paperByCode = new Map<string, AdminExamSummary>();

    for (const p of masterPapers) {
      paperById.set(p.id, p);
      if (p.testCode) {
        paperByCode.set(p.testCode.trim().toLowerCase(), p);
      }
    }

    // Group child slots/quizzes by their resolved master paper key
    const childrenByPaperKey = new Map<string, AdminExamSummary[]>();
    const virtualMasters = new Map<
      string,
      {
        paperKey: string;
        testCode: string;
        title: string;
        subject: string;
        department: string;
        facultyName: string;
        facultyId: string;
        createdAt: string;
      }
    >();

    for (const slot of slotExams) {
      const matchedMaster =
        (slot.parentPaperId && paperById.get(slot.parentPaperId)) ||
        (slot.parentPaperTestCode &&
          paperByCode.get(slot.parentPaperTestCode.trim().toLowerCase())) ||
        undefined;

      let key: string;
      if (matchedMaster) {
        key = matchedMaster.id;
      } else {
        const fallbackCode = (slot.parentPaperTestCode || slot.testCode || 'UNLINKED').trim();
        key = `virtual:${fallbackCode.toLowerCase()}`;
        if (!virtualMasters.has(key)) {
          virtualMasters.set(key, {
            paperKey: key,
            testCode: slot.parentPaperTestCode || fallbackCode,
            title:
              slot.parentPaperTitle ||
              slot.title.split(' — ')[0]?.trim() ||
              'Master Question Paper',
            subject: slot.subject || 'General',
            department: slot.department || 'General',
            facultyName: slot.createdByName || 'Faculty',
            facultyId: slot.facultyId || 'FAC01',
            createdAt: slot.createdAt,
          });
        }
      }

      const list = childrenByPaperKey.get(key) || [];
      list.push(slot);
      childrenByPaperKey.set(key, list);
    }

    const buildBranchNodeFromExam = (
      targetExam: AdminExamSummary,
      masterExam: AdminExamSummary | undefined,
      kind: 'direct_run' | 'exam_slot' | 'live_quiz'
    ): PaperBranchUsageNode => {
      const totalQs = targetExam.questions.length;
      const randomLimit =
        typeof targetExam.randomQuestionLimit === 'number' &&
        targetExam.randomQuestionLimit >= 1 &&
        targetExam.randomQuestionLimit < totalQs
          ? Math.floor(targetExam.randomQuestionLimit)
          : totalQs;

      const stats = statsByExamId.get(targetExam.id) || {
        totalSubmissions: targetExam.submissionCount || 0,
        eligibleRosterCount: targetExam.allowedStudents?.length || 0,
        averagePct: null,
        highestMarks: null,
        maxMarks: getEffectiveExamTotalMarks(targetExam),
      };

      const questionDiff =
        kind !== 'direct_run' && masterExam
          ? compareMasterAndSlotQuestions(masterExam.questions, targetExam.questions)
          : null;

      const sortTimestamp = parseSortableTimestamp(
        targetExam.examDate,
        targetExam.windowStart,
        targetExam.createdAt
      );

      return {
        id: kind === 'direct_run' ? `direct:${targetExam.id}` : targetExam.id,
        exam: targetExam,
        kind,
        title: targetExam.title,
        slotLabel:
          kind === 'direct_run'
            ? 'Direct Paper Session'
            : targetExam.slotName ||
              (kind === 'live_quiz' ? 'Live Quiz Session' : 'Exam Slot'),
        testCode: targetExam.testCode || 'TIQ',
        status: targetExam.status,
        examDate: targetExam.examDate || targetExam.createdAt.slice(0, 10),
        windowStart: targetExam.windowStart || '09:00',
        windowEnd: targetExam.windowEnd || '11:00',
        createdAt: targetExam.createdAt,
        sortTimestamp,
        questionCount: totalQs,
        servedQuestionCount: randomLimit,
        randomSampled: randomLimit < totalQs,
        totalMarks: getEffectiveExamTotalMarks(targetExam),
        durationMinutes: targetExam.durationMinutes,
        subSheetName: targetExam.subSheetName,
        previousSubSheetName: targetExam.previousSubSheetName,
        subSheetDatabaseMode: targetExam.subSheetDatabaseMode,
        stats,
        questionDiff,
      };
    };

    const lineages: PaperStoryLineage[] = [];

    const buildLineageForMaster = (
      master: AdminExamSummary | undefined,
      virtualMeta?: {
        paperKey: string;
        testCode: string;
        title: string;
        subject: string;
        department: string;
        facultyName: string;
        facultyId: string;
        createdAt: string;
      }
    ): PaperStoryLineage => {
      const paperId = master ? master.id : virtualMeta!.paperKey;
      const children = (childrenByPaperKey.get(paperId) || []).slice();

      const examSlotNodes: PaperBranchUsageNode[] = [];
      const liveQuizNodes: PaperBranchUsageNode[] = [];

      for (const child of children) {
        if (child.sessionMode === 'live_quiz') {
          liveQuizNodes.push(buildBranchNodeFromExam(child, master, 'live_quiz'));
        } else {
          examSlotNodes.push(buildBranchNodeFromExam(child, master, 'exam_slot'));
        }
      }

      // Also check if the master paper itself was created as a standalone live quiz or conducted directly
      let directRunNode: PaperBranchUsageNode | null = null;
      if (master) {
        const masterStats = statsByExamId.get(master.id);
        const masterUsedDirectly =
          (masterStats && masterStats.totalSubmissions > 0) ||
          master.sessionMode === 'live_quiz' ||
          (children.length === 0 && Boolean(master.subSheetName) && master.status === 'open');

        if (master.sessionMode === 'live_quiz') {
          liveQuizNodes.unshift(buildBranchNodeFromExam(master, undefined, 'live_quiz'));
        } else if (masterUsedDirectly) {
          directRunNode = buildBranchNodeFromExam(master, undefined, 'direct_run');
        }
      }

      examSlotNodes.sort((a, b) => a.sortTimestamp - b.sortTimestamp);
      liveQuizNodes.sort((a, b) => a.sortTimestamp - b.sortTimestamp);

      const allBranchNodes: PaperBranchUsageNode[] = [
        ...(directRunNode ? [directRunNode] : []),
        ...examSlotNodes,
        ...liveQuizNodes,
      ].sort((a, b) => a.sortTimestamp - b.sortTimestamp);

      const paperTitle = master?.title || virtualMeta?.title || 'Untitled Paper';
      const paperTestCode = master?.testCode || virtualMeta?.testCode || 'TIQ';
      const createdAt = master?.createdAt || virtualMeta?.createdAt || new Date().toISOString();
      const createdTimestamp = Date.parse(createdAt) || 0;

      // Construct chronological timeline story events
      const timelineEvents: PaperTimelineEvent[] = [];

      timelineEvents.push({
        id: `created:${paperId}`,
        paperId,
        paperTitle,
        paperTestCode,
        eventKind: 'paper_created',
        timestamp: createdTimestamp,
        dateLabel: formatReadableDate(createdAt.slice(0, 10), createdAt),
        timeWindowLabel: new Date(createdAt).toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        title: `Master Paper Authored — ${paperTitle}`,
        subtitle: master
          ? `${master.questions.length} question(s) · ${getEffectiveExamTotalMarks(master)} total marks · ${
              master.questions.filter((q) => q.locked).length
            } locked${master.googleDocName ? ` · Drive Doc: ${master.googleDocName}` : ''}`
          : 'Referenced Master Question Paper from branched sessions',
        testCode: paperTestCode,
        status: master?.status || 'archived',
      });

      for (const node of allBranchNodes) {
        const isQuiz = node.kind === 'live_quiz';
        const isDirect = node.kind === 'direct_run';
        const hasSheetTransition =
          Boolean(node.previousSubSheetName) &&
          Boolean(node.subSheetName) &&
          node.previousSubSheetName!.trim().toLowerCase() !==
            node.subSheetName!.trim().toLowerCase();
        const sheetTransitionNote = hasSheetTransition
          ? node.subSheetDatabaseMode === 'create_new_sheet'
            ? ` · New Sub-Sheet "${node.subSheetName}" (previous "${node.previousSubSheetName}" preserved)`
            : ` · Sub-Sheet renamed "${node.previousSubSheetName}" → "${node.subSheetName}"`
          : node.subSheetName
            ? ` · Sheet: ${node.subSheetName}`
            : '';

        timelineEvents.push({
          id: `event:${node.id}`,
          paperId,
          paperTitle,
          paperTestCode,
          eventKind: isQuiz
            ? 'quiz_branched'
            : isDirect
              ? 'direct_exam_run'
              : 'slot_branched',
          timestamp: node.sortTimestamp || createdTimestamp + 1000,
          dateLabel: formatReadableDate(node.examDate, node.createdAt),
          timeWindowLabel:
            node.exam?.timeLockEnabled === false
              ? 'Open Anytime'
              : `${node.windowStart}–${node.windowEnd}`,
          title: isDirect
            ? `Direct Examination Window (${node.testCode})`
            : isQuiz
              ? `Live Quiz Branched: ${node.slotLabel} (${node.testCode})`
              : `Exam Session Slot Branched: ${node.slotLabel} (${node.testCode})`,
          subtitle: `${
            node.randomSampled
              ? `Serving ${node.servedQuestionCount} random of ${node.questionCount} Qs`
              : `${node.questionCount} questions`
          } · ${node.totalMarks} marks · ${node.durationMinutes} min · ${
            node.stats.totalSubmissions
          } submission(s)${
            node.stats.eligibleRosterCount > 0
              ? ` (${node.stats.eligibleRosterCount} registered)`
              : ''
          }${
            node.stats.averagePct !== null ? ` · Avg ${node.stats.averagePct}%` : ''
          }${sheetTransitionNote}`,
          testCode: node.testCode,
          status: node.status,
          branchNode: node,
        });
      }

      timelineEvents.sort((a, b) => a.timestamp - b.timestamp);

      const totalCandidatesAttempted = allBranchNodes.reduce(
        (acc, n) => acc + n.stats.totalSubmissions,
        0
      );

      const nodesWithAvg = allBranchNodes.filter(
        (n) => n.stats.averagePct !== null && n.stats.totalSubmissions > 0
      );
      const overallAveragePct =
        nodesWithAvg.length > 0
          ? Number(
              (
                nodesWithAvg.reduce((acc, n) => acc + (n.stats.averagePct || 0), 0) /
                nodesWithAvg.length
              ).toFixed(1)
            )
          : null;

      const lastActivityTimestamp = Math.max(
        createdTimestamp,
        ...timelineEvents.map((ev) => ev.timestamp)
      );

      const resolvedHeaderPaper = master || children[0];

      return {
        paperId,
        paper: resolvedHeaderPaper,
        testCode: paperTestCode,
        title: paperTitle,
        subject: master?.subject || virtualMeta?.subject || 'General',
        department: master?.department || virtualMeta?.department || 'General',
        facultyName: master?.createdByName || virtualMeta?.facultyName || 'Faculty',
        facultyId: master?.facultyId || virtualMeta?.facultyId || 'FAC01',
        createdAt,
        updatedAt: master?.updatedAt || createdAt,
        examDate: master?.examDate || createdAt.slice(0, 10),
        windowStart: master?.windowStart || '09:00',
        windowEnd: master?.windowEnd || '11:00',
        status: master?.status || 'archived',
        questionCount: master?.questions.length || examSlotNodes[0]?.questionCount || 0,
        lockedQuestionCount: master
          ? master.questions.filter((q) => Boolean(q.locked)).length
          : 0,
        totalMarks: master ? getEffectiveExamTotalMarks(master) : examSlotNodes[0]?.totalMarks || 0,
        durationMinutes: master?.durationMinutes || examSlotNodes[0]?.durationMinutes || 30,
        googleDocName: master?.googleDocName,
        googleDocId: master?.googleDocId,
        subSheetName: master?.subSheetName,
        directRunNode,
        examSlotNodes,
        liveQuizNodes,
        allBranchNodes,
        timelineEvents,
        totalRunsCount: examSlotNodes.length + liveQuizNodes.length + (directRunNode ? 1 : 0),
        totalCandidatesAttempted,
        overallAveragePct,
        lastActivityTimestamp,
      };
    };

    for (const master of masterPapers) {
      lineages.push(buildLineageForMaster(master));
    }

    for (const vMeta of virtualMasters.values()) {
      lineages.push(buildLineageForMaster(undefined, vMeta));
    }

    // Also include remote-only Master Papers from Logbook that aren't in local exams yet
    const existingCodes = new Set(
      lineages.map((l) => l.testCode.trim().toLowerCase()).filter(Boolean)
    );
    for (const entry of logbookEntries) {
      const code = (entry.testCode || '').trim().toLowerCase();
      if (!code || existingCodes.has(code)) continue;
      if (entry.paperRole === 'slot') continue;
      existingCodes.add(code);

      const createdTs = parseSortableTimestamp(entry.examDate, undefined, entry.createdDate);
      const remotePaperId = `logbook:${entry.testCode}`;
      lineages.push({
        paperId: remotePaperId,
        testCode: entry.testCode,
        title: entry.examName,
        subject: 'Cloud Logbook Paper',
        department: 'Cloud Synced',
        facultyName: entry.facultyName || 'Faculty',
        facultyId: entry.facultyId || 'FAC01',
        createdAt: entry.createdDate || entry.examDate || new Date().toISOString(),
        updatedAt: entry.createdDate || entry.examDate || new Date().toISOString(),
        examDate: entry.examDate || '',
        windowStart: (entry.scheduleWindow || '').split(/[-–]/)[0]?.trim() || '09:00',
        windowEnd: (entry.scheduleWindow || '').split(/[-–]/)[1]?.trim() || '11:00',
        status: 'archived',
        questionCount: 0,
        lockedQuestionCount: 0,
        totalMarks: entry.totalMarks || 0,
        durationMinutes: 60,
        googleDocName: entry.googleDocName,
        googleDocId: entry.googleDocId,
        subSheetName: entry.resultTabName,
        directRunNode: null,
        examSlotNodes: [],
        liveQuizNodes: [],
        allBranchNodes: [],
        timelineEvents: [
          {
            id: `logbook-created:${entry.testCode}`,
            paperId: remotePaperId,
            paperTitle: entry.examName,
            paperTestCode: entry.testCode,
            eventKind: 'paper_created',
            timestamp: createdTs,
            dateLabel: formatReadableDate(entry.examDate, entry.createdDate),
            timeWindowLabel: entry.scheduleWindow || 'Logbook Record',
            title: `Cloud Logbook Paper — ${entry.examName}`,
            subtitle: `${entry.totalMarks} total marks · ${entry.attended}/${entry.eligibleStudents} attended · Result tab: ${entry.resultTabName || 'N/A'}`,
            testCode: entry.testCode,
            status: 'archived',
          },
        ],
        totalRunsCount: entry.attended > 0 ? 1 : 0,
        totalCandidatesAttempted: entry.attended || 0,
        overallAveragePct:
          entry.totalMarks > 0 && entry.averageMark > 0
            ? Number(((entry.averageMark / entry.totalMarks) * 100).toFixed(1))
            : null,
        lastActivityTimestamp: createdTs,
      });
    }

    lineages.sort((a, b) => b.lastActivityTimestamp - a.lastActivityTimestamp);
    return lineages;
  }, [exams, statsByExamId, logbookEntries]);

  // Filter papers by search & usage filter
  const filteredLineages = useMemo(() => {
    return paperLineages.filter((item) => {
      if (usageFilter === 'branched' && item.examSlotNodes.length + item.liveQuizNodes.length === 0) {
        return false;
      }
      if (usageFilter === 'with_sessions' && item.examSlotNodes.length === 0) {
        return false;
      }
      if (usageFilter === 'with_quizzes' && item.liveQuizNodes.length === 0) {
        return false;
      }
      if (
        usageFilter === 'unused' &&
        (item.examSlotNodes.length > 0 ||
          item.liveQuizNodes.length > 0 ||
          item.totalCandidatesAttempted > 0)
      ) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchPaper =
          item.title.toLowerCase().includes(q) ||
          item.testCode.toLowerCase().includes(q) ||
          item.subject.toLowerCase().includes(q) ||
          item.department.toLowerCase().includes(q) ||
          item.facultyName.toLowerCase().includes(q) ||
          (item.googleDocName || '').toLowerCase().includes(q);
        const matchChild = item.allBranchNodes.some(
          (n) =>
            n.title.toLowerCase().includes(q) ||
            n.slotLabel.toLowerCase().includes(q) ||
            n.testCode.toLowerCase().includes(q) ||
            (n.subSheetName || '').toLowerCase().includes(q) ||
            n.examDate.toLowerCase().includes(q)
        );
        return matchPaper || matchChild;
      }

      return true;
    });
  }, [paperLineages, usageFilter, searchQuery]);

  const visibleLineages = useMemo(() => {
    if (!activePaperId) return filteredLineages;
    const found = filteredLineages.filter((l) => l.paperId === activePaperId);
    return found.length > 0 ? found : filteredLineages;
  }, [filteredLineages, activePaperId]);

  // Unified chronological timeline feed across all visible lineages
  const globalTimelineEvents = useMemo(() => {
    const allEvents = visibleLineages.flatMap((l) => l.timelineEvents);
    return allEvents.sort((a, b) => b.timestamp - a.timestamp);
  }, [visibleLineages]);

  // Summary KPIs
  const summaryStats = useMemo(() => {
    const totalPapers = paperLineages.length;
    const papersWithBranches = paperLineages.filter(
      (l) => l.examSlotNodes.length + l.liveQuizNodes.length > 0
    ).length;
    const totalExamSessions = paperLineages.reduce(
      (acc, l) => acc + l.examSlotNodes.length + (l.directRunNode ? 1 : 0),
      0
    );
    const totalLiveQuizzes = paperLineages.reduce((acc, l) => acc + l.liveQuizNodes.length, 0);
    const totalAttempts = paperLineages.reduce(
      (acc, l) => acc + l.totalCandidatesAttempted,
      0
    );
    return {
      totalPapers,
      papersWithBranches,
      totalExamSessions,
      totalLiveQuizzes,
      totalAttempts,
    };
  }, [paperLineages]);

  const handleSyncChildSlotWithMaster = async (slotExamId: string, slotLabel: string) => {
    setSyncingSlotId(slotExamId);
    setSyncFeedback(null);
    try {
      await adminApi.syncSlotFromMaster(slotExamId);
      setSyncFeedback(`Synced "${slotLabel}" question bank with its Master Paper.`);
      onRefreshData();
    } catch (err) {
      setSyncFeedback(
        err instanceof Error ? err.message : 'Unable to sync slot questions from Master Paper.'
      );
    } finally {
      setSyncingSlotId(null);
    }
  };

  const filterCounts = useMemo(
    () => ({
      all: paperLineages.length,
      branched: paperLineages.filter((l) => l.examSlotNodes.length + l.liveQuizNodes.length > 0)
        .length,
      with_sessions: paperLineages.filter((l) => l.examSlotNodes.length > 0).length,
      with_quizzes: paperLineages.filter((l) => l.liveQuizNodes.length > 0).length,
      unused: paperLineages.filter(
        (l) =>
          l.examSlotNodes.length === 0 &&
          l.liveQuizNodes.length === 0 &&
          l.totalCandidatesAttempted === 0
      ).length,
    }),
    [paperLineages]
  );

  return (
    <div className="space-y-5">
      {/* Top Control Shell: Header, View Switcher, 4-Metric Hairline Strip, Filters & Search */}
      <div className="apple-card-static p-5 sm:p-6 space-y-5">
        {/* Title & Primary Workspace Actions */}
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0071E3]/10 text-[#0071E3] shrink-0 mt-0.5">
              <GitBranch className="h-5 w-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#1D1D1F]">
                Paper Story — Branch &amp; Timeline Lineage
              </h2>
              <p className="text-xs text-[#6E6E73] leading-relaxed">
                Trace every Master Question Paper from authoring through Examination Slots, Live
                Quizzes, and candidate outcomes.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
            <div className="inline-flex items-center rounded-xl bg-black/[0.05] p-1 gap-0.5 overflow-x-auto max-w-full">
              {(
                [
                  { id: 'combined', label: 'Story & Topology' },
                  { id: 'branch_tree', label: 'Topology Matrix' },
                  { id: 'timeline_feed', label: 'Timeline Feed' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    viewMode === tab.id
                      ? 'bg-white text-[#1D1D1F] font-semibold shadow-sm'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F] font-medium'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onCreateNewPaper}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                New Paper
              </button>
              {onCreateNewExam && (
                <button
                  type="button"
                  onClick={onCreateNewExam}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0071E3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
                >
                  <Layers className="h-3.5 w-3.5" />
                  New Exam
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Hairline-Divided 4-Column Lineage KPI Strip (No nested boxes) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-black/[0.06] border-y border-black/[0.06]">
          <div className="py-3 pr-4 space-y-1">
            <span className="block text-[11px] font-medium text-[#6E6E73]">
              Master Question Papers
            </span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-bold tabular-nums text-[#1D1D1F]">
                {summaryStats.totalPapers}
              </span>
              <span className="text-xs font-medium text-[#0071E3] tabular-nums">
                {summaryStats.papersWithBranches} multi-branch
              </span>
            </div>
          </div>

          <div className="py-3 lg:px-5 pr-4 space-y-1">
            <span className="block text-[11px] font-medium text-[#6E6E73]">
              Examination Sessions Run
            </span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-bold tabular-nums text-[#0071E3]">
                {summaryStats.totalExamSessions}
              </span>
              <span className="text-xs text-[#6E6E73] tabular-nums">Slots &amp; direct runs</span>
            </div>
          </div>

          <div className="py-3 lg:px-5 pr-4 space-y-1">
            <span className="block text-[11px] font-medium text-[#6E6E73]">
              Branched Live Quizzes
            </span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-bold tabular-nums text-[#D70015]">
                {summaryStats.totalLiveQuizzes}
              </span>
              <span className="text-xs text-[#6E6E73] tabular-nums">Arena quiz branches</span>
            </div>
          </div>

          <div className="py-3 lg:pl-5 space-y-1">
            <span className="block text-[11px] font-medium text-[#6E6E73]">
              Total Candidate Attempts
            </span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-bold tabular-nums text-[#248A3D]">
                {summaryStats.totalAttempts}
              </span>
              <span className="text-xs text-[#6E6E73] tabular-nums">Across all branches</span>
            </div>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="inline-flex items-center rounded-xl bg-black/[0.05] p-1 gap-0.5 overflow-x-auto max-w-full">
            {(
              [
                { id: 'all', label: `All (${filterCounts.all})` },
                { id: 'branched', label: `Branched (${filterCounts.branched})` },
                { id: 'with_sessions', label: `Exam Slots (${filterCounts.with_sessions})` },
                { id: 'with_quizzes', label: `Live Quizzes (${filterCounts.with_quizzes})` },
                { id: 'unused', label: `Drafts (${filterCounts.unused})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setUsageFilter(f.id)}
                className={`rounded-lg px-3 py-1.5 text-xs transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  usageFilter === f.id
                    ? 'bg-white text-[#1D1D1F] font-semibold shadow-sm'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F] font-medium'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 lg:max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, test code, slot, or sheet tab..."
              className="w-full rounded-xl border border-black/[0.1] bg-white pl-10 pr-4 py-2 text-xs text-[#1D1D1F] placeholder:text-[#86868B] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
            />
          </div>
        </div>
      </div>

      {syncFeedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[#248A3D]/25 bg-[#EBF9EE] px-4 py-3 text-xs font-medium text-[#1E6F31]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{syncFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setSyncFeedback(null)}
            className="text-xs font-semibold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {filteredLineages.length === 0 ? (
        <div className="apple-card-static px-6 py-16 text-center space-y-4">
          <p className="font-display text-lg font-semibold text-[#1D1D1F]">
            {paperLineages.length === 0
              ? 'No examination papers created yet'
              : 'No papers match your current branch filter'}
          </p>
          <p className="text-sm text-[#6E6E73] max-w-md mx-auto">
            {paperLineages.length === 0
              ? 'Create a Master Question Paper first, then branch it into multiple scheduled Examination Sessions (Slots) or interactive Live Quizzes.'
              : 'Try switching the filter back to "All" or clearing your search query.'}
          </p>
          {paperLineages.length === 0 && (
            <button
              type="button"
              onClick={onCreateNewPaper}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0071E3] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0077ED] transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create First Master Paper
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[276px_minmax(0,1fr)] gap-5 items-start">
          {/* Left Rail: Flat Hairline-Divided Paper Index */}
          <aside className="apple-card-static p-3.5 space-y-2.5 lg:sticky lg:top-20">
            <div className="flex items-center justify-between gap-2 px-1.5 pb-2 border-b border-black/[0.06]">
              <span className="font-display text-xs font-bold text-[#1D1D1F]">
                Paper Index ({filteredLineages.length})
              </span>
              {activePaperId && (
                <button
                  type="button"
                  onClick={() => setActivePaperId(null)}
                  className="text-xs font-semibold text-[#0071E3] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Show All
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setActivePaperId(null)}
              className={`w-full text-left rounded-xl px-3 py-2.5 transition-colors cursor-pointer ${
                activePaperId === null
                  ? 'bg-[#0071E3] text-white shadow-sm'
                  : 'bg-[#F5F5F7]/80 text-[#1D1D1F] hover:bg-[#EBEBF0]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold truncate">All Papers Story Feed</span>
                <span
                  className={`font-mono text-[11px] font-semibold tabular-nums ${
                    activePaperId === null ? 'text-white/90' : 'text-[#6E6E73]'
                  }`}
                >
                  {filteredLineages.length}
                </span>
              </div>
              <p
                className={`text-[11px] mt-0.5 truncate ${
                  activePaperId === null ? 'text-white/80' : 'text-[#6E6E73]'
                }`}
              >
                Compare all branches &amp; timelines
              </p>
            </button>

            <div className="divide-y divide-black/[0.06] max-h-[640px] overflow-y-auto pr-0.5">
              {filteredLineages.map((lineage) => {
                const isSelected = activePaperId === lineage.paperId;
                const slotCount = lineage.examSlotNodes.length;
                const quizCount = lineage.liveQuizNodes.length;
                return (
                  <button
                    key={lineage.paperId}
                    type="button"
                    onClick={() =>
                      setActivePaperId(isSelected ? null : lineage.paperId)
                    }
                    className={`w-full text-left px-3 py-3 transition-colors cursor-pointer first:pt-2.5 ${
                      isSelected
                        ? 'rounded-xl bg-[#0071E3] text-white my-0.5 shadow-sm'
                        : 'text-[#1D1D1F] hover:bg-black/[0.03] rounded-lg'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-[11px] font-semibold tabular-nums ${
                          isSelected ? 'text-white' : 'text-[#0071E3]'
                        }`}
                      >
                        {lineage.testCode}
                      </span>
                      <span
                        className={`text-[11px] tabular-nums ${
                          isSelected ? 'text-white/85' : 'text-[#6E6E73]'
                        }`}
                      >
                        {formatReadableDate(lineage.examDate, lineage.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs font-semibold truncate mt-0.5">{lineage.title}</p>
                    <div
                      className={`flex flex-wrap items-center gap-1.5 text-[11px] mt-1 tabular-nums ${
                        isSelected ? 'text-white/85' : 'text-[#6E6E73]'
                      }`}
                    >
                      <span>{lineage.questionCount} Qs</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {slotCount} Slot{slotCount === 1 ? '' : 's'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {quizCount} Quiz{quizCount === 1 ? '' : 'zes'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{lineage.totalCandidatesAttempted} Sub(s)</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Main Canvas: Combined Branch + Timeline Story / Branch Matrix / Timeline Feed */}
          <div className="min-w-0 space-y-5">
            {viewMode === 'timeline_feed' ? (
              <div className="apple-card-static p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-3.5">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#1D1D1F]">
                      Chronological Paper &amp; Session Activity Timeline
                    </h3>
                    <p className="text-xs text-[#6E6E73]">
                      Time-ordered history of when each paper was authored and when each branched
                      Examination Slot or Live Quiz was conducted.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#6E6E73] tabular-nums">
                    {globalTimelineEvents.length} event(s)
                  </span>
                </div>

                <div className="relative pl-6 space-y-3.5">
                  <div
                    aria-hidden="true"
                    className="absolute left-2.5 top-2 bottom-2 w-px bg-black/[0.12]"
                  />

                  {globalTimelineEvents.map((ev) => {
                    const isQuiz = ev.eventKind === 'quiz_branched';
                    const isSlot = ev.eventKind === 'slot_branched';
                    const isDirect = ev.eventKind === 'direct_exam_run';
                    const node = ev.branchNode;

                    return (
                      <div
                        key={ev.id}
                        className="relative rounded-xl border border-black/[0.08] bg-white/85 p-4 space-y-2.5"
                      >
                        <div
                          aria-hidden="true"
                          className={`absolute -left-[21px] top-5 h-3 w-3 rounded-full border-2 border-white ${
                            isQuiz
                              ? 'bg-[#D70015]'
                              : isSlot || isDirect
                                ? 'bg-[#0071E3]'
                                : 'bg-[#1D1D1F]'
                          }`}
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E73] tabular-nums">
                            <span className="font-semibold text-[#1D1D1F]">{ev.dateLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span>{ev.timeWindowLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold text-[#0071E3]">
                              {ev.testCode}
                            </span>
                            {ev.eventKind !== 'paper_created' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  Master:{' '}
                                  <strong className="text-[#1D1D1F]">{ev.paperTitle}</strong> (
                                  {ev.paperTestCode})
                                </span>
                              </>
                            )}
                          </div>

                          <span
                            className={`text-xs font-semibold capitalize ${
                              ev.status === 'open'
                                ? 'text-[#248A3D]'
                                : ev.status === 'draft'
                                  ? 'text-[#B25000]'
                                  : 'text-[#6E6E73]'
                            }`}
                          >
                            {ev.status || 'Recorded'}
                          </span>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                          <div className="space-y-0.5 min-w-0">
                            <h4 className="font-display text-sm font-bold text-[#1D1D1F]">
                              {ev.title}
                            </h4>
                            <p className="text-xs text-[#6E6E73] leading-relaxed">{ev.subtitle}</p>
                          </div>

                          {node?.exam && (
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {isQuiz && (
                                <button
                                  type="button"
                                  onClick={() => onOpenLiveQuizLeaderboard(node.exam!.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#D70015]/25 bg-[#FFECEE] px-3 py-1.5 text-xs font-semibold text-[#D70015] hover:bg-[#FFD9DD] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Trophy className="h-3.5 w-3.5" />
                                  Leaderboard
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenEditor(node.exam!.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-black/[0.1] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#EBEBF0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                {isQuiz
                                  ? 'Edit Quiz'
                                  : isSlot || Boolean((node.exam.subSheetName || '').trim())
                                    ? 'Edit Exam'
                                    : 'Edit Paper'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenResults(node.exam!.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#1D1D1F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3A3A3C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <BarChart3 className="h-3.5 w-3.5" />
                                Results
                              </button>
                              {onDeleteExam && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteExam(node.exam!)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#D70015]/25 bg-[#FFECEE] px-2.5 py-1.5 text-xs font-semibold text-[#D70015] hover:bg-[#FFD9DD] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                  title={
                                    isQuiz
                                      ? 'Delete Live Quiz'
                                      : isSlot
                                        ? 'Delete Exam Session'
                                        : 'Delete Paper'
                                  }
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              visibleLineages.map((lineage) => {
                const outOfSyncNodes = lineage.allBranchNodes.filter(
                  (n) => n.questionDiff?.hasChanges
                );
                const examSessionNodes = [
                  ...(lineage.directRunNode ? [lineage.directRunNode] : []),
                  ...lineage.examSlotNodes,
                ];

                return (
                  <section key={lineage.paperId} className="apple-card-static p-5 sm:p-6 space-y-5">
                    {/* 1. MASTER PAPER ROOT HEADER — Full-width layout so title & metadata never crush */}
                    <div className="space-y-4 border-b border-black/[0.06] pb-5">
                      {/* Metadata & Status Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6E6E73]">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#1D1D1F]">
                            <Layers className="h-3.5 w-3.5 text-[#0071E3] shrink-0" />
                            Master Question Paper
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-[#0071E3]">
                            {lineage.testCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{lineage.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span>{lineage.department}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Authored{' '}
                            {formatReadableDate(lineage.createdAt.slice(0, 10), lineage.createdAt)}{' '}
                            by {lineage.facultyName} ({lineage.facultyId})
                          </span>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          {outOfSyncNodes.length > 0 && (
                            <span className="text-xs font-semibold text-[#B25000] tabular-nums">
                              {outOfSyncNodes.length} branch out of sync
                            </span>
                          )}
                          <span
                            className={`text-xs font-semibold capitalize ${
                              lineage.status === 'open'
                                ? 'text-[#248A3D]'
                                : lineage.status === 'draft'
                                  ? 'text-[#B25000]'
                                  : 'text-[#6E6E73]'
                            }`}
                          >
                            {lineage.status}
                          </span>
                        </div>
                      </div>

                      {/* Title & Dedicated Action Toolbar */}
                      <div className="flex flex-col gap-3">
                        <h3 className="font-display text-xl font-bold text-[#1D1D1F] tracking-tight leading-snug">
                          {lineage.title}
                        </h3>

                        {lineage.paper && (
                          <div className="flex flex-wrap items-center gap-2">
                            {onCreateExamFromPaper && (
                              <button
                                type="button"
                                onClick={() => onCreateExamFromPaper(lineage.paper!.id)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Layers className="h-3.5 w-3.5" />
                                Schedule Exam
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenEditor(lineage.paper!.id, true, false)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#0071E3]/25 bg-[#0071E3]/[0.08] px-3.5 py-2 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <GitBranch className="h-3.5 w-3.5" />
                              Branch Exam Slot
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenEditor(lineage.paper!.id, false, true)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D70015]/20 bg-[#FFECEE] px-3.5 py-2 text-xs font-semibold text-[#D70015] hover:bg-[#FFD9DD] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Radio className="h-3.5 w-3.5" />
                              Branch Live Quiz
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenEditor(lineage.paper!.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.1] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5 text-[#6E6E73]" />
                              Edit Master Paper
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenResults(lineage.paper!.id)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D1D1F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3A3A3C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <BarChart3 className="h-3.5 w-3.5" />
                              Master Results
                            </button>
                            {onDeleteExam && (
                              <button
                                type="button"
                                onClick={() => onDeleteExam(lineage.paper!)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D70015]/20 bg-[#FFECEE]/80 px-3.5 py-2 text-xs font-semibold text-[#D70015] hover:bg-[#FFD9DD] transition-colors whitespace-nowrap shrink-0 sm:ml-auto cursor-pointer"
                                title="Delete Master Paper"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete Paper
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Clean 4-Cell Paper Telemetry Strip (Replaces dot-separated stat run-on text) */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-black/[0.06] rounded-xl bg-[#F5F5F7]/75 border border-black/[0.05]">
                        <div className="px-3.5 py-2.5 space-y-0.5">
                          <span className="block text-[11px] font-medium text-[#6E6E73]">
                            Master Question Bank
                          </span>
                          <div className="flex flex-wrap items-baseline gap-x-2 text-xs tabular-nums">
                            <span className="font-semibold text-[#1D1D1F]">
                              {lineage.questionCount} Qs · {lineage.totalMarks} marks
                            </span>
                            {lineage.lockedQuestionCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E6F31]">
                                <Lock className="h-3 w-3" />
                                {lineage.lockedQuestionCount}/{lineage.questionCount} locked
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="px-3.5 py-2.5 space-y-0.5">
                          <span className="block text-[11px] font-medium text-[#6E6E73]">
                            Base Duration
                          </span>
                          <span className="block text-xs font-semibold text-[#1D1D1F] tabular-nums">
                            {lineage.durationMinutes} min schedule window
                          </span>
                        </div>

                        <div className="px-3.5 py-2.5 space-y-0.5">
                          <span className="block text-[11px] font-medium text-[#6E6E73]">
                            Branched Usage
                          </span>
                          <div className="flex flex-wrap items-baseline gap-x-2 text-xs tabular-nums">
                            <span className="font-semibold text-[#0071E3]">
                              {lineage.examSlotNodes.length} Slot
                              {lineage.examSlotNodes.length === 1 ? '' : 's'}
                            </span>
                            <span aria-hidden="true" className="text-[#86868B]">
                              ·
                            </span>
                            <span className="font-semibold text-[#D70015]">
                              {lineage.liveQuizNodes.length} Quiz
                              {lineage.liveQuizNodes.length === 1 ? '' : 'zes'}
                            </span>
                          </div>
                        </div>

                        <div className="px-3.5 py-2.5 space-y-0.5">
                          <span className="block text-[11px] font-medium text-[#6E6E73]">
                            Candidate Outcomes
                          </span>
                          <div className="flex flex-wrap items-baseline gap-x-2 text-xs tabular-nums">
                            <span className="font-semibold text-[#248A3D]">
                              {lineage.totalCandidatesAttempted} attempt
                              {lineage.totalCandidatesAttempted === 1 ? '' : 's'}
                            </span>
                            {lineage.overallAveragePct !== null && (
                              <>
                                <span aria-hidden="true" className="text-[#86868B]">
                                  ·
                                </span>
                                <span className="font-semibold text-[#1D1D1F]">
                                  Avg {lineage.overallAveragePct}%
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 2. BRANCH TOPOLOGY — Full-Width Root Artifacts Strip + Balanced 2-Column Branch Lanes */}
                    <div className="space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
                          <GitMerge className="h-4 w-4 text-[#0071E3]" />
                          <span>Branch Topology — Where This Paper Is Used</span>
                        </div>
                        <span className="text-xs text-[#6E6E73]">
                          Root Paper connected to Examination Sessions &amp; Live Quiz Rooms
                        </span>
                      </div>

                      {/* Full-Width Root Paper Source & Sheet Bar (prevents Doc/Sheet tab truncation) */}
                      <div className="rounded-xl border border-black/[0.07] bg-[#F8FAFC]/85 px-4 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-[#0071E3]">
                              ROOT · {lineage.testCode}
                            </span>
                            <span aria-hidden="true" className="text-[#86868B]">
                              ·
                            </span>
                            <span className="font-display font-bold text-[#1D1D1F]">
                              {lineage.title}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                            {lineage.googleDocName && (
                              <span
                                className="inline-flex items-center gap-1.5 text-[#475569] break-all"
                                title={lineage.googleDocName}
                              >
                                <FileText className="h-3.5 w-3.5 text-[#0071E3] shrink-0" />
                                <span>{lineage.googleDocName}</span>
                              </span>
                            )}
                            {lineage.subSheetName && (
                              <span
                                className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#1E6F31] break-all"
                                title={lineage.subSheetName}
                              >
                                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                                <span>{lineage.subSheetName}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-xs shrink-0 tabular-nums border-t md:border-t-0 md:border-l border-black/[0.06] pt-2 md:pt-0 md:pl-4">
                          <div>
                            <span className="text-[#6E6E73]">Direct: </span>
                            <strong className="text-[#1D1D1F]">
                              {lineage.directRunNode?.stats.totalSubmissions ?? 0}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[#6E6E73]">Slots: </span>
                            <strong className="text-[#0071E3]">
                              {lineage.examSlotNodes.length}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[#6E6E73]">Quizzes: </span>
                            <strong className="text-[#D70015]">
                              {lineage.liveQuizNodes.length}
                            </strong>
                          </div>
                        </div>
                      </div>

                      {/* 2 Balanced 50/50 Branch Lanes */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                        {/* Left Lane: Examination Sessions (Direct Runs & Slots) */}
                        <div className="rounded-xl border border-black/[0.08] bg-white/80 flex flex-col">
                          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-black/[0.06]">
                            <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
                              <GitBranch className="h-3.5 w-3.5 text-[#0071E3]" />
                              <span>Examination Sessions</span>
                            </div>
                            <span className="font-mono text-xs font-bold text-[#0071E3] tabular-nums">
                              {examSessionNodes.length}
                            </span>
                          </div>

                          {examSessionNodes.length === 0 ? (
                            <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 text-center space-y-2.5">
                              <p className="text-xs text-[#6E6E73]">
                                No scheduled examination slot branches yet.
                              </p>
                              {lineage.paper && (
                                <button
                                  type="button"
                                  onClick={() => onOpenEditor(lineage.paper!.id, true, false)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#0071E3]/25 bg-[#0071E3]/[0.07] px-3 py-1.5 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/15 transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  Create Exam Slot
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="divide-y divide-black/[0.06]">
                              {examSessionNodes.map((node) => (
                                <div key={node.id} className="p-4 space-y-2.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <ArrowRight className="h-3.5 w-3.5 text-[#0071E3] shrink-0" />
                                      <span className="text-xs font-bold text-[#1D1D1F] leading-snug">
                                        {node.slotLabel}
                                      </span>
                                    </div>
                                    <span className="font-mono text-[11px] font-semibold text-[#0071E3] shrink-0">
                                      {node.testCode}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6E6E73] tabular-nums">
                                    <span className="inline-flex items-center gap-1 text-[#1D1D1F] font-medium">
                                      <CalendarClock className="h-3.5 w-3.5 text-[#6E6E73]" />
                                      {formatReadableDate(node.examDate, node.createdAt)}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {node.exam?.timeLockEnabled === false
                                        ? 'Open Anytime'
                                        : `${node.windowStart}–${node.windowEnd}`}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {node.randomSampled
                                        ? `${node.servedQuestionCount}/${node.questionCount} random Qs`
                                        : `${node.questionCount} Qs`}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                                    <span className="text-[#1D1D1F] font-medium">
                                      {node.stats.totalSubmissions} attended
                                      {node.stats.eligibleRosterCount > 0
                                        ? ` / ${node.stats.eligibleRosterCount} roster`
                                        : ''}
                                      {node.stats.averagePct !== null
                                        ? ` · Avg ${node.stats.averagePct}%`
                                        : ''}
                                    </span>
                                    {node.questionDiff && (
                                      <span
                                        className={`font-semibold ${
                                          node.questionDiff.hasChanges
                                            ? 'text-[#B25000]'
                                            : 'text-[#1E6F31]'
                                        }`}
                                      >
                                        {node.questionDiff.hasChanges
                                          ? `Diff: ${node.questionDiff.summaryText}`
                                          : 'Synced'}
                                      </span>
                                    )}
                                  </div>

                                  {node.subSheetName && (
                                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#1E6F31]">
                                      <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                                      <span className="font-mono break-all" title={node.subSheetName}>
                                        {node.subSheetName}
                                      </span>
                                      {node.previousSubSheetName &&
                                        node.previousSubSheetName.trim().toLowerCase() !==
                                          node.subSheetName.trim().toLowerCase() && (
                                          <span className="text-[11px] font-semibold text-[#0071E3]">
                                            (
                                            {node.subSheetDatabaseMode === 'create_new_sheet'
                                              ? `New DB · Prev: ${node.previousSubSheetName}`
                                              : `Renamed from ${node.previousSubSheetName}`}
                                            )
                                          </span>
                                        )}
                                    </div>
                                  )}

                                  {node.exam && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                                      <button
                                        type="button"
                                        onClick={() => onOpenEditor(node.exam!.id)}
                                        className="rounded-lg border border-black/[0.1] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                      >
                                        {node.kind === 'direct_run' ? 'Edit Paper' : 'Edit Exam'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onOpenResults(node.exam!.id)}
                                        className="rounded-lg border border-black/[0.1] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0071E3] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                      >
                                        Results
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onOpenAnalyticsDashboard(node.exam!.id)}
                                        className="rounded-lg border border-black/[0.1] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                      >
                                        Analytics
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onDownloadOfflineHtml(node.exam!)}
                                        className="rounded-lg border border-black/[0.1] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1E6F31] hover:bg-[#EBF9EE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                      >
                                        HTML
                                      </button>
                                      {node.questionDiff?.hasChanges &&
                                        node.kind === 'exam_slot' && (
                                          <button
                                            type="button"
                                            disabled={syncingSlotId === node.exam.id}
                                            onClick={() =>
                                              void handleSyncChildSlotWithMaster(
                                                node.exam!.id,
                                                node.slotLabel
                                              )
                                            }
                                            className="inline-flex items-center gap-1 rounded-lg bg-[#FEF7E0] border border-[#B06000]/30 px-2.5 py-1.5 text-[11px] font-semibold text-[#B06000] hover:bg-[#FDEFC3] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                                          >
                                            <RefreshCw
                                              className={`h-3 w-3 ${
                                                syncingSlotId === node.exam.id
                                                  ? 'animate-spin'
                                                  : ''
                                              }`}
                                            />
                                            Sync Master
                                          </button>
                                        )}
                                      {onDeleteExam && (
                                        <button
                                          type="button"
                                          onClick={() => onDeleteExam(node.exam!)}
                                          className="inline-flex items-center gap-1 rounded-lg border border-[#D70015]/20 bg-[#FFECEE]/80 px-2.5 py-1.5 text-[11px] font-semibold text-[#D70015] hover:bg-[#FFD9DD] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                          title={
                                            node.kind === 'direct_run'
                                              ? 'Delete Paper'
                                              : 'Delete Exam Session'
                                          }
                                        >
                                          <Trash2 className="h-3 w-3" />
                                          Delete
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Right Lane: Branched Live Quizzes */}
                        <div className="rounded-xl border border-black/[0.08] bg-white/80 flex flex-col">
                          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-black/[0.06]">
                            <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
                              <Radio className="h-3.5 w-3.5 text-[#D70015]" />
                              <span>Live Quiz Branches</span>
                            </div>
                            <span className="font-mono text-xs font-bold text-[#D70015] tabular-nums">
                              {lineage.liveQuizNodes.length}
                            </span>
                          </div>

                          {lineage.liveQuizNodes.length === 0 ? (
                            <div className="flex-1 flex flex-col items-center justify-center px-4 py-8 text-center space-y-2.5">
                              <p className="text-xs text-[#6E6E73]">
                                No Live Quiz sessions branched from this paper yet.
                              </p>
                              {lineage.paper && (
                                <button
                                  type="button"
                                  onClick={() => onOpenEditor(lineage.paper!.id, false, true)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D70015]/25 bg-[#FFECEE] px-3 py-1.5 text-xs font-semibold text-[#D70015] hover:bg-[#FFD9DD] transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <Radio className="h-3.5 w-3.5" />
                                  Convert to Live Quiz
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="divide-y divide-black/[0.06]">
                              {lineage.liveQuizNodes.map((node) => (
                                <div key={node.id} className="p-4 space-y-2.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <Radio className="h-3.5 w-3.5 text-[#D70015] shrink-0" />
                                      <span className="text-xs font-bold text-[#1D1D1F] leading-snug">
                                        {node.slotLabel}
                                      </span>
                                    </div>
                                    <span className="font-mono text-[11px] font-semibold text-[#D70015] shrink-0">
                                      {node.testCode}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6E6E73] tabular-nums">
                                    <span className="inline-flex items-center gap-1 text-[#1D1D1F] font-medium">
                                      <CalendarClock className="h-3.5 w-3.5 text-[#6E6E73]" />
                                      {formatReadableDate(node.examDate, node.createdAt)}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {node.exam?.timeLockEnabled === false
                                        ? 'Open Anytime'
                                        : `${node.windowStart}–${node.windowEnd}`}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {node.randomSampled
                                        ? `${node.servedQuestionCount}/${node.questionCount} random Qs`
                                        : `${node.questionCount} Qs`}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                                    <span className="text-[#1D1D1F] font-medium">
                                      {node.stats.totalSubmissions} participant(s)
                                      {node.stats.averagePct !== null
                                        ? ` · Avg ${node.stats.averagePct}%`
                                        : ''}
                                    </span>
                                    <span
                                      className={`font-semibold capitalize ${
                                        node.status === 'open'
                                          ? 'text-[#248A3D]'
                                          : 'text-[#6E6E73]'
                                      }`}
                                    >
                                      {node.status}
                                    </span>
                                  </div>

                                  {node.subSheetName && (
                                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#1E6F31]">
                                      <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                                      <span className="font-mono break-all" title={node.subSheetName}>
                                        {node.subSheetName}
                                      </span>
                                      {node.previousSubSheetName &&
                                        node.previousSubSheetName.trim().toLowerCase() !==
                                          node.subSheetName.trim().toLowerCase() && (
                                          <span className="text-[11px] font-semibold text-[#0071E3]">
                                            (
                                            {node.subSheetDatabaseMode === 'create_new_sheet'
                                              ? `New DB · Prev: ${node.previousSubSheetName}`
                                              : `Renamed from ${node.previousSubSheetName}`}
                                            )
                                          </span>
                                        )}
                                    </div>
                                  )}

                                  {node.exam && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                                      <button
                                        type="button"
                                        onClick={() => onOpenLiveQuizLeaderboard(node.exam!.id)}
                                        className="inline-flex items-center gap-1 rounded-lg bg-[#D70015] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#B80012] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                      >
                                        <Trophy className="h-3 w-3" />
                                        Leaderboard
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onOpenEditor(node.exam!.id)}
                                        className="rounded-lg border border-black/[0.1] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                      >
                                        Edit Quiz
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onOpenResults(node.exam!.id)}
                                        className="rounded-lg border border-black/[0.1] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                      >
                                        Results
                                      </button>
                                      {onDeleteExam && (
                                        <button
                                          type="button"
                                          onClick={() => onDeleteExam(node.exam!)}
                                          className="inline-flex items-center gap-1 rounded-lg border border-[#D70015]/20 bg-[#FFECEE]/80 px-2.5 py-1.5 text-[11px] font-semibold text-[#D70015] hover:bg-[#FFD9DD] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                          title="Delete Live Quiz"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                          Delete
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 3. CHRONOLOGICAL STORY TIMELINE FOR THIS PAPER (Shown in Combined Mode) */}
                    {viewMode === 'combined' && (
                      <div className="border-t border-black/[0.06] pt-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
                            <Clock className="h-4 w-4 text-[#0071E3]" />
                            <span>Paper Story Timeline — Chronological Usage Sequence</span>
                          </div>
                          <span className="text-xs text-[#6E6E73] tabular-nums">
                            {lineage.timelineEvents.length} milestone(s) in order
                          </span>
                        </div>

                        <div className="relative pl-6 space-y-2.5">
                          <div
                            aria-hidden="true"
                            className="absolute left-2.5 top-2 bottom-2 w-px bg-black/[0.12]"
                          />

                          {lineage.timelineEvents.map((ev, idx) => {
                            const isQuiz = ev.eventKind === 'quiz_branched';
                            const isSlot = ev.eventKind === 'slot_branched';
                            const isDirect = ev.eventKind === 'direct_exam_run';

                            return (
                              <div
                                key={ev.id}
                                className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-black/[0.07] bg-[#F8FAFC]/80 px-4 py-3"
                              >
                                <div
                                  aria-hidden="true"
                                  className={`absolute -left-[21px] top-4 h-3 w-3 rounded-full border-2 border-white ${
                                    isQuiz
                                      ? 'bg-[#D70015]'
                                      : isSlot || isDirect
                                        ? 'bg-[#0071E3]'
                                        : 'bg-[#1D1D1F]'
                                  }`}
                                />

                                <div className="space-y-0.5 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E73] tabular-nums">
                                    <span className="font-mono text-[11px] font-semibold text-[#1D1D1F]">
                                      #{idx + 1}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-semibold text-[#1D1D1F]">
                                      {ev.dateLabel}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{ev.timeWindowLabel}</span>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={`font-mono font-semibold ${
                                        isQuiz ? 'text-[#D70015]' : 'text-[#0071E3]'
                                      }`}
                                    >
                                      {ev.testCode}
                                    </span>
                                  </div>
                                  <p className="text-xs font-bold text-[#1D1D1F]">{ev.title}</p>
                                  <p className="text-[11px] text-[#6E6E73] leading-relaxed">
                                    {ev.subtitle}
                                  </p>
                                </div>

                                {ev.branchNode?.exam && (
                                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                    {isQuiz ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenLiveQuizLeaderboard(ev.branchNode!.exam!.id)
                                        }
                                        className="inline-flex items-center gap-1 rounded-lg border border-[#D70015]/25 bg-[#FFECEE] px-2.5 py-1.5 text-[11px] font-semibold text-[#D70015] hover:bg-[#FFD9DD] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                      >
                                        <Trophy className="h-3 w-3" />
                                        Leaderboard
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenAnalyticsDashboard(ev.branchNode!.exam!.id)
                                        }
                                        className="inline-flex items-center gap-1 rounded-lg border border-[#0071E3]/25 bg-[#0071E3]/[0.07] px-2.5 py-1.5 text-[11px] font-semibold text-[#0071E3] hover:bg-[#0071E3]/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                      >
                                        <BarChart3 className="h-3 w-3" />
                                        Session Analytics
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => onOpenResults(ev.branchNode!.exam!.id)}
                                      className="inline-flex items-center gap-1 rounded-lg border border-black/[0.1] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                    >
                                      Results
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </section>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

