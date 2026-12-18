import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  Filter,
  Flame,
  GraduationCap,
  HeartPulse,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingDown,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { AdminExamSummary } from '../../../services/api';
import { buildTabHandoffHash, touchAuthSession } from '../../authentication/services/authSession';
import {
  getEffectiveExamTotalMarks,
  getSubmissionAnswerForQuestion,
  isSubmissionCountedAsOfficial,
} from '../../../services/evaluationEngine';
import type { LogbookEntry, Question, Submission } from '../../../types';
import {
  BulletGaugeBar,
  Chart3DBarGroup,
  Chart3DDonut,
  GOOGLE_PALETTE,
  RadarStrengthChart,
  ScatterPlotChart,
  SnakeTrajectoryChart,
  type Bar3DItem,
  type RadarAxisPoint,
  type ScatterPoint,
  type SnakeNode,
} from '../../../shared/components/charts/FuturisticCharts';
import {
  buildCohortStressSummary,
  buildSessionMovementSummary,
  buildSessionQuestionBreakdown,
  buildStudentIntelligenceReport,
  clampPct,
  classifyResponseStatus,
  computeGrade,
  computeLinearForecast,
  formatQuestionTypeLabel,
  GRADE_ORDER,
  resolveEffectivePct,
  round1,
  type CohortStressSummary,
  type DashboardStudentProfile,
  type GradeLetter,
  type IntelligenceInsightItem,
  type QuestionIntelligenceItem,
  type StudentDNADimensions,
} from '../engines/studentIntelligenceEngine';
import { SessionQuestionBreakdownPanel } from './SessionQuestionBreakdownPanel';
import {
  AcademicJourneyTimeline,
  AchievementUniverse,
  ActivityCalendarHeatmap,
  HeroPerformanceGauge,
  MarksWaterfallChart,
  PerformanceConstellation,
  PerformanceDNARadar,
  QuestionBubbleMap,
  SankeyBehaviourFlow,
  SpeedAccuracyQuadrant,
  StressManagementCard,
  StressTransitionWaveform,
  TrajectoryForecastChart,
  useAnimatedNumber,
  type CalendarEntry,
  type ConstellationNode,
  type JourneyPoint,
  type QuadrantPoint,
  type WaterfallStep,
} from '../visuals/StudentIntelVisuals';
import {
  captureChartMap,
  exportOverallAnalyticsPdf,
  exportSessionCohortPdf,
  exportStudentWisePdf,
  type CapturedChart,
} from '../exporters/dashboardPdfExporter';
import {
  createPdfHistoryState,
  getIncludedChartKeysForLevel,
  redoPdfHistory,
  undoPdfHistory,
  type PdfHistoryState,
} from '../exporters/pdfSectionCatalog';
import { PdfExportCustomizerModal } from './PdfExportCustomizerModal';
import type { PdfPreviewPayload } from './PdfDocumentPreview';
import { GoogleIndicatorCard } from '../../../shared/components/common/GoogleIndicatorCard';

export type { DashboardStudentProfile } from '../engines/studentIntelligenceEngine';

interface AnalyticsDashboardSectionProps {
  exams: AdminExamSummary[];
  allSubmissions: Submission[];
  logbookEntries: LogbookEntry[];
  studentProfiles: DashboardStudentProfile[];
  defaultDepartment: string;
  onOpenResults: (examId: string) => void;
  initialLevel?: AnalyticsLevel;
  initialSessionExamId?: string;
  jumpNonce?: number;
  initialStudentJump?: {
    studentKey: string;
    registerNumber?: string;
    name?: string;
    nonce: number;
  } | null;
  initialFilters?: {
    deptFilter?: string;
    subjectFilter?: string;
    questionTypeFilter?: string;
    sessionFilter?: string;
    outcomeFilter?: 'all' | 'passed' | 'at_risk';
    constellationTopic?: string;
    studentQuery?: string;
  };
  isLoadingData?: boolean;
  onUrlStateChange?: (state: {
    level: AnalyticsLevel;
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
  }) => void;
}

type AnalyticsLevel = 'overall' | 'student' | 'session';

const GRADE_COLORS: Record<GradeLetter, string> = {
  'A+': GOOGLE_PALETTE.green,
  A: GOOGLE_PALETTE.blue,
  B: '#1A73E8',
  C: GOOGLE_PALETTE.yellow,
  D: '#F29900',
  F: GOOGLE_PALETTE.red,
};

function heatmapToneLight(pct: number | null): string {
  if (pct === null) return 'bg-slate-100 text-[#94A3B8] border border-black/[0.05]';
  if (pct >= 80) return 'bg-[#E6F4EA] text-[#137333] border border-[#34A853]/35';
  if (pct >= 65) return 'bg-[#E8F0FE] text-[#1967D2] border border-[#4285F4]/35';
  if (pct >= 45) return 'bg-[#FEF7E0] text-[#B06000] border border-[#FBBC05]/45';
  return 'bg-[#FCE8E6] text-[#C5221F] border border-[#EA4335]/35';
}

function getExamDateKey(ex: AdminExamSummary): string {
  return (ex.examDate || ex.createdAt || '').slice(0, 10);
}

function examMatchesQuestionType(ex: AdminExamSummary, qTypeFilter: string): boolean {
  if (qTypeFilter === 'all') return true;
  return ex.questions.some(
    (q) => formatQuestionTypeLabel(q).toLowerCase() === qTypeFilter.toLowerCase()
  );
}

function computeFilteredScoreForSubmission(
  sub: Submission,
  exam: AdminExamSummary | undefined,
  qTypeFilter: string
): { pct: number; marks: number; maxMarks: number } {
  const effectiveExamMarks = exam ? getEffectiveExamTotalMarks(exam) : 0;
  if (!exam || qTypeFilter === 'all' || Object.keys(sub.answers || {}).length === 0) {
    const maxM = sub.maxMarks > 0 ? sub.maxMarks : effectiveExamMarks || 0;
    return {
      pct: resolveEffectivePct(sub, exam),
      marks: Number(sub.totalMarksObtained || 0),
      maxMarks: maxM,
    };
  }
  const matchingQuestions = exam.questions
    .map((q, idx) => ({ q, idx }))
    .filter(
      ({ q }) => formatQuestionTypeLabel(q).toLowerCase() === qTypeFilter.toLowerCase()
    );
  if (matchingQuestions.length === 0) {
    const maxM = sub.maxMarks > 0 ? sub.maxMarks : effectiveExamMarks || 0;
    return {
      pct: resolveEffectivePct(sub, exam),
      marks: Number(sub.totalMarksObtained || 0),
      maxMarks: maxM,
    };
  }
  const answerKeys = Object.keys(sub.answers || {});
  const isSubset = Boolean(
    typeof exam.randomQuestionLimit === 'number' &&
      exam.randomQuestionLimit >= 1 &&
      exam.randomQuestionLimit < exam.questions.length &&
      answerKeys.length < exam.questions.length
  );
  let obtained = 0;
  let maxSum = 0;
  for (const { q, idx } of matchingQuestions) {
    const rec = getSubmissionAnswerForQuestion(sub, q, idx);
    if (isSubset && !rec) continue;
    const maxM = Math.max(0, q.marks || 0);
    maxSum += maxM;
    obtained += Math.max(0, rec?.marksAwarded ?? 0);
  }
  return {
    pct: maxSum > 0 ? clampPct((obtained / maxSum) * 100) : resolveEffectivePct(sub, exam),
    marks: round1(obtained),
    maxMarks: round1(maxSum),
  };
}

function buildCohortQuestionInsights(params: {
  targetExams: AdminExamSummary[];
  targetSubmissions: Submission[];
  questionTypeFilter: string;
}): {
  questionItems: QuestionIntelligenceItem[];
  behaviourCounts: {
    total: number;
    attempted: number;
    skipped: number;
    correct: number;
    partial: number;
    incorrect: number;
    pending: number;
  };
  waterfallSteps: WaterfallStep[];
  quadrantPoints: QuadrantPoint[];
  dna: StudentDNADimensions;
} {
  const { targetExams, targetSubmissions, questionTypeFilter } = params;
  const subsByExam = new Map<string, Submission[]>();
  for (const s of targetSubmissions) {
    const list = subsByExam.get(s.examId) || [];
    list.push(s);
    subsByExam.set(s.examId, list);
  }

  const behaviourCounts = {
    total: 0,
    attempted: 0,
    skipped: 0,
    correct: 0,
    partial: 0,
    incorrect: 0,
    pending: 0,
  };

  const questionItems: QuestionIntelligenceItem[] = [];
  const typeStats = new Map<
    string,
    { label: string; obtainedSum: number; maxSum: number; attempts: number }
  >();

  let probScore = 0;
  let probMax = 0;
  let logicScore = 0;
  let logicMax = 0;
  let conceptScore = 0;
  let conceptMax = 0;
  let totalTimeSec = 0;
  let timedCount = 0;
  let expectedTimeTotal = 0;

  for (const ex of targetExams) {
    const exSubs = (subsByExam.get(ex.id) || []).filter(
      (s) => Object.keys(s.answers || {}).length > 0
    );
    if (exSubs.length === 0) continue;

    let effectiveQuestions: Question[] = ex.questions;
    if (effectiveQuestions.length === 0) {
      const keySet = new Set<string>();
      for (const s of exSubs) {
        for (const k of Object.keys(s.answers || {})) keySet.add(k);
      }
      const sortedKeys = Array.from(keySet).sort((a, b) => {
        const na = Number(a.replace(/\D+/g, '')) || 0;
        const nb = Number(b.replace(/\D+/g, '')) || 0;
        return na - nb || a.localeCompare(b);
      });
      const maxRef = getEffectiveExamTotalMarks(ex) || exSubs[0]?.maxMarks || sortedKeys.length;
      const perQMax =
        sortedKeys.length > 0 && maxRef > 0
          ? Number((maxRef / sortedKeys.length).toFixed(2))
          : 1;
      effectiveQuestions = sortedKeys.map((qKey, i) => {
        let detectedTopic = '';
        for (const s of exSubs) {
          const t = s.answers?.[qKey]?.topic;
          if (t) {
            detectedTopic = t;
            break;
          }
        }
        return {
          id: qKey,
          type: 'single_choice',
          topic: detectedTopic || ex.subject || 'General',
          prompt: `${qKey} (${ex.title})`,
          options: [],
          correctOptionIds: [],
          marks: perQMax,
          negativeMarks: 0,
          order: i + 1,
        };
      });
    }

    const hasRandomLimit = Boolean(
      typeof ex.randomQuestionLimit === 'number' &&
        ex.randomQuestionLimit >= 1 &&
        ex.randomQuestionLimit < effectiveQuestions.length
    );
    const qCount = Math.max(
      1,
      hasRandomLimit ? Math.floor(ex.randomQuestionLimit!) : effectiveQuestions.length
    );
    const expectedSecDefault = Math.max(
      35,
      Math.min(180, Math.round(((ex.durationMinutes || 30) * 60) / qCount))
    );

    effectiveQuestions.forEach((q: Question, idx: number) => {
      const typeLabel = formatQuestionTypeLabel(q);
      if (
        questionTypeFilter !== 'all' &&
        typeLabel.toLowerCase() !== questionTypeFilter.toLowerCase()
      ) {
        return;
      }

      const maxM = Math.max(0, q.marks || 0);
      const expectedSec =
        q.type === 'descriptive'
          ? Math.max(expectedSecDefault, 150)
          : q.type === 'short_answer'
            ? Math.max(expectedSecDefault, 90)
            : expectedSecDefault;

      let qCorrect = 0;
      let qPartial = 0;
      let qIncorrect = 0;
      let qSkipped = 0;
      let qPending = 0;
      let qMarksSum = 0;
      let qTimeSum = 0;
      let qTimedN = 0;
      let qAttempted = 0;
      let servedQSubs = 0;

      for (const sub of exSubs) {
        const rec = getSubmissionAnswerForQuestion(sub, q, idx);
        const subAnswerCount = Object.keys(sub.answers || {}).length;
        const isSubsetSub =
          (hasRandomLimit || sub.source === 'sheet_sync') &&
          subAnswerCount > 0 &&
          subAnswerCount < effectiveQuestions.length;
        if (isSubsetSub && !rec) continue;
        servedQSubs += 1;

        const status = classifyResponseStatus(q, rec);
        const obtained = Math.max(0, rec?.marksAwarded ?? 0);
        const qTime = rec?.timeSpentSeconds || 0;

        behaviourCounts.total += 1;
        if (status === 'skipped') {
          behaviourCounts.skipped += 1;
          qSkipped += 1;
        } else {
          behaviourCounts.attempted += 1;
          qAttempted += 1;
          qMarksSum += obtained;
          if (status === 'correct') {
            behaviourCounts.correct += 1;
            qCorrect += 1;
          } else if (status === 'partial') {
            behaviourCounts.partial += 1;
            qPartial += 1;
          } else if (status === 'pending') {
            behaviourCounts.pending += 1;
            qPending += 1;
          } else {
            behaviourCounts.incorrect += 1;
            qIncorrect += 1;
          }

          const tLow = typeLabel.toLowerCase();
          if (
            q.type === 'multiple_choice' ||
            q.type === 'short_answer' ||
            /numerical|math|calcul|appli|case|code|program|problem/i.test(tLow)
          ) {
            probScore += obtained;
            probMax += maxM;
          }
          if (
            q.type === 'true_false' ||
            q.type === 'single_choice' ||
            /logic|reason|lateral|puzzle|aptitude|analyt/i.test(tLow)
          ) {
            logicScore += obtained;
            logicMax += maxM;
          }
          if (
            q.type === 'descriptive' ||
            q.type === 'short_answer' ||
            /concept|theory|principle|fundamental|explain|understand/i.test(tLow) ||
            Boolean(q.topic)
          ) {
            conceptScore += obtained;
            conceptMax += maxM;
          }
        }

        if (qTime > 0) {
          qTimeSum += qTime;
          qTimedN += 1;
          totalTimeSec += qTime;
          expectedTimeTotal += expectedSec;
          timedCount += 1;
        }
      }

      if (servedQSubs === 0) return;

      const avgMarks = qAttempted > 0 ? round1(qMarksSum / servedQSubs) : 0;
      const avgTime = qTimedN > 0 ? Math.round(qTimeSum / qTimedN) : 0;
      const evaluatedN = qAttempted - qPending;
      const accPct =
        evaluatedN > 0
          ? clampPct(((qCorrect + qPartial * 0.5) / evaluatedN) * 100)
          : maxM > 0 && servedQSubs > 0
            ? clampPct((avgMarks / maxM) * 100)
            : 0;

      const dominantStatus: QuestionIntelligenceItem['status'] =
        qSkipped === servedQSubs
          ? 'skipped'
          : qPending > qCorrect
            ? 'pending'
            : accPct >= 70
              ? 'correct'
              : accPct >= 40
                ? 'partial'
                : 'incorrect';

      questionItems.push({
        id: `${ex.id}-${q.id}`,
        qNum: idx + 1,
        examId: ex.id,
        examTitle: ex.title,
        testCode: ex.testCode || 'TEST',
        topic: typeLabel,
        typeLabel,
        prompt: q.prompt,
        maxMarks: maxM,
        marksObtained: avgMarks,
        accuracyPct: accPct,
        timeSec: avgTime,
        expectedTimeSec: expectedSec,
        status: dominantStatus,
        attemptsCount: qAttempted,
      });

      const ts = typeStats.get(typeLabel) || {
        label: typeLabel,
        obtainedSum: 0,
        maxSum: 0,
        attempts: 0,
      };
      ts.obtainedSum += servedQSubs > 0 ? qMarksSum / servedQSubs : 0;
      ts.maxSum += maxM;
      ts.attempts += qAttempted;
      typeStats.set(typeLabel, ts);
    });
  }

  const examMap = new Map(targetExams.map((e) => [e.id, e]));
  const quadrantPoints: QuadrantPoint[] = targetSubmissions
    .map((sub) => {
      const ex = examMap.get(sub.examId);
      const scored = computeFilteredScoreForSubmission(sub, ex, questionTypeFilter);
      const subAnswerLen = Object.keys(sub.answers || {}).length;
      const qCount = Math.max(
        1,
        ex &&
          typeof ex.randomQuestionLimit === 'number' &&
          ex.randomQuestionLimit >= 1 &&
          ex.randomQuestionLimit < ex.questions.length
          ? Math.floor(ex.randomQuestionLimit)
          : subAnswerLen > 0
            ? subAnswerLen
            : ex?.questions.length || 10
      );
      const secPerQ =
        sub.totalTimeSpentSeconds > 0 ? Math.round(sub.totalTimeSpentSeconds / qCount) : 0;
      return {
        id: `${sub.registerNumber || sub.id}::${sub.examId}`,
        label: sub.studentName,
        subLabel: ex?.testCode || ex?.title || sub.registerNumber,
        timeSec: secPerQ,
        accuracyPct: scored.pct,
        passed: scored.pct >= (ex?.passingPercentage ?? 40),
      };
    })
    .filter((pt) => pt.timeSec > 0);

  const waterfallSteps: WaterfallStep[] = Array.from(typeStats.values())
    .slice(0, 6)
    .map((t) => ({
      label: t.label,
      marks: round1(t.obtainedSum),
      maxMarks: round1(t.maxSum),
    }));

  const evalN = behaviourCounts.attempted - behaviourCounts.pending;
  const meanSubPct =
    targetSubmissions.length > 0
      ? round1(
          targetSubmissions.reduce((s, sub) => {
            const ex = examMap.get(sub.examId);
            return s + computeFilteredScoreForSubmission(sub, ex, questionTypeFilter).pct;
          }, 0) / targetSubmissions.length
        )
      : 0;
  const accScore =
    evalN > 0
      ? clampPct(((behaviourCounts.correct + behaviourCounts.partial * 0.5) / evalN) * 100)
      : meanSubPct;

  let speedScore = clampPct(meanSubPct * 0.8 + 12);
  if (timedCount > 0 && expectedTimeTotal > 0) {
    const ratio = totalTimeSec / expectedTimeTotal;
    speedScore = clampPct((115 - ratio * 42) * 0.65 + accScore * 0.35);
  }

  const pctList = targetSubmissions.map((sub) =>
    computeFilteredScoreForSubmission(sub, examMap.get(sub.examId), questionTypeFilter).pct
  );
  const variance =
    pctList.length > 1
      ? pctList.reduce((acc, p) => acc + Math.pow(p - meanSubPct, 2), 0) / pctList.length
      : 0;
  const stdDev = Math.sqrt(variance);

  const dna: StudentDNADimensions = {
    accuracy: round1(accScore),
    speed: round1(speedScore),
    problemSolving: probMax > 0 ? clampPct((probScore / probMax) * 100) : round1(accScore),
    logicalReasoning: logicMax > 0 ? clampPct((logicScore / logicMax) * 100) : round1(accScore),
    conceptual: conceptMax > 0 ? clampPct((conceptScore / conceptMax) * 100) : round1(accScore),
    consistency: pctList.length > 1 ? clampPct(100 - stdDev * 1.8) : clampPct(68),
  };

  return {
    questionItems,
    behaviourCounts,
    waterfallSteps,
    quadrantPoints,
    dna,
  };
}

const INSIGHT_TONE_CLASSES: Record<IntelligenceInsightItem['tone'], string> = {
  positive: 'border-[#34A853]/30 bg-[#E6F4EA] text-[#137333]',
  warning: 'border-[#FBBC05]/45 bg-[#FEF7E0] text-[#B06000]',
  critical: 'border-[#EA4335]/30 bg-[#FCE8E6] text-[#C5221F]',
  info: 'border-[#4285F4]/30 bg-[#E8F0FE] text-[#1967D2]',
};

function normalizeMatchToken(val?: string): string {
  return (val || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function isUsableMatchToken(token: string): boolean {
  return Boolean(token && token !== '—' && token !== '-' && token !== 'n/a' && token !== 'none');
}

function findStudentByJumpTarget(
  profiles: DashboardStudentProfile[],
  target: { studentKey: string; registerNumber?: string; name?: string }
): DashboardStudentProfile | null {
  const targetKey = normalizeMatchToken(target.studentKey);
  const targetReg = normalizeMatchToken(target.registerNumber);
  const targetName = normalizeMatchToken(target.name);

  if (isUsableMatchToken(targetKey)) {
    const byKey = profiles.find(
      (s) =>
        normalizeMatchToken(s.key) === targetKey ||
        normalizeMatchToken(s.email) === targetKey ||
        normalizeMatchToken(s.registerNumber) === targetKey
    );
    if (byKey) return byKey;
  }

  if (isUsableMatchToken(targetReg)) {
    const byReg = profiles.find(
      (s) =>
        normalizeMatchToken(s.registerNumber) === targetReg ||
        normalizeMatchToken(s.key) === targetReg
    );
    if (byReg) return byReg;
  }

  if (isUsableMatchToken(targetName)) {
    const byName = profiles.find((s) => normalizeMatchToken(s.name) === targetName);
    if (byName) return byName;
  }

  const stripReg = (v: string) => v.replace(/[^a-z0-9]/g, '');
  const cleanTargetReg = isUsableMatchToken(targetReg) ? stripReg(targetReg) : '';
  if (cleanTargetReg) {
    const byCleanReg = profiles.find(
      (s) => stripReg(normalizeMatchToken(s.registerNumber)) === cleanTargetReg
    );
    if (byCleanReg) return byCleanReg;
  }

  if (isUsableMatchToken(targetName)) {
    const byPartialName = profiles.find((s) => {
      const n = normalizeMatchToken(s.name);
      return n.includes(targetName) || targetName.includes(n);
    });
    if (byPartialName) return byPartialName;
  }

  return null;
}

export const AnalyticsDashboardSection: React.FC<AnalyticsDashboardSectionProps> = ({
  exams,
  allSubmissions,
  logbookEntries,
  studentProfiles,
  defaultDepartment,
  onOpenResults,
  initialLevel,
  initialSessionExamId,
  jumpNonce,
  initialStudentJump,
  initialFilters,
  isLoadingData = false,
  onUrlStateChange,
}) => {
  const [level, setLevel] = useState<AnalyticsLevel>(() =>
    initialStudentJump
      ? 'student'
      : initialSessionExamId
        ? 'session'
        : initialLevel || 'overall'
  );
  const [deptFilter, setDeptFilter] = useState<string>(
    () => initialFilters?.deptFilter || 'all'
  );
  const [subjectFilter, setSubjectFilter] = useState<string>(
    () => initialFilters?.subjectFilter || 'all'
  );
  const [questionTypeFilter, setQuestionTypeFilter] = useState<string>(
    () => initialFilters?.questionTypeFilter || 'all'
  );
  const [sessionFilter, setSessionFilter] = useState<string>(
    () => initialFilters?.sessionFilter || 'all'
  );
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'passed' | 'at_risk'>(
    () => initialFilters?.outcomeFilter || 'all'
  );

  const [selectedStudentKey, setSelectedStudentKey] = useState<string>(
    () => initialStudentJump?.studentKey || ''
  );
  const [studentPickerQuery, setStudentPickerQuery] = useState<string>(
    () => initialFilters?.studentQuery || ''
  );
  const [selectedExamId, setSelectedExamId] = useState<string>(initialSessionExamId || '');
  const [showLowestRankPanel, setShowLowestRankPanel] = useState<boolean>(false);
  const [sessionSearchQuery, setSessionSearchQuery] = useState<string>('');
  const [selectedConstellationTopic, setSelectedConstellationTopic] = useState<string>(
    () => initialFilters?.constellationTopic || 'all'
  );
  const [sessionStudentAction, setSessionStudentAction] = useState<{
    sourceId: string;
    studentKey: string;
    name: string;
    registerNumber?: string;
  } | null>(null);

  const [pendingStudentJump, setPendingStudentJump] = useState<{
    studentKey: string;
    registerNumber?: string;
    name?: string;
  } | null>(() =>
    initialStudentJump
      ? {
          studentKey: initialStudentJump.studentKey,
          registerNumber: initialStudentJump.registerNumber,
          name: initialStudentJump.name,
        }
      : null
  );

  const [isExportingPdf, setIsExportingPdf] = useState<AnalyticsLevel | null>(null);
  const [pdfMenuOpen, setPdfMenuOpen] = useState<boolean>(false);
  const [pdfCustomizerTarget, setPdfCustomizerTarget] = useState<AnalyticsLevel | null>(null);
  const [pdfHistories, setPdfHistories] = useState<Record<AnalyticsLevel, PdfHistoryState>>(() => ({
    overall: createPdfHistoryState(),
    student: createPdfHistoryState(),
    session: createPdfHistoryState(),
  }));
  const [pdfPreviewCharts, setPdfPreviewCharts] = useState<Record<string, CapturedChart | null>>({});
  const [capturingPreviewCharts, setCapturingPreviewCharts] = useState<boolean>(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const pdfMenuRef = useRef<HTMLDivElement | null>(null);
  const pdfMenuPortalRef = useRef<HTMLDivElement | null>(null);
  const [pdfMenuCoords, setPdfMenuCoords] = useState<{ top: number; left: number } | null>(null);
  const levelSwitchedAtRef = useRef<number>(Date.now());

  // Deep-link jump from Overview -> Edit / Results -> Session Dashboard
  useEffect(() => {
    if (!initialSessionExamId) return;
    setLevel('session');
    setSelectedExamId(initialSessionExamId);
    setDeptFilter('all');
    setSubjectFilter('all');
    setQuestionTypeFilter('all');
    setSessionFilter('all');
    setOutcomeFilter('all');
    setSessionSearchQuery('');
    setSessionStudentAction(null);
  }, [initialSessionExamId, jumpNonce]);

  // Deep-link jump into Student Wise (e.g. from "Open in New Tab")
  useEffect(() => {
    if (!initialStudentJump) return;
    setLevel('student');
    setPendingStudentJump({
      studentKey: initialStudentJump.studentKey,
      registerNumber: initialStudentJump.registerNumber,
      name: initialStudentJump.name,
    });
  }, [initialStudentJump]);

  useEffect(() => {
    if (!pendingStudentJump) return;
    if (studentProfiles.length === 0) return;

    const matched = findStudentByJumpTarget(studentProfiles, pendingStudentJump);
    if (matched) {
      setSelectedStudentKey(matched.key);
      setPendingStudentJump(null);
    } else if (!isLoadingData) {
      // Data load finished without exact match; clear pending jump only after remote sync stops
      setPendingStudentJump(null);
    }
  }, [pendingStudentJump, studentProfiles, isLoadingData]);

  useEffect(() => {
    if (!sessionStudentAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSessionStudentAction(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sessionStudentAction]);

  const examById = useMemo(() => {
    const map = new Map<string, AdminExamSummary>();
    for (const ex of exams) map.set(ex.id, ex);
    return map;
  }, [exams]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const ex of exams) {
      const d = (ex.department || defaultDepartment || '').trim();
      if (d) set.add(d);
    }
    return Array.from(set).sort();
  }, [exams, defaultDepartment]);

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const ex of exams) {
      if (deptFilter !== 'all' && (ex.department || defaultDepartment) !== deptFilter) continue;
      const s = (ex.subject || 'General').trim();
      if (s) set.add(s);
    }
    return Array.from(set).sort();
  }, [exams, deptFilter, defaultDepartment]);

  const questionTypes = useMemo(() => {
    const set = new Set<string>();
    for (const ex of exams) {
      if (deptFilter !== 'all' && (ex.department || defaultDepartment) !== deptFilter) continue;
      if (subjectFilter !== 'all' && (ex.subject || 'General').trim() !== subjectFilter) continue;
      for (const q of ex.questions) {
        set.add(formatQuestionTypeLabel(q));
      }
      if (ex.questions.length === 0) {
        for (const sub of allSubmissions) {
          if (sub.examId !== ex.id) continue;
          for (const rec of Object.values(sub.answers || {})) {
            if (rec?.topic && rec.topic.trim()) {
              set.add(rec.topic.trim());
            }
          }
        }
      }
    }
    return Array.from(set).sort();
  }, [exams, allSubmissions, deptFilter, subjectFilter, defaultDepartment]);

  const scopedExamsBase = useMemo(() => {
    return exams
      .filter((ex) => {
        if (deptFilter !== 'all' && (ex.department || defaultDepartment) !== deptFilter) {
          return false;
        }
        if (subjectFilter !== 'all' && (ex.subject || 'General').trim() !== subjectFilter) {
          return false;
        }
        if (!examMatchesQuestionType(ex, questionTypeFilter)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => getExamDateKey(a).localeCompare(getExamDateKey(b)));
  }, [exams, deptFilter, subjectFilter, questionTypeFilter, defaultDepartment]);

  const filteredExams = useMemo(() => {
    if (sessionFilter !== 'all') {
      return scopedExamsBase.filter((e) => e.id === sessionFilter);
    }
    return scopedExamsBase;
  }, [scopedExamsBase, sessionFilter]);

  const filteredExamIdSet = useMemo(
    () => new Set(filteredExams.map((e) => e.id)),
    [filteredExams]
  );

  const filteredSubmissions = useMemo(() => {
    return allSubmissions.filter((sub) => {
      const ex = examById.get(sub.examId);
      if (!isSubmissionCountedAsOfficial(sub, ex)) return false;
      if (!filteredExamIdSet.has(sub.examId)) return false;
      const effPct = computeFilteredScoreForSubmission(sub, ex, questionTypeFilter).pct;
      const passed = effPct >= (ex?.passingPercentage ?? 40);
      if (outcomeFilter === 'passed' && !passed) return false;
      if (outcomeFilter === 'at_risk' && passed) return false;
      return true;
    });
  }, [allSubmissions, filteredExamIdSet, examById, outcomeFilter, questionTypeFilter]);

  const filteredStudents = useMemo(() => {
    return studentProfiles.filter((stu) => {
      if (deptFilter !== 'all' && stu.department !== deptFilter) return false;
      if (outcomeFilter === 'passed' && (stu.averagePct === null || stu.averagePct < 40)) {
        return false;
      }
      if (outcomeFilter === 'at_risk' && stu.averagePct !== null && stu.averagePct >= 50) {
        return false;
      }
      return true;
    });
  }, [studentProfiles, deptFilter, outcomeFilter]);

  const activeStudent = useMemo(() => {
    if (pendingStudentJump) {
      const fromJump = findStudentByJumpTarget(studentProfiles, pendingStudentJump);
      if (fromJump) return fromJump;
      if (isLoadingData || studentProfiles.length === 0) return null;
    }
    const selNorm = normalizeMatchToken(selectedStudentKey);
    if (selNorm) {
      const matched = filteredStudents.find(
        (s) => normalizeMatchToken(s.key) === selNorm
      );
      if (matched) return matched;
      const anyMatched = studentProfiles.find(
        (s) => normalizeMatchToken(s.key) === selNorm
      );
      if (anyMatched) return anyMatched;
    }
    const withAttended = filteredStudents.find((s) => s.attendedCount > 0);
    return withAttended || filteredStudents[0] || studentProfiles[0] || null;
  }, [
    pendingStudentJump,
    isLoadingData,
    filteredStudents,
    selectedStudentKey,
    studentProfiles,
  ]);

  const activeSessionExam = useMemo(() => {
    const matched = scopedExamsBase.find((e) => e.id === selectedExamId);
    if (matched) return matched;
    const fallbackAny = exams.find((e) => e.id === selectedExamId);
    if (fallbackAny) return fallbackAny;
    if (sessionFilter !== 'all') {
      const fromFilter = scopedExamsBase.find((e) => e.id === sessionFilter);
      if (fromFilter) return fromFilter;
    }
    const withSubs = [...scopedExamsBase]
      .reverse()
      .find((ex) =>
        allSubmissions.some((s) => s.examId === ex.id && isSubmissionCountedAsOfficial(s, ex))
      );
    return withSubs || scopedExamsBase[scopedExamsBase.length - 1] || exams[0] || null;
  }, [scopedExamsBase, selectedExamId, sessionFilter, allSubmissions, exams]);

  useEffect(() => {
    if (!onUrlStateChange) return;
    const sharedFilters = {
      deptFilter,
      subjectFilter,
      questionTypeFilter,
      sessionFilter,
      outcomeFilter,
      constellationTopic: selectedConstellationTopic,
      studentQuery: studentPickerQuery,
    };
    if (level === 'session') {
      onUrlStateChange({
        level,
        examId: selectedExamId || activeSessionExam?.id || undefined,
        ...sharedFilters,
      });
    } else if (level === 'student') {
      if (pendingStudentJump) {
        onUrlStateChange({
          level,
          studentKey: pendingStudentJump.studentKey || activeStudent?.key || undefined,
          registerNumber: pendingStudentJump.registerNumber || activeStudent?.registerNumber || undefined,
          name: pendingStudentJump.name || activeStudent?.name || undefined,
          ...sharedFilters,
        });
      } else {
        onUrlStateChange({
          level,
          studentKey: activeStudent?.key || selectedStudentKey || undefined,
          registerNumber: activeStudent?.registerNumber || undefined,
          name: activeStudent?.name || undefined,
          ...sharedFilters,
        });
      }
    } else {
      onUrlStateChange({ level, ...sharedFilters });
    }
  }, [
    onUrlStateChange,
    level,
    selectedExamId,
    activeSessionExam,
    selectedStudentKey,
    activeStudent,
    pendingStudentJump,
    deptFilter,
    subjectFilter,
    questionTypeFilter,
    sessionFilter,
    outcomeFilter,
    selectedConstellationTopic,
    studentPickerQuery,
  ]);

  const resolveStudentKeyFromSub = (sub: Submission): string => {
    const reg = sub.registerNumber.trim().toLowerCase();
    const email = (sub.studentEmail || '').trim().toLowerCase();
    const matched = studentProfiles.find(
      (s) =>
        (reg && s.registerNumber.trim().toLowerCase() === reg) ||
        (email && s.email.trim().toLowerCase() === email)
    );
    return matched?.key || reg || email || sub.id;
  };

  const jumpToStudent = (key: string) => {
    setSessionStudentAction(null);
    setPendingStudentJump(null);
    setSelectedStudentKey(key);
    setSelectedConstellationTopic('all');
    setLevel('student');
  };

  const buildStudentNewTabHref = (
    studentKey: string,
    registerNumber?: string,
    name?: string
  ): string => {
    const params = new URLSearchParams();
    params.set('section', 'dashboard');
    params.set('level', 'student');
    if (studentKey) params.set('student', studentKey);
    if (registerNumber) params.set('reg', registerNumber);
    if (name) params.set('name', name);
    if (deptFilter !== 'all') params.set('dept', deptFilter);
    if (subjectFilter !== 'all') params.set('subject', subjectFilter);
    if (questionTypeFilter !== 'all') params.set('qtype', questionTypeFilter);
    if (sessionFilter !== 'all') params.set('session', sessionFilter);
    if (outcomeFilter !== 'all') params.set('outcome', outcomeFilter);
    if (selectedConstellationTopic !== 'all') params.set('topic', selectedConstellationTopic);
    params.set('handoff', '1');
    return `/admin?${params.toString()}${buildTabHandoffHash()}`;
  };

  const toggleSessionStudentAction = (target: {
    sourceId: string;
    studentKey: string;
    name: string;
    registerNumber?: string;
  }) => {
    setSessionStudentAction((prev) =>
      prev && prev.sourceId === target.sourceId ? null : target
    );
  };

  const renderSessionStudentChoiceBar = (
    studentKey: string,
    name: string,
    registerNumber?: string
  ) => (
    <span className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[#4285F4]/30 bg-white px-1.5 py-0.5 shadow-sm">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          jumpToStudent(studentKey);
        }}
        className="inline-flex items-center gap-1 rounded-full bg-[#1967D2] px-2.5 py-0.5 text-[10.5px] font-semibold text-white hover:bg-[#1557B0] transition-colors whitespace-nowrap cursor-pointer"
      >
        <ArrowUpRight className="h-3 w-3 shrink-0" />
        Switch
      </button>
      <a
        href={buildStudentNewTabHref(studentKey, registerNumber, name)}
        target="_blank"
        rel="noopener"
        onMouseDown={(e) => {
          touchAuthSession();
          e.currentTarget.href = buildStudentNewTabHref(studentKey, registerNumber, name);
        }}
        onClick={(e) => {
          e.stopPropagation();
          touchAuthSession();
          e.currentTarget.href = buildStudentNewTabHref(studentKey, registerNumber, name);
          setSessionStudentAction(null);
        }}
        className="inline-flex items-center gap-1 rounded-full border border-[#34A853]/35 bg-[#E6F4EA] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#137333] hover:bg-[#CEEAD6] transition-colors whitespace-nowrap"
      >
        <ExternalLink className="h-3 w-3 shrink-0" />
        New Tab
      </a>
      <button
        type="button"
        aria-label="Close options"
        onClick={(e) => {
          e.stopPropagation();
          setSessionStudentAction(null);
        }}
        className="rounded-full p-0.5 text-[#64748B] hover:bg-black/[0.06] hover:text-[#0F172A] cursor-pointer"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );

  const renderSessionStudentTrigger = (params: {
    sourceId: string;
    studentKey: string;
    name: string;
    registerNumber?: string;
    label?: string;
    className?: string;
  }) => {
    const isActive = sessionStudentAction?.sourceId === params.sourceId;
    return (
      <div className="inline-flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() =>
            toggleSessionStudentAction({
              sourceId: params.sourceId,
              studentKey: params.studentKey,
              name: params.name,
              registerNumber: params.registerNumber,
            })
          }
          className={
            params.className ||
            'inline-flex items-center gap-1 font-semibold text-[#1967D2] hover:underline text-left cursor-pointer'
          }
        >
          <span>{params.label || params.name}</span>
          <ArrowUpRight className="h-3 w-3 shrink-0" />
        </button>
        {isActive &&
          renderSessionStudentChoiceBar(
            params.studentKey,
            params.name,
            params.registerNumber
          )}
      </div>
    );
  };

  const jumpToSession = (examId: string) => {
    setSessionStudentAction(null);
    setSelectedExamId(examId);
    setSessionSearchQuery('');
    setLevel('session');
  };

  /* ==========================================================================
   * LEVEL 1: OVERALL INSTITUTION ANALYTICS
   * ======================================================================== */
  const overallMetrics = useMemo(() => {
    const totalCandidates = filteredStudents.length;
    const totalExams = filteredExams.length;
    const totalAttempts = filteredSubmissions.length;

    let passCount = 0;
    let failCount = 0;
    let pctSum = 0;
    let highestPct = 0;

    const gradeCounts: Record<GradeLetter, number> = {
      'A+': 0,
      A: 0,
      B: 0,
      C: 0,
      D: 0,
      F: 0,
    };

    const scoreBuckets = [
      { label: '0–20%', min: 0, max: 20, count: 0, color: GOOGLE_PALETTE.red },
      { label: '21–40%', min: 20.0001, max: 40, count: 0, color: '#F29900' },
      { label: '41–60%', min: 40.0001, max: 60, count: 0, color: GOOGLE_PALETTE.yellow },
      { label: '61–80%', min: 60.0001, max: 80, count: 0, color: GOOGLE_PALETTE.blue },
      { label: '81–100%', min: 80.0001, max: 100, count: 0, color: GOOGLE_PALETTE.green },
    ];

    for (const sub of filteredSubmissions) {
      const ex = examById.get(sub.examId);
      const pct = computeFilteredScoreForSubmission(sub, ex, questionTypeFilter).pct;
      const passed = pct >= (ex?.passingPercentage ?? 40);
      const grade = computeGrade(pct, ex?.passingPercentage ?? 40);

      if (passed) passCount++;
      else failCount++;

      pctSum += pct;
      if (pct > highestPct) highestPct = pct;
      gradeCounts[grade]++;

      for (const b of scoreBuckets) {
        if (pct >= b.min && pct <= b.max) {
          b.count++;
          break;
        }
      }
    }

    let logbookAttendedOnly = 0;
    for (const ex of filteredExams) {
      const hasSubs = filteredSubmissions.some((s) => s.examId === ex.id);
      if (!hasSubs) {
        const lm = logbookEntries.find(
          (le) =>
            (ex.subSheetName &&
              le.resultTabName.trim().toLowerCase() === ex.subSheetName.trim().toLowerCase()) ||
            (ex.testCode && le.testCode.trim().toLowerCase() === ex.testCode.trim().toLowerCase())
        );
        if (lm && lm.attended > 0) logbookAttendedOnly += lm.attended;
      }
    }

    const avgPct = totalAttempts > 0 ? round1(pctSum / totalAttempts) : 0;
    const passRate = totalAttempts > 0 ? round1((passCount / totalAttempts) * 100) : 0;
    const failRate = totalAttempts > 0 ? round1((failCount / totalAttempts) * 100) : 0;

    const topperAgg = new Map<
      string,
      {
        key: string;
        name: string;
        registerNumber: string;
        department: string;
        pctSum: number;
        count: number;
        bestPct: number;
        bestExamId: string;
        bestExamTitle: string;
        bestTestCode: string;
        passCount: number;
        firstPct: number | null;
        lastPct: number | null;
      }
    >();

    const sortedFilteredSubs = [...filteredSubmissions].sort((a, b) => {
      const da = getExamDateKey(examById.get(a.examId) || ({} as AdminExamSummary));
      const db = getExamDateKey(examById.get(b.examId) || ({} as AdminExamSummary));
      return da.localeCompare(db);
    });

    for (const sub of sortedFilteredSubs) {
      const ex = examById.get(sub.examId);
      if (!ex) continue;
      const key = resolveStudentKeyFromSub(sub);
      const stuProf = studentProfiles.find((s) => s.key === key);
      const pct = computeFilteredScoreForSubmission(sub, ex, questionTypeFilter).pct;
      const passed = pct >= (ex.passingPercentage ?? 40);
      const cur = topperAgg.get(key) || {
        key,
        name: stuProf?.name || sub.studentName,
        registerNumber: stuProf?.registerNumber || sub.registerNumber,
        department: stuProf?.department || ex.department || defaultDepartment || 'General',
        pctSum: 0,
        count: 0,
        bestPct: -1,
        bestExamId: ex.id,
        bestExamTitle: ex.title,
        bestTestCode: ex.testCode || 'TEST',
        passCount: 0,
        firstPct: null,
        lastPct: null,
      };
      cur.pctSum += pct;
      cur.count += 1;
      if (passed) cur.passCount += 1;
      if (pct > cur.bestPct) {
        cur.bestPct = pct;
        cur.bestExamId = ex.id;
        cur.bestExamTitle = ex.title;
        cur.bestTestCode = ex.testCode || 'TEST';
      }
      if (cur.firstPct === null) cur.firstPct = pct;
      cur.lastPct = pct;
      topperAgg.set(key, cur);
    }

    const rankedCohortStudents = Array.from(topperAgg.values())
      .map((r) => {
        const avg = round1(r.pctSum / Math.max(1, r.count));
        const delta =
          r.count >= 2 && r.firstPct !== null && r.lastPct !== null
            ? round1(r.lastPct - r.firstPct)
            : 0;
        const isAtRisk = avg < 50 || delta <= -12;
        return {
          ...r,
          avgPct: avg,
          delta,
          isAtRisk,
        };
      })
      .sort((a, b) => b.avgPct - a.avgPct || b.bestPct - a.bestPct || b.count - a.count);

    const overallToppers = rankedCohortStudents.slice(0, 10);
    const lowPerformers = [...rankedCohortStudents]
      .filter((s) => s.isAtRisk || s.avgPct < 60)
      .sort((a, b) => a.avgPct - b.avgPct)
      .slice(0, 8);

    const subjectMap = new Map<
      string,
      { subject: string; sumPct: number; count: number; pass: number }
    >();
    for (const sub of filteredSubmissions) {
      const ex = examById.get(sub.examId);
      const subj = (ex?.subject || 'General').trim();
      const row = subjectMap.get(subj) || { subject: subj, sumPct: 0, count: 0, pass: 0 };
      const pct = computeFilteredScoreForSubmission(sub, ex, questionTypeFilter).pct;
      row.sumPct += pct;
      row.count += 1;
      if (pct >= (ex?.passingPercentage ?? 40)) row.pass += 1;
      subjectMap.set(subj, row);
    }
    const subjectStats = Array.from(subjectMap.values())
      .map((r) => ({
        subject: r.subject,
        avgPct: r.count > 0 ? round1(r.sumPct / r.count) : 0,
        passRate: r.count > 0 ? round1((r.pass / r.count) * 100) : 0,
        attempts: r.count,
      }))
      .sort((a, b) => b.avgPct - a.avgPct);

    const examSnakeNodes: SnakeNode[] = [];
    const forecastLabels: string[] = [];
    const forecastActuals: number[] = [];
    const calendarMap = new Map<string, { date: string; pctSum: number; count: number; label: string }>();

    let prevExamAvg: number | null = null;
    for (const ex of filteredExams) {
      const exSubs = filteredSubmissions.filter((s) => s.examId === ex.id);
      const lm = logbookEntries.find(
        (le) =>
          (ex.subSheetName &&
            le.resultTabName.trim().toLowerCase() === ex.subSheetName.trim().toLowerCase()) ||
          (ex.testCode && le.testCode.trim().toLowerCase() === ex.testCode.trim().toLowerCase())
      );

      let meanPct = 0;
      let exPassRate = 0;
      let countUsed = exSubs.length;

      if (exSubs.length > 0) {
        meanPct = round1(
          exSubs.reduce(
            (acc, s) => acc + computeFilteredScoreForSubmission(s, ex, questionTypeFilter).pct,
            0
          ) / exSubs.length
        );
        const passedN = exSubs.filter(
          (s) =>
            computeFilteredScoreForSubmission(s, ex, questionTypeFilter).pct >=
            (ex.passingPercentage ?? 40)
        ).length;
        exPassRate = round1((passedN / exSubs.length) * 100);
      } else if (
        lm &&
        lm.attended > 0 &&
        (lm.totalMarks || getEffectiveExamTotalMarks(ex)) > 0 &&
        questionTypeFilter === 'all'
      ) {
        const denom = getEffectiveExamTotalMarks(ex) || lm.totalMarks;
        meanPct = round1((lm.averageMark / denom) * 100);
        countUsed = lm.attended;
      } else {
        continue;
      }

      const delta = prevExamAvg !== null ? round1(meanPct - prevExamAvg) : null;
      prevExamAvg = meanPct;

      const statusColor =
        meanPct >= 75
          ? GOOGLE_PALETTE.green
          : meanPct >= (ex.passingPercentage || 40)
            ? GOOGLE_PALETTE.blue
            : GOOGLE_PALETTE.red;

      const dateStr = getExamDateKey(ex) || '2026-01-01';
      examSnakeNodes.push({
        id: ex.id,
        label: ex.testCode || ex.title,
        subLabel: dateStr,
        scorePct: meanPct,
        primaryMetric: `${meanPct}%`,
        secondaryMetric: `${countUsed} students · ${exPassRate}% pass`,
        statusColor,
        delta,
        detailLine: `${ex.title} (${ex.subject})`,
      });

      forecastLabels.push(ex.testCode || ex.title.slice(0, 10));
      forecastActuals.push(meanPct);

      const calCur = calendarMap.get(dateStr) || {
        date: dateStr,
        pctSum: 0,
        count: 0,
        label: ex.title,
      };
      calCur.pctSum += meanPct * Math.max(1, countUsed);
      calCur.count += Math.max(1, countUsed);
      calendarMap.set(dateStr, calCur);
    }

    const calendarEntries: CalendarEntry[] = Array.from(calendarMap.values()).map((c) => ({
      date: c.date,
      count: c.count,
      avgPct: round1(c.pctSum / Math.max(1, c.count)),
      label: c.label,
    }));

    const forecastResult = computeLinearForecast(forecastActuals);

    const activeExamsWithData = filteredExams
      .filter((ex) => filteredSubmissions.some((s) => s.examId === ex.id))
      .slice(-6);
    const heatmapSubjects = Array.from(
      new Set(activeExamsWithData.map((e) => (e.subject || 'General').trim()))
    );

    const cohortIntel = buildCohortQuestionInsights({
      targetExams: filteredExams,
      targetSubmissions: filteredSubmissions,
      questionTypeFilter,
    });

    const overallDelta =
      forecastActuals.length >= 2
        ? round1(forecastActuals[forecastActuals.length - 1] - forecastActuals[0])
        : 0;
    const latestDelta =
      forecastActuals.length >= 2
        ? round1(
            forecastActuals[forecastActuals.length - 1] -
              forecastActuals[forecastActuals.length - 2]
          )
        : 0;

    const cohortIndex =
      totalAttempts === 0
        ? 0
        : clampPct(
            avgPct * 0.4 +
              cohortIntel.dna.accuracy * 0.25 +
              cohortIntel.dna.speed * 0.15 +
              cohortIntel.dna.consistency * 0.15 +
              Math.max(0, Math.min(10, overallDelta * 0.35))
          );

    const cohortInsights: IntelligenceInsightItem[] = [];
    if (subjectStats.length > 0) {
      cohortInsights.push({
        id: 'coh-best-subj',
        tone: 'positive',
        headline: `Strongest subject cohort: ${subjectStats[0].subject}`,
        detail: `Averaged ${subjectStats[0].avgPct}% with ${subjectStats[0].passRate}% pass rate across ${subjectStats[0].attempts} submission(s).`,
        metric: `${subjectStats[0].avgPct}%`,
      });
      const weakSubj = subjectStats[subjectStats.length - 1];
      if (subjectStats.length > 1 && weakSubj.avgPct < 65) {
        cohortInsights.push({
          id: 'coh-weak-subj',
          tone: 'critical',
          headline: `Revision priority: ${weakSubj.subject}`,
          detail: `Lowest departmental mean at ${weakSubj.avgPct}% (${weakSubj.passRate}% pass rate).`,
          metric: `${weakSubj.avgPct}%`,
        });
      }
    }
    if (overallToppers[0]) {
      cohortInsights.push({
        id: 'coh-topper',
        tone: 'info',
        headline: `Current cohort leader: ${overallToppers[0].name}`,
        detail: `Holding ${overallToppers[0].avgPct}% cumulative average (Peak ${overallToppers[0].bestPct}% in ${overallToppers[0].bestTestCode}).`,
        metric: `#1 · ${overallToppers[0].avgPct}%`,
      });
    }
    if (rankedCohortStudents.filter((s) => s.isAtRisk).length > 0) {
      const riskN = rankedCohortStudents.filter((s) => s.isAtRisk).length;
      cohortInsights.push({
        id: 'coh-risk',
        tone: 'warning',
        headline: `${riskN} student(s) flagged for academic support`,
        detail: 'Scored below 50% cumulative mean or declined by 12+ percentage points.',
        metric: `${riskN} flagged`,
      });
    }

    const cohortStress: CohortStressSummary = buildCohortStressSummary({
      students: filteredStudents,
      exams: filteredExams,
      allSubmissions: filteredSubmissions,
      questionTypeFilter,
    });

    return {
      totalCandidates,
      totalExams,
      totalAttempts,
      logbookAttendedOnly,
      passCount,
      failCount,
      passRate,
      failRate,
      avgPct,
      highestPct,
      atRiskCount: rankedCohortStudents.filter((s) => s.isAtRisk).length,
      gradeCounts,
      scoreBuckets,
      overallToppers,
      lowPerformers,
      subjectStats,
      examSnakeNodes,
      activeExamsWithData,
      heatmapSubjects,
      calendarEntries,
      forecastLabels,
      forecastActuals,
      forecastResult,
      cohortIntel,
      cohortIndex,
      overallDelta,
      latestDelta,
      cohortInsights,
      cohortStress,
    };
  }, [
    filteredStudents,
    filteredExams,
    filteredSubmissions,
    examById,
    logbookEntries,
    defaultDepartment,
    questionTypeFilter,
    studentProfiles,
  ]);

  /* ==========================================================================
   * LEVEL 2: INDIVIDUAL STUDENT INTELLIGENCE ENGINE (GITHUB + LEETCODE PROFILE)
   * ======================================================================== */
  const hasActiveStudentScopeFilters =
    deptFilter !== 'all' ||
    subjectFilter !== 'all' ||
    questionTypeFilter !== 'all' ||
    sessionFilter !== 'all' ||
    outcomeFilter !== 'all';

  const studentFilteredProfile = useMemo<DashboardStudentProfile | null>(() => {
    if (!activeStudent) return null;
    if (!hasActiveStudentScopeFilters) return activeStudent;

    const scopedRecords = activeStudent.testRecords.filter((rec) => {
      if (!filteredExamIdSet.has(rec.examId)) return false;
      if (outcomeFilter !== 'all') {
        if (rec.percentage === null) return false;
        const ex = examById.get(rec.examId);
        const passThresh = ex?.passingPercentage ?? 40;
        const passed = rec.percentage >= passThresh;
        if (outcomeFilter === 'passed' && !passed) return false;
        if (outcomeFilter === 'at_risk' && passed) return false;
      }
      return true;
    });

    const attended = scopedRecords.filter(
      (r) => r.status === 'Confirmed' || r.status === 'Pending Sync' || r.status === 'Attended'
    ).length;
    const pctVals = scopedRecords
      .map((r) => r.percentage)
      .filter((p): p is number => p !== null);
    const avgPct =
      pctVals.length > 0
        ? Math.round((pctVals.reduce((a, b) => a + b, 0) / pctVals.length) * 10) / 10
        : null;

    return {
      ...activeStudent,
      eligibleCount: scopedRecords.length,
      attendedCount: attended,
      notAppearedCount: Math.max(0, scopedRecords.length - attended),
      averagePct: avgPct,
      testRecords: scopedRecords,
    };
  }, [activeStudent, hasActiveStudentScopeFilters, filteredExamIdSet, outcomeFilter, examById]);

  const studentReport = useMemo(() => {
    if (!studentFilteredProfile) return null;
    return buildStudentIntelligenceReport({
      student: studentFilteredProfile,
      exams: hasActiveStudentScopeFilters ? filteredExams : exams,
      allSubmissions: hasActiveStudentScopeFilters ? filteredSubmissions : allSubmissions,
      logbookEntries,
      questionTypeFilter,
    });
  }, [
    studentFilteredProfile,
    hasActiveStudentScopeFilters,
    filteredExams,
    exams,
    filteredSubmissions,
    allSubmissions,
    logbookEntries,
    questionTypeFilter,
  ]);

  const studentVisualPack = useMemo(() => {
    if (!studentFilteredProfile || !studentReport) return null;

    const scopeExams = hasActiveStudentScopeFilters ? filteredExams : exams;
    const scopeSubmissions = hasActiveStudentScopeFilters ? filteredSubmissions : allSubmissions;

    const examClassAvgMap = new Map<string, number>();
    for (const ex of scopeExams) {
      const subs = scopeSubmissions.filter(
        (s) => s.examId === ex.id && isSubmissionCountedAsOfficial(s, ex)
      );
      if (subs.length > 0) {
        const avg = subs.reduce((sum, s) => sum + resolveEffectivePct(s, ex), 0) / subs.length;
        examClassAvgMap.set(ex.id, round1(avg));
      }
    }

    const chronological = [...studentFilteredProfile.testRecords]
      .filter((r) => r.percentage !== null)
      .sort((a, b) => a.examDate.localeCompare(b.examDate));

    const journeyPoints: JourneyPoint[] = chronological.map((r) => ({
      id: r.examId,
      label: r.testCode !== '—' ? r.testCode : r.examTitle,
      date: r.examDate,
      marksPct: r.percentage ?? 0,
      classAvgPct: examClassAvgMap.get(r.examId),
      rank: r.rank,
      totalCandidates: r.totalCandidates,
    }));

    const snakeNodes: SnakeNode[] = chronological.map((rec, idx) => {
      const pct = rec.percentage ?? 0;
      const prevPct = idx > 0 ? (chronological[idx - 1].percentage ?? 0) : null;
      const delta = prevPct !== null ? round1(pct - prevPct) : null;
      const ex = examById.get(rec.examId);
      const statusColor =
        pct >= 75
          ? GOOGLE_PALETTE.green
          : pct >= (ex?.passingPercentage ?? 40)
            ? GOOGLE_PALETTE.blue
            : GOOGLE_PALETTE.red;

      return {
        id: rec.examId,
        label: rec.testCode !== '—' ? rec.testCode : rec.examTitle,
        subLabel: rec.examDate,
        scorePct: pct,
        primaryMetric: `${pct}%`,
        secondaryMetric: rec.rank
          ? `Rank #${rec.rank}/${rec.totalCandidates}`
          : `${rec.marksObtained}/${rec.maxMarks}`,
        statusColor,
        delta,
        detailLine: `${rec.examTitle} · ${rec.marksObtained}/${rec.maxMarks} marks`,
      };
    });

    const compareBars: Bar3DItem[] = chronological.map((rec) => ({
      label: rec.testCode !== '—' ? rec.testCode : rec.examTitle,
      subLabel: rec.examDate,
      values: [
        {
          seriesName: studentFilteredProfile.name.split(' ')[0] || 'Student',
          value: rec.percentage ?? 0,
          color: GOOGLE_PALETTE.blue,
        },
        {
          seriesName: 'Class Avg',
          value: examClassAvgMap.get(rec.examId) ?? 0,
          color: GOOGLE_PALETTE.green,
        },
      ],
    }));

    const gradeCounts: Record<GradeLetter, number> = {
      'A+': 0,
      A: 0,
      B: 0,
      C: 0,
      D: 0,
      F: 0,
    };
    for (const rec of chronological) {
      const ex = examById.get(rec.examId);
      gradeCounts[computeGrade(rec.percentage ?? 0, ex?.passingPercentage ?? 40)]++;
    }

    const topicMap = new Map<string, { label: string; scoreSum: number; count: number }>();
    for (const qi of studentReport.questionItems) {
      const cur = topicMap.get(qi.topic) || { label: qi.topic, scoreSum: 0, count: 0 };
      cur.scoreSum += qi.accuracyPct;
      cur.count += 1;
      topicMap.set(qi.topic, cur);
    }
    const constellationNodes: ConstellationNode[] =
      topicMap.size > 0
        ? Array.from(topicMap.values()).map((t) => ({
            id: t.label,
            label: t.label,
            scorePct: Math.round(t.scoreSum / Math.max(1, t.count)),
            attempts: t.count,
          }))
        : studentFilteredProfile.topicPerformance.map((tp) => ({
            id: tp.topic,
            label: tp.topic,
            scorePct: tp.accuracyPct,
            attempts: tp.attempts,
          }));

    const wfMap = new Map<string, { label: string; marks: number; maxMarks: number }>();
    for (const qi of studentReport.questionItems) {
      const cur = wfMap.get(qi.topic) || { label: qi.topic, marks: 0, maxMarks: 0 };
      cur.marks += qi.marksObtained;
      cur.maxMarks += qi.maxMarks;
      wfMap.set(qi.topic, cur);
    }
    const waterfallSteps: WaterfallStep[] = Array.from(wfMap.values()).slice(0, 6);

    const quadrantPoints: QuadrantPoint[] = studentReport.questionItems
      .filter((q) => q.timeSec > 0)
      .map((q) => ({
        id: q.id,
        label: `Q${q.qNum} (${q.typeLabel})`,
        subLabel: q.testCode,
        timeSec: q.timeSec,
        accuracyPct: q.accuracyPct,
        passed: q.accuracyPct >= 60,
      }));

    const calMap = new Map<string, { date: string; count: number; pctSum: number; label: string }>();
    for (const rec of chronological) {
      const d = (rec.examDate || '').slice(0, 10) || '2026-01-01';
      const cur = calMap.get(d) || { date: d, count: 0, pctSum: 0, label: rec.examTitle };
      cur.count += 1;
      cur.pctSum += rec.percentage ?? 0;
      calMap.set(d, cur);
    }
    const calendarEntries: CalendarEntry[] = Array.from(calMap.values()).map((c) => ({
      date: c.date,
      count: c.count,
      avgPct: round1(c.pctSum / Math.max(1, c.count)),
      label: c.label,
    }));

    return {
      chronological,
      examClassAvgMap,
      journeyPoints,
      snakeNodes,
      compareBars,
      gradeCounts,
      constellationNodes,
      waterfallSteps,
      quadrantPoints,
      calendarEntries,
    };
  }, [
    studentFilteredProfile,
    studentReport,
    hasActiveStudentScopeFilters,
    filteredExams,
    filteredSubmissions,
    exams,
    allSubmissions,
    examById,
  ]);

  /* ==========================================================================
   * LEVEL 3: SESSION / PARTICULAR TEST — FULL COHORT / ENTIRE TEST ANALYTICS
   * ======================================================================== */
  const sessionCohortAnalytics = useMemo(() => {
    if (!activeSessionExam) return null;
    const ex = activeSessionExam;

    const rawSubmitted = allSubmissions
      .filter((s) => s.examId === ex.id && isSubmissionCountedAsOfficial(s, ex))
      .map((s) => {
        const scored = computeFilteredScoreForSubmission(s, ex, questionTypeFilter);
        const passed = scored.pct >= (ex.passingPercentage ?? 40);
        const grade = computeGrade(scored.pct, ex.passingPercentage ?? 40);
        return {
          sub: s,
          studentKey: resolveStudentKeyFromSub(s),
          marks: scored.marks,
          maxMarks: scored.maxMarks || getEffectiveExamTotalMarks(ex) || 100,
          pct: scored.pct,
          passed,
          grade,
          durationMin: round1((s.totalTimeSpentSeconds || 0) / 60),
        };
      })
      .sort((a, b) => b.marks - a.marks || b.pct - a.pct || a.sub.totalTimeSpentSeconds - b.sub.totalTimeSpentSeconds);

    const rankedCandidates = rawSubmitted.map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));

    const top3Ranks = rankedCandidates.slice(0, 3);
    const lowestRankHolders = [...rankedCandidates]
      .reverse()
      .slice(0, Math.min(8, rankedCandidates.length));

    const eligibleCount = ex.allowedStudents?.length || rankedCandidates.length;
    const totalSubCount = rankedCandidates.length;
    const passCount = rankedCandidates.filter((x) => x.passed).length;
    const failCount = totalSubCount - passCount;
    const passRate = totalSubCount > 0 ? round1((passCount / totalSubCount) * 100) : 0;

    const classAvgPct =
      totalSubCount > 0
        ? round1(rankedCandidates.reduce((acc, x) => acc + x.pct, 0) / totalSubCount)
        : 0;
    const classAvgMarks =
      totalSubCount > 0
        ? round1(rankedCandidates.reduce((acc, x) => acc + x.marks, 0) / totalSubCount)
        : 0;
    const highestMarks =
      totalSubCount > 0 ? Math.max(...rankedCandidates.map((x) => x.marks)) : 0;
    const highestPct = totalSubCount > 0 ? Math.max(...rankedCandidates.map((x) => x.pct)) : 0;
    const lowestPct = totalSubCount > 0 ? Math.min(...rankedCandidates.map((x) => x.pct)) : 0;
    const classAvgDurationMin =
      totalSubCount > 0
        ? round1(rankedCandidates.reduce((acc, x) => acc + x.durationMin, 0) / totalSubCount)
        : 0;

    const gradeCounts: Record<GradeLetter, number> = {
      'A+': 0,
      A: 0,
      B: 0,
      C: 0,
      D: 0,
      F: 0,
    };
    const scoreBuckets = [
      { label: '0–20%', min: 0, max: 20, count: 0, color: GOOGLE_PALETTE.red },
      { label: '21–40%', min: 20.0001, max: 40, count: 0, color: '#F29900' },
      { label: '41–60%', min: 40.0001, max: 60, count: 0, color: GOOGLE_PALETTE.yellow },
      { label: '61–80%', min: 60.0001, max: 80, count: 0, color: GOOGLE_PALETTE.blue },
      { label: '81–100%', min: 80.0001, max: 100, count: 0, color: GOOGLE_PALETTE.green },
    ];

    for (const item of rankedCandidates) {
      gradeCounts[item.grade]++;
      for (const b of scoreBuckets) {
        if (item.pct >= b.min && item.pct <= b.max) {
          b.count++;
          break;
        }
      }
    }

    const cohortIntel = buildCohortQuestionInsights({
      targetExams: [ex],
      targetSubmissions: rankedCandidates.map((r) => r.sub),
      questionTypeFilter,
    });

    const cohortQuestionSnakeNodes: SnakeNode[] = cohortIntel.questionItems
      .slice(0, 20)
      .map((qi) => ({
        id: qi.id,
        label: `Q${qi.qNum}`,
        subLabel: qi.typeLabel,
        scorePct: qi.accuracyPct,
        primaryMetric: `${qi.accuracyPct}%`,
        secondaryMetric:
          qi.timeSec > 0 ? `${qi.timeSec}s avg` : `${qi.marksObtained}/${qi.maxMarks} avg`,
        statusColor:
          qi.accuracyPct >= 75
            ? GOOGLE_PALETTE.green
            : qi.accuracyPct >= 45
              ? GOOGLE_PALETTE.blue
              : GOOGLE_PALETTE.red,
        detailLine: qi.prompt.slice(0, 72),
      }));

    const topicAgg = new Map<string, { topic: string; accSum: number; count: number }>();
    for (const qi of cohortIntel.questionItems) {
      const cur = topicAgg.get(qi.topic) || { topic: qi.topic, accSum: 0, count: 0 };
      cur.accSum += qi.accuracyPct;
      cur.count += 1;
      topicAgg.set(qi.topic, cur);
    }
    const topicRadarAxes: RadarAxisPoint[] = Array.from(topicAgg.values()).map((t) => ({
      axis: t.topic,
      studentValue: Math.round(t.accSum / Math.max(1, t.count)),
      benchmarkValue: 75,
    }));

    const cohortSessionIndex =
      totalSubCount === 0
        ? 0
        : clampPct(
            classAvgPct * 0.42 +
              cohortIntel.dna.accuracy * 0.25 +
              cohortIntel.dna.speed * 0.15 +
              cohortIntel.dna.consistency * 0.18
          );

    const sessionInsights: IntelligenceInsightItem[] = [];
    if (cohortIntel.questionItems.length > 0) {
      const sortedQ = [...cohortIntel.questionItems].sort((a, b) => a.accuracyPct - b.accuracyPct);
      const hardest = sortedQ[0];
      const easiest = sortedQ[sortedQ.length - 1];
      sessionInsights.push({
        id: 'sess-hardest',
        tone: 'critical',
        headline: `Most challenging item: Q${hardest.qNum} (${hardest.typeLabel})`,
        detail: `Only ${hardest.accuracyPct}% cohort accuracy${hardest.timeSec > 0 ? ` with ${hardest.timeSec}s avg time` : ''}.`,
        metric: `${hardest.accuracyPct}%`,
      });
      if (sortedQ.length > 1) {
        sessionInsights.push({
          id: 'sess-easiest',
          tone: 'positive',
          headline: `Highest mastery item: Q${easiest.qNum} (${easiest.typeLabel})`,
          detail: `Cohort achieved ${easiest.accuracyPct}% average accuracy across ${easiest.attemptsCount ?? totalSubCount} attempt(s).`,
          metric: `${easiest.accuracyPct}%`,
        });
      }
    }
    if (top3Ranks[0]) {
      sessionInsights.push({
        id: 'sess-topper',
        tone: 'info',
        headline: `Rank #1 in ${ex.testCode || ex.title}: ${top3Ranks[0].sub.studentName}`,
        detail: `Scored ${top3Ranks[0].marks}/${top3Ranks[0].maxMarks} (${top3Ranks[0].pct}%) in ${top3Ranks[0].durationMin} min.`,
        metric: `${top3Ranks[0].pct}%`,
      });
    }
    if (failCount > 0) {
      sessionInsights.push({
        id: 'sess-fail',
        tone: 'warning',
        headline: `${failCount} candidate(s) below ${ex.passingPercentage ?? 40}% pass benchmark`,
        detail: `Overall class pass rate is ${passRate}% with lowest score at ${lowestPct}%.`,
        metric: `${failCount} below pass`,
      });
    }

    const movementSummary = buildSessionMovementSummary({
      exam: ex,
      rankedCandidates,
      questionItems: cohortIntel.questionItems,
      classAvgPct,
      passRate,
      classAvgDurationMin,
      allExams: exams,
      allSubmissions,
      computePctForSub: (sub, targetEx) =>
        computeFilteredScoreForSubmission(sub, targetEx, questionTypeFilter).pct,
    });

    const sessionStressCandidates: DashboardStudentProfile[] = rankedCandidates.map((r) => ({
      key: r.studentKey,
      name: r.sub.studentName,
      registerNumber: r.sub.registerNumber,
      email: r.sub.studentEmail || '',
      phoneNumber: r.sub.studentPhone || '',
      department: ex.department || defaultDepartment || 'General',
      eligibleCount: 1,
      attendedCount: 1,
      notAppearedCount: 0,
      averagePct: r.pct,
      testRecords: [
        {
          examId: ex.id,
          testCode: ex.testCode || 'TEST',
          examTitle: ex.title,
          examDate: getExamDateKey(ex),
          status: 'Confirmed',
          marksObtained: r.marks,
          maxMarks: r.maxMarks,
          percentage: r.pct,
          rank: r.rank,
          totalCandidates: totalSubCount,
        },
      ],
      topicPerformance: [],
    }));

    const sessionStress: CohortStressSummary = buildCohortStressSummary({
      students: sessionStressCandidates,
      exams: [ex],
      allSubmissions: rankedCandidates.map((r) => r.sub),
      questionTypeFilter,
    });

    const effectiveExMarks = getEffectiveExamTotalMarks(ex);
    const questionBreakdown = buildSessionQuestionBreakdown({
      examSubject: ex.subject,
      totalMarks: effectiveExMarks,
      questions: ex.questions,
      submissions: rankedCandidates.map((r) => r.sub),
      randomQuestionLimit: ex.randomQuestionLimit,
      questionTypeFilter,
      resolveStudentKey: resolveStudentKeyFromSub,
    });

    return {
      ex,
      rankedCandidates,
      top3Ranks,
      lowestRankHolders,
      eligibleCount,
      totalSubCount,
      passCount,
      failCount,
      passRate,
      classAvgPct,
      classAvgMarks,
      highestMarks,
      highestPct,
      lowestPct,
      classAvgDurationMin,
      gradeCounts,
      scoreBuckets,
      cohortIntel,
      cohortQuestionSnakeNodes,
      topicRadarAxes,
      cohortSessionIndex,
      sessionInsights,
      movementSummary,
      sessionStress,
      questionBreakdown,
      maxMarks: effectiveExMarks > 0 ? effectiveExMarks : rankedCandidates[0]?.maxMarks || 100,
    };
  }, [activeSessionExam, exams, allSubmissions, questionTypeFilter, studentProfiles, defaultDepartment]);

  const studentSelectList = useMemo(() => {
    const q = studentPickerQuery.trim().toLowerCase();
    const baseList =
      !q && activeStudent && !filteredStudents.some((s) => s.key === activeStudent.key)
        ? [activeStudent, ...filteredStudents]
        : filteredStudents;
    return baseList.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.registerNumber.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q)
    );
  }, [filteredStudents, studentPickerQuery, activeStudent]);

  const filteredSessionTableRows = useMemo(() => {
    if (!sessionCohortAnalytics) return [];
    const q = sessionSearchQuery.trim().toLowerCase();
    return sessionCohortAnalytics.rankedCandidates.filter((row) => {
      if (outcomeFilter === 'passed' && !row.passed) return false;
      if (outcomeFilter === 'at_risk' && row.passed) return false;
      if (!q) return true;
      return (
        row.sub.studentName.toLowerCase().includes(q) ||
        row.sub.registerNumber.toLowerCase().includes(q) ||
        row.grade.toLowerCase().includes(q)
      );
    });
  }, [sessionCohortAnalytics, sessionSearchQuery, outcomeFilter]);

  const animatedOverallPass = useAnimatedNumber(overallMetrics.passRate, 1);
  const animatedOverallAvg = useAnimatedNumber(overallMetrics.avgPct, 1);
  const animatedOverallPeak = useAnimatedNumber(overallMetrics.highestPct, 1);

  const activeFilterLabels = useMemo(() => {
    const list: string[] = [];
    if (deptFilter !== 'all') list.push(`Department: ${deptFilter}`);
    if (subjectFilter !== 'all') list.push(`Subject: ${subjectFilter}`);
    if (questionTypeFilter !== 'all') list.push(`Topic/Type: ${questionTypeFilter}`);
    if (sessionFilter !== 'all') {
      const ex = examById.get(sessionFilter);
      list.push(`Session: ${ex?.testCode || ex?.title || sessionFilter}`);
    }
    if (outcomeFilter !== 'all') {
      list.push(`Outcome: ${outcomeFilter === 'passed' ? 'Passed Only' : 'Needs Support'}`);
    }
    return list;
  }, [deptFilter, subjectFilter, questionTypeFilter, sessionFilter, outcomeFilter, examById]);

  const activePdfPreviewPayload = useMemo<PdfPreviewPayload | null>(() => {
    if (!pdfCustomizerTarget) return null;
    if (pdfCustomizerTarget === 'overall') {
      return {
        level: 'overall',
        data: {
          filters: activeFilterLabels,
          questionTypeFilter,
          subjectsCount: subjects.length,
          questionTypesCount: questionTypes.length,
          computePctForSub: (sub, ex) =>
            computeFilteredScoreForSubmission(sub, ex, questionTypeFilter).pct,
          overallMetrics,
          filteredSubmissions,
        },
      };
    }
    if (pdfCustomizerTarget === 'student') {
      if (!studentFilteredProfile || !studentReport || !studentVisualPack) return null;
      return {
        level: 'student',
        data: {
          filters: activeFilterLabels,
          student: studentFilteredProfile,
          report: studentReport,
          calendarEntries: studentVisualPack.calendarEntries,
          examClassAvgMap: studentVisualPack.examClassAvgMap,
          gradeCounts: studentVisualPack.gradeCounts,
        },
      };
    }
    if (!sessionCohortAnalytics) return null;
    return {
      level: 'session',
      data: {
        filters: activeFilterLabels,
        defaultDepartment,
        questionTypeFilter,
        session: sessionCohortAnalytics,
      },
    };
  }, [
    pdfCustomizerTarget,
    activeFilterLabels,
    questionTypeFilter,
    subjects.length,
    questionTypes.length,
    overallMetrics,
    filteredSubmissions,
    studentFilteredProfile,
    studentReport,
    studentVisualPack,
    sessionCohortAnalytics,
    defaultDepartment,
  ]);

  useEffect(() => {
    if (!pdfCustomizerTarget || level !== pdfCustomizerTarget) return;
    let cancelled = false;
    setCapturingPreviewCharts(true);
    setPdfPreviewCharts({});
    const delayMs = Math.max(180, 780 - (Date.now() - levelSwitchedAtRef.current));
    const timer = window.setTimeout(() => {
      window.requestAnimationFrame(() => {
        if (cancelled) return;
        const keys = getIncludedChartKeysForLevel(pdfCustomizerTarget);
        void captureChartMap(keys)
          .then((captured) => {
            if (!cancelled) {
              setPdfPreviewCharts(captured);
            }
          })
          .finally(() => {
            if (!cancelled) {
              setCapturingPreviewCharts(false);
            }
          });
      });
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pdfCustomizerTarget, level, deptFilter, subjectFilter, questionTypeFilter, sessionFilter, outcomeFilter, selectedStudentKey, selectedExamId]);

  const runPdfExportForLevel = useCallback(
    async (target: AnalyticsLevel, excludedIds: string[] = []) => {
      setPdfNotice(null);
      setIsExportingPdf(target);
      try {
        const elapsedSinceSwitch = Date.now() - levelSwitchedAtRef.current;
        if (elapsedSinceSwitch < 780) {
          await new Promise<void>((resolve) =>
            window.setTimeout(resolve, 780 - elapsedSinceSwitch)
          );
        }

        const cachedCharts =
          Object.keys(pdfPreviewCharts).length > 0 ? pdfPreviewCharts : undefined;

        if (target === 'overall') {
          await exportOverallAnalyticsPdf({
            filters: activeFilterLabels,
            questionTypeFilter,
            subjectsCount: subjects.length,
            questionTypesCount: questionTypes.length,
            computePctForSub: (sub, ex) =>
              computeFilteredScoreForSubmission(sub, ex, questionTypeFilter).pct,
            overallMetrics,
            filteredSubmissions,
            excludedIds,
            preCapturedCharts: cachedCharts,
          });
          setPdfCustomizerTarget(null);
          return;
        }

        if (target === 'student') {
          if (!studentFilteredProfile || !studentReport || !studentVisualPack) {
            setPdfNotice('Select a student with examination data before exporting Student Wise PDF.');
            return;
          }
          await exportStudentWisePdf({
            filters: activeFilterLabels,
            student: studentFilteredProfile,
            report: studentReport,
            calendarEntries: studentVisualPack.calendarEntries,
            examClassAvgMap: studentVisualPack.examClassAvgMap,
            gradeCounts: studentVisualPack.gradeCounts,
            excludedIds,
            preCapturedCharts: cachedCharts,
          });
          setPdfCustomizerTarget(null);
          return;
        }

        if (target === 'session') {
          if (!sessionCohortAnalytics) {
            setPdfNotice('Select an examination session before exporting Session PDF.');
            return;
          }
          await exportSessionCohortPdf({
            filters: activeFilterLabels,
            defaultDepartment,
            questionTypeFilter,
            session: sessionCohortAnalytics,
            excludedIds,
            preCapturedCharts: cachedCharts,
          });
          setPdfCustomizerTarget(null);
        }
      } catch (err) {
        console.error('Dashboard PDF export failed:', err);
        setPdfNotice('Unable to generate PDF. Please try again after charts finish loading.');
      } finally {
        setIsExportingPdf(null);
      }
    },
    [
      activeFilterLabels,
      questionTypeFilter,
      subjects.length,
      questionTypes.length,
      overallMetrics,
      filteredSubmissions,
      studentFilteredProfile,
      studentReport,
      studentVisualPack,
      sessionCohortAnalytics,
      defaultDepartment,
      pdfPreviewCharts,
    ]
  );

  const handleRequestPdfExport = (target: AnalyticsLevel) => {
    setPdfMenuOpen(false);
    setPdfNotice(null);
    if (target === 'student' && (!studentFilteredProfile || !studentReport || !studentVisualPack)) {
      setPdfNotice('No student profile is available for the active filters.');
      return;
    }
    if (target === 'session' && !sessionCohortAnalytics) {
      setPdfNotice('No examination session is available for the active filters.');
      return;
    }
    if (level !== target) {
      levelSwitchedAtRef.current = Date.now();
      setLevel(target);
    }
    setPdfCustomizerTarget(target);
  };

  const updatePdfMenuPosition = useCallback(() => {
    const el = pdfMenuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuWidth = 288; // w-72
    const left = Math.max(12, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12));
    const top = rect.bottom + 6;
    setPdfMenuCoords({ top, left });
  }, []);

  useEffect(() => {
    if (!pdfMenuOpen) return;
    updatePdfMenuPosition();
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !pdfMenuRef.current?.contains(target) &&
        !pdfMenuPortalRef.current?.contains(target)
      ) {
        setPdfMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPdfMenuOpen(false);
    };
    const onReposition = () => updatePdfMenuPosition();
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [pdfMenuOpen, updatePdfMenuPosition]);

  return (
    <div className="space-y-6 text-[#0F172A]">
      {/* =====================================================================
       * TOP EXECUTIVE INTELLIGENCE HEADER & UNIFIED FILTER BAR
       * =================================================================== */}
      <div className="apple-card-static relative z-30 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#4285F4]" />
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#EA4335]" />
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#FBBC05]" />
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#34A853]" />
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F172A] ml-1.5 tracking-tight">
                Academic Intelligence Dashboard
              </h2>
            </div>
            <p className="text-xs text-[#64748B] mt-1">
              Live examination analytics · 3D distribution visuals · Student performance DNA · Cohort telemetry
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
            {/* 3-Level Mode Switcher */}
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[#F1F5F9] p-1 border border-black/[0.06]">
              <button
                type="button"
                onClick={() => setLevel('overall')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                  level === 'overall'
                    ? 'bg-white text-[#1967D2] border border-[#4285F4]/30 shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A] border border-transparent'
                }`}
              >
                <Building2 className="h-3.5 w-3.5 text-[#4285F4]" />
                Overall Analytics
              </button>
              <button
                type="button"
                onClick={() => setLevel('student')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                  level === 'student'
                    ? 'bg-white text-[#137333] border border-[#34A853]/30 shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A] border border-transparent'
                }`}
              >
                <GraduationCap className="h-3.5 w-3.5 text-[#34A853]" />
                Student Wise
              </button>
              <button
                type="button"
                onClick={() => setLevel('session')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                  level === 'session'
                    ? 'bg-white text-[#B06000] border border-[#FBBC05]/45 shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A] border border-transparent'
                }`}
              >
                <Target className="h-3.5 w-3.5 text-[#EA4335]" />
                Session / Particular Test
              </button>
            </div>

            {/* Separate PDF Export Control (Overall / Student Wise / Session) */}
            <div ref={pdfMenuRef} className="relative">
              <div className="inline-flex items-stretch rounded-xl border border-[#4285F4]/35 bg-white shadow-xs overflow-hidden">
                <button
                  type="button"
                  disabled={isExportingPdf !== null}
                  onClick={() => handleRequestPdfExport(level)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1967D2] hover:bg-[#E8F0FE]/70 disabled:opacity-60 transition-colors whitespace-nowrap"
                  title="Download PDF report for the active dashboard view"
                >
                  {isExportingPdf !== null ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4285F4]" />
                  ) : (
                    <FileDown className="h-3.5 w-3.5 text-[#4285F4]" />
                  )}
                  {isExportingPdf === 'overall'
                    ? 'Generating Overall PDF…'
                    : isExportingPdf === 'student'
                      ? 'Generating Student PDF…'
                      : isExportingPdf === 'session'
                        ? 'Generating Session PDF…'
                        : `Export ${
                            level === 'overall'
                              ? 'Overall'
                              : level === 'student'
                                ? 'Student'
                                : 'Session'
                          } PDF`}
                </button>
                <button
                  type="button"
                  disabled={isExportingPdf !== null}
                  onClick={() => setPdfMenuOpen((o) => !o)}
                  aria-label="Choose Dashboard PDF Report"
                  aria-expanded={pdfMenuOpen}
                  className="inline-flex items-center px-2 py-2 border-l border-[#4285F4]/25 text-[#1967D2] hover:bg-[#E8F0FE]/70 disabled:opacity-60 transition-colors"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>

              {pdfMenuOpen &&
                pdfMenuCoords &&
                typeof document !== 'undefined' &&
                createPortal(
                  <div
                    ref={pdfMenuPortalRef}
                    style={{ top: pdfMenuCoords.top, left: pdfMenuCoords.left }}
                    className="fixed w-72 rounded-2xl border border-black/[0.1] bg-white p-1.5 shadow-[0_20px_50px_rgba(15,23,42,0.18)] z-[90]"
                  >
                    <div className="px-2.5 py-1.5 text-[10.5px] font-semibold text-[#64748B] border-b border-black/[0.06] mb-1">
                      Customize &amp; Export PDF Report
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRequestPdfExport('overall')}
                      className="w-full flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-[#E8F0FE]/60 transition-colors"
                    >
                      <Building2 className="h-4 w-4 text-[#4285F4] mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0F172A]">
                          Overall Analytics (.pdf)
                        </p>
                        <p className="text-[10.5px] text-[#64748B] truncate">
                          Institution KPIs, 3D charts, heatmap &amp; toppers
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={!activeStudent}
                      onClick={() => handleRequestPdfExport('student')}
                      className="w-full flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-[#E6F4EA]/70 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                    >
                      <GraduationCap className="h-4 w-4 text-[#34A853] mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0F172A]">
                          Student Wise (.pdf)
                        </p>
                        <p className="text-[10.5px] text-[#64748B] truncate">
                          {activeStudent
                            ? `${activeStudent.name} (${activeStudent.registerNumber})`
                            : 'No student profile selected'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={!sessionCohortAnalytics}
                      onClick={() => handleRequestPdfExport('session')}
                      className="w-full flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-[#FEF7E0]/80 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                    >
                      <Target className="h-4 w-4 text-[#EA4335] mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0F172A]">
                          Session / Particular Test (.pdf)
                        </p>
                        <p className="text-[10.5px] text-[#64748B] truncate">
                          {sessionCohortAnalytics
                            ? `${sessionCohortAnalytics.ex.testCode || 'EXAM'} · ${sessionCohortAnalytics.ex.title}`
                            : 'No test session selected'}
                        </p>
                      </div>
                    </button>
                  </div>,
                  document.body
                )}
            </div>
          </div>
        </div>

        {pdfNotice && (
          <div className="rounded-xl border border-[#FBBC05]/45 bg-[#FEF7E0] px-3.5 py-2 text-xs font-medium text-[#B06000] flex items-center justify-between gap-2">
            <span>{pdfNotice}</span>
            <button
              type="button"
              onClick={() => setPdfNotice(null)}
              className="text-[11px] font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Common Filter Strip */}
        <div className="flex flex-wrap items-center gap-2.5 border-t border-black/[0.06] pt-3.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#64748B] mr-1">
            <Filter className="h-3.5 w-3.5 text-[#4285F4]" />
            Filters:
          </span>

          <select
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setSubjectFilter('all');
              setQuestionTypeFilter('all');
              setSessionFilter('all');
            }}
            aria-label="Filter by Department"
            className="rounded-xl border border-black/[0.1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#4285F4] focus:outline-none"
          >
            <option value="all">All Departments ({departments.length})</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setSessionFilter('all');
            }}
            aria-label="Filter by Subject"
            className="rounded-xl border border-black/[0.1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#4285F4] focus:outline-none"
          >
            <option value="all">All Subjects ({subjects.length})</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={questionTypeFilter}
            onChange={(e) => setQuestionTypeFilter(e.target.value)}
            aria-label="Filter by Question Type or Topic"
            className="rounded-xl border border-black/[0.1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#4285F4] focus:outline-none"
          >
            <option value="all">All Question Types ({questionTypes.length})</option>
            {questionTypes.map((qt) => (
              <option key={qt} value={qt}>
                {qt}
              </option>
            ))}
          </select>

          {level === 'overall' && (
            <select
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value)}
              aria-label="Filter by Session Name"
              className="rounded-xl border border-black/[0.1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#4285F4] focus:outline-none"
            >
              <option value="all">All Sessions ({scopedExamsBase.length})</option>
              {scopedExamsBase.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.testCode ? `${ex.testCode} · ` : ''}
                  {ex.title}
                </option>
              ))}
            </select>
          )}

          {level === 'session' && (
            <select
              value={activeSessionExam?.id || ''}
              onChange={(e) => {
                setSelectedExamId(e.target.value);
                setSessionSearchQuery('');
              }}
              aria-label="Select Examination Session"
              className="rounded-xl border border-[#4285F4]/40 bg-[#E8F0FE] px-3 py-1.5 text-xs font-semibold text-[#1967D2] focus:border-[#4285F4] focus:outline-none"
            >
              {scopedExamsBase.length === 0 ? (
                <option value="">No Matching Tests</option>
              ) : (
                scopedExamsBase.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.testCode ? `${ex.testCode} · ` : ''}
                    {ex.paperRole === 'slot'
                      ? `[Slot: ${ex.slotName || 'Session'}] ${ex.title}`
                      : ex.title}
                  </option>
                ))
              )}
            </select>
          )}

          <select
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value as 'all' | 'passed' | 'at_risk')}
            aria-label="Filter by Result Outcome"
            className="rounded-xl border border-black/[0.1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#4285F4] focus:outline-none"
          >
            <option value="all">All Outcomes</option>
            <option value="passed">Passed Only</option>
            <option value="at_risk">Failed / Needs Support</option>
          </select>

          {(deptFilter !== 'all' ||
            subjectFilter !== 'all' ||
            questionTypeFilter !== 'all' ||
            sessionFilter !== 'all' ||
            outcomeFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setDeptFilter('all');
                setSubjectFilter('all');
                setQuestionTypeFilter('all');
                setSessionFilter('all');
                setOutcomeFilter('all');
              }}
              className="text-[11px] font-semibold text-[#1967D2] hover:underline ml-auto whitespace-nowrap shrink-0"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* =====================================================================
       * LEVEL 1: OVERALL ANALYTICS
       * =================================================================== */}
      {level === 'overall' && (
        <div className="space-y-6">
          {/* 01. Institutional Hero Intelligence Score + Animated KPI Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div data-pdf-chart="overall-hero-gauge" className="xl:col-span-5 apple-card-static p-5 flex items-center">
              <HeroPerformanceGauge
                score={overallMetrics.cohortIndex}
                delta={overallMetrics.latestDelta}
                accuracy={overallMetrics.cohortIntel.dna.accuracy}
                speed={overallMetrics.cohortIntel.dna.speed}
                consistency={overallMetrics.cohortIntel.dna.consistency}
                improvementDelta={overallMetrics.overallDelta}
                subtitle="Institutional Academic Intelligence Index"
              />
            </div>

            <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <GoogleIndicatorCard
                tone="blue"
                compact
                label="Candidates"
                icon={Users}
                value={overallMetrics.totalCandidates}
                subtext={
                  <span className="text-[#1967D2] font-mono font-semibold tabular-nums">
                    {overallMetrics.totalAttempts + overallMetrics.logbookAttendedOnly} recorded attempts
                  </span>
                }
              />

              <GoogleIndicatorCard
                tone="yellow"
                compact
                label="Examinations"
                icon={BookOpen}
                value={overallMetrics.totalExams}
                subtext={
                  <span>
                    {subjects.length} subject(s) · {questionTypes.length} topic(s)
                  </span>
                }
              />

              <GoogleIndicatorCard
                tone="green"
                compact
                label="Overall Pass Rate"
                icon={CheckCircle2}
                valueColorMode="tone"
                value={`${animatedOverallPass.toFixed(1)}%`}
                subtext={
                  <span className="font-mono tabular-nums">
                    {overallMetrics.passCount} passed · {overallMetrics.failCount} failed
                  </span>
                }
              />

              <GoogleIndicatorCard
                tone="blue"
                compact
                label="Cohort Mean Score"
                icon={Target}
                valueColorMode="tone"
                value={`${animatedOverallAvg.toFixed(1)}%`}
                subtext={
                  <span>
                    {questionTypeFilter === 'all' ? 'Across all scripts' : `${questionTypeFilter} subset`}
                  </span>
                }
              />

              <GoogleIndicatorCard
                tone="yellow"
                compact
                label="Peak Performance"
                icon={Trophy}
                valueColorMode="tone"
                value={`${animatedOverallPeak.toFixed(1)}%`}
                subtext="Highest filtered score"
              />

              <GoogleIndicatorCard
                tone="red"
                compact
                label="Needs Support"
                icon={AlertTriangle}
                valueColorMode="tone"
                value={overallMetrics.atRiskCount}
                subtext="Below 50% or declining"
              />
            </div>
          </div>

          {/* Overall Toppers Profiles Leaderboard + Academic Support Watchlist */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 apple-card-static p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-[#FBBC05]" />
                    Overall Toppers Profiles Leaderboard
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Click any student name for full profile intelligence, or click a session to inspect that test
                  </p>
                </div>
                <span className="font-mono text-[11px] font-semibold text-[#1967D2] tabular-nums">
                  {deptFilter === 'all' ? 'All Depts' : deptFilter} ·{' '}
                  {subjectFilter === 'all' ? 'All Subjects' : subjectFilter}
                  {questionTypeFilter !== 'all' ? ` · ${questionTypeFilter}` : ''}
                </span>
              </div>

              {overallMetrics.overallToppers.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#64748B]">
                  No graded submissions match the active Department / Subject / Question Type filters yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-black/[0.08] text-[#64748B] font-medium">
                        <th className="py-2 pr-3">Rank</th>
                        <th className="py-2 pr-3">Student</th>
                        <th className="py-2 pr-3">Department</th>
                        <th className="py-2 pr-3">Peak Session</th>
                        <th className="py-2 pr-3 text-right">Sessions</th>
                        <th className="py-2 pr-3 text-right">Best</th>
                        <th className="py-2 text-right">Avg %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06]">
                      {overallMetrics.overallToppers.map((stu, idx) => (
                        <tr key={stu.key} className="hover:bg-[#F8FAFC] transition-colors">
                          <td className="py-2.5 pr-3 font-mono font-bold tabular-nums">
                            <span
                              className={
                                idx === 0
                                  ? 'text-[#B06000]'
                                  : idx === 1
                                    ? 'text-[#1967D2]'
                                    : idx === 2
                                      ? 'text-[#137333]'
                                      : 'text-[#64748B]'
                              }
                            >
                              #{idx + 1}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3">
                            <button
                              type="button"
                              onClick={() => jumpToStudent(stu.key)}
                              className="text-left group"
                            >
                              <p className="font-semibold text-[#0F172A] group-hover:text-[#1967D2] transition-colors">
                                {stu.name}
                              </p>
                              <p className="font-mono text-[10px] text-[#64748B]">
                                {stu.registerNumber}
                              </p>
                            </button>
                          </td>
                          <td className="py-2.5 pr-3 text-[#475569]">{stu.department}</td>
                          <td className="py-2.5 pr-3">
                            <button
                              type="button"
                              onClick={() => jumpToSession(stu.bestExamId)}
                              className="inline-flex items-center gap-1 font-semibold text-[#1967D2] hover:underline text-left"
                              title={`Inspect ${stu.bestExamTitle} keeping active filters`}
                            >
                              {stu.bestTestCode !== 'TEST' ? `${stu.bestTestCode} · ` : ''}
                              {stu.bestExamTitle.length > 22
                                ? `${stu.bestExamTitle.slice(0, 21)}…`
                                : stu.bestExamTitle}
                              <ArrowUpRight className="h-3 w-3 shrink-0" />
                            </button>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-[#475569] tabular-nums">
                            {stu.count}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold text-[#137333] tabular-nums">
                            {stu.bestPct}%
                          </td>
                          <td className="py-2.5 text-right font-mono font-bold text-[#0F172A] tabular-nums">
                            {stu.avgPct}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Needs Support & AI Insights Feed */}
            <div className="lg:col-span-4 space-y-5">
              <div className="apple-card-static p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-[#0F172A] flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#4285F4]" />
                    Cohort Insight Feed
                  </h3>
                </div>
                <div className="space-y-2.5">
                  {overallMetrics.cohortInsights.length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      Insights will appear automatically once examination attempts sync.
                    </p>
                  ) : (
                    overallMetrics.cohortInsights.map((ins) => (
                      <div
                        key={ins.id}
                        className={`rounded-xl border p-3 text-xs space-y-1 ${INSIGHT_TONE_CLASSES[ins.tone]}`}
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold">
                          <span>{ins.headline}</span>
                          {ins.metric && (
                            <span className="font-mono text-[11px] tabular-nums shrink-0">
                              {ins.metric}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] opacity-90 leading-snug">{ins.detail}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="apple-card-static p-5 space-y-3">
                <h3 className="font-display text-sm font-bold text-[#0F172A] flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-[#EA4335]" />
                  Academic Support Watchlist
                </h3>
                {overallMetrics.lowPerformers.length === 0 ? (
                  <p className="text-xs text-[#64748B] py-2">
                    No students are currently flagged under the active filters.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {overallMetrics.lowPerformers.map((stu) => (
                      <button
                        key={stu.key}
                        type="button"
                        onClick={() => jumpToStudent(stu.key)}
                        className="w-full flex items-center justify-between rounded-xl border border-[#EA4335]/25 bg-[#FCE8E6] px-3 py-2 text-left hover:bg-[#FAD2CF] transition-colors"
                      >
                        <div className="min-w-0 pr-2">
                          <p className="text-xs font-semibold text-[#0F172A] truncate">{stu.name}</p>
                          <p className="font-mono text-[10px] text-[#C5221F]">
                            {stu.registerNumber} · {stu.count} test(s)
                          </p>
                        </div>
                        <span className="font-mono text-xs font-bold text-[#C5221F] tabular-nums shrink-0">
                          {stu.avgPct}%
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Row: 3D Pass/Fail Donut + 3D Grade Columns + 3D Score Histogram */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div data-pdf-chart="overall-pass-donut" className="lg:col-span-4 apple-card-static p-5 space-y-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[#0F172A]">3D Pass / Fail Outcome</h3>
                <p className="text-[11px] text-[#64748B]">
                  Evaluated scripts against exam pass threshold
                </p>
              </div>
              <Chart3DDonut
                centerPrimary={`${overallMetrics.passRate}%`}
                centerSecondary="Pass Rate"
                slices={[
                  { label: 'Passed', value: overallMetrics.passCount, color: GOOGLE_PALETTE.green },
                  { label: 'Needs Support', value: overallMetrics.failCount, color: GOOGLE_PALETTE.red },
                ]}
              />
            </div>

            <div data-pdf-chart="overall-grade-3d" className="lg:col-span-4 apple-card-static p-5 space-y-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[#0F172A]">3D Grade Distribution</h3>
                <p className="text-[11px] text-[#64748B]">A+ (≥90%) down to F (&lt;pass)</p>
              </div>
              <Chart3DBarGroup
                height={225}
                showLegend={false}
                data={GRADE_ORDER.map((g) => ({
                  label: g,
                  values: [
                    {
                      seriesName: 'Scripts',
                      value: overallMetrics.gradeCounts[g],
                      color: GRADE_COLORS[g],
                    },
                  ],
                }))}
              />
            </div>

            <div data-pdf-chart="overall-histogram-3d" className="lg:col-span-4 apple-card-static p-5 space-y-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[#0F172A]">3D Marks Histogram</h3>
                <p className="text-[11px] text-[#64748B]">Score bracket concentration</p>
              </div>
              <Chart3DBarGroup
                height={225}
                showLegend={false}
                data={overallMetrics.scoreBuckets.map((b) => ({
                  label: b.label,
                  values: [{ seriesName: 'Attempts', value: b.count, color: b.color }],
                }))}
              />
            </div>
          </div>

          {/* Serpentine Trajectory + Forecast */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div data-pdf-chart="overall-snake" className="xl:col-span-7 apple-card-static p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Serpentine Examination Trend
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Click any examination milestone node to inspect that full test cohort
                  </p>
                </div>
                <span className="font-mono text-[11px] font-semibold text-[#1967D2] tabular-nums">
                  {overallMetrics.examSnakeNodes.length} session(s)
                </span>
              </div>
              <SnakeTrajectoryChart
                nodes={overallMetrics.examSnakeNodes}
                onNodeClick={(node) => jumpToSession(node.id)}
              />
            </div>

            <div data-pdf-chart="overall-forecast" className="xl:col-span-5 apple-card-static p-5 space-y-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Cohort Trajectory &amp; Forecast
                </h3>
                <p className="text-xs text-[#64748B]">
                  Chronological class averages with cautious next-session confidence band
                </p>
              </div>
              <TrajectoryForecastChart
                labels={overallMetrics.forecastLabels}
                actuals={overallMetrics.forecastActuals}
                projectedNext={overallMetrics.forecastResult.projectedNext}
                lowerBound={overallMetrics.forecastResult.lowerBound}
                upperBound={overallMetrics.forecastResult.upperBound}
              />
            </div>
          </div>

          {/* Question Intelligence Bubble Map + Answer Behaviour Sankey Flow */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div data-pdf-chart="overall-bubble" className="lg:col-span-7 apple-card-static p-5 space-y-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Cohort Question Intelligence Map
                </h3>
                <p className="text-xs text-[#64748B]">
                  Every question plotted by cohort accuracy %, marks weight, and average response time
                </p>
              </div>
              <QuestionBubbleMap items={overallMetrics.cohortIntel.questionItems} />
            </div>

            <div data-pdf-chart="overall-sankey" className="lg:col-span-5 apple-card-static p-5 space-y-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Answer Behaviour Flow
                </h3>
                <p className="text-xs text-[#64748B]">
                  Response pipeline from total questions to evaluated accuracy states
                </p>
              </div>
              <SankeyBehaviourFlow {...overallMetrics.cohortIntel.behaviourCounts} />
            </div>
          </div>

          {/* Speed vs Accuracy Matrix + Subject x Session Heatmap */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div data-pdf-chart="overall-quadrant" className="lg:col-span-6 apple-card-static p-5 space-y-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Speed vs. Accuracy Quadrant
                </h3>
                <p className="text-xs text-[#64748B]">
                  Timed cohort attempts plotted across pace and precision (click any dot to view student)
                </p>
              </div>
              <SpeedAccuracyQuadrant
                points={overallMetrics.cohortIntel.quadrantPoints}
                onPointClick={(pt) => {
                  const regOrId = pt.id.split('::')[0];
                  const match = studentProfiles.find(
                    (s) =>
                      s.registerNumber.trim().toLowerCase() === regOrId.trim().toLowerCase() ||
                      s.key === regOrId
                  );
                  if (match) jumpToStudent(match.key);
                }}
              />
            </div>

            <div className="lg:col-span-6 apple-card-static p-5 space-y-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Subject × Session Heatmap Matrix
                </h3>
                <p className="text-xs text-[#64748B]">
                  Average performance intensity across recent examinations
                </p>
              </div>
              {overallMetrics.activeExamsWithData.length === 0 ? (
                <div className="flex h-44 items-center justify-center text-xs text-[#64748B]">
                  Submit or sync graded exam results to populate the heatmap matrix.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-separate border-spacing-1.5 text-xs">
                    <thead>
                      <tr>
                        <th className="text-left font-semibold text-[#64748B] pr-2 py-1">
                          Subject
                        </th>
                        {overallMetrics.activeExamsWithData.map((ex) => (
                          <th
                            key={ex.id}
                            className="text-center font-mono text-[10px] font-semibold text-[#475569] px-1.5 py-1"
                          >
                            <button
                              type="button"
                              onClick={() => jumpToSession(ex.id)}
                              className="hover:text-[#1967D2] hover:underline"
                            >
                              {ex.testCode || ex.title.slice(0, 10)}
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {overallMetrics.heatmapSubjects.map((subj) => (
                        <tr key={subj}>
                          <td className="font-semibold text-[#0F172A] pr-2 py-1 whitespace-nowrap">
                            {subj}
                          </td>
                          {overallMetrics.activeExamsWithData.map((ex) => {
                            const match = (ex.subject || 'General').trim() === subj;
                            if (!match) {
                              return (
                                <td
                                  key={ex.id}
                                  className="rounded-lg bg-slate-100 text-center py-2 text-[10px] text-[#94A3B8]"
                                >
                                  —
                                </td>
                              );
                            }
                            const exSubs = filteredSubmissions.filter((s) => s.examId === ex.id);
                            const avg =
                              exSubs.length > 0
                                ? round1(
                                    exSubs.reduce(
                                      (acc, s) =>
                                        acc +
                                        computeFilteredScoreForSubmission(
                                          s,
                                          ex,
                                          questionTypeFilter
                                        ).pct,
                                      0
                                    ) / exSubs.length
                                  )
                                : null;
                            return (
                              <td
                                key={ex.id}
                                className={`rounded-lg text-center py-2 px-2 font-mono text-[11px] font-bold tabular-nums ${heatmapToneLight(avg)}`}
                              >
                                {avg !== null ? `${avg}%` : '—'}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Subject Performance 3D Bars + Activity Calendar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div data-pdf-chart="overall-subject-3d" className="lg:col-span-7 apple-card-static p-5 space-y-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Subject Mastery &amp; Pass Rate (3D)
                </h3>
                <p className="text-xs text-[#64748B]">
                  Mean score % vs pass rate % per subject under current filters
                </p>
              </div>
              <Chart3DBarGroup
                unitSuffix="%"
                maxValue={100}
                height={240}
                data={overallMetrics.subjectStats.slice(0, 7).map((s) => ({
                  label: s.subject,
                  subLabel: `${s.attempts} att.`,
                  values: [
                    { seriesName: 'Mean Score %', value: s.avgPct, color: GOOGLE_PALETTE.blue },
                    { seriesName: 'Pass Rate %', value: s.passRate, color: GOOGLE_PALETTE.green },
                  ],
                }))}
              />
            </div>

            <div className="lg:col-span-5 apple-card-static p-5 space-y-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Examination Activity Calendar
                </h3>
                <p className="text-xs text-[#64748B]">
                  Chronological assessment frequency &amp; cohort score intensity
                </p>
              </div>
              <ActivityCalendarHeatmap entries={overallMetrics.calendarEntries} />
            </div>
          </div>

          {/* Cohort Stress Level & Stress Management Overview */}
          <div className="apple-card-static p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#1967D2] shrink-0">
                  <HeartPulse className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Cohort Stress Level &amp; Stress Management Analysis
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Measured from inter-problem solve-time shifts, answer accuracy, panic rushes &amp; post-error recovery
                  </p>
                </div>
              </div>
              <span className="font-mono text-[11px] font-semibold text-[#1967D2] tabular-nums">
                {overallMetrics.cohortStress.evaluatedStudents} evaluated student(s)
              </span>
            </div>

            {overallMetrics.cohortStress.evaluatedStudents === 0 ? (
              <p className="py-4 text-center text-xs text-[#64748B]">
                Submit or sync graded test attempts to populate institutional stress &amp; composure analytics.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-black/[0.08] bg-[#F8FAFC] p-3">
                    <p className="text-[11px] text-[#64748B]">Mean Stress Level</p>
                    <p className="font-mono text-lg font-bold text-[#1967D2] tabular-nums mt-0.5">
                      {overallMetrics.cohortStress.avgStressScore}/100
                    </p>
                    <p className="text-[10.5px] font-semibold text-[#475569]">
                      {overallMetrics.cohortStress.avgStressBand}
                    </p>
                  </div>

                  <div className="rounded-xl border border-black/[0.08] bg-[#F8FAFC] p-3">
                    <p className="text-[11px] text-[#64748B]">Mean Stress Management</p>
                    <p className="font-mono text-lg font-bold text-[#137333] tabular-nums mt-0.5">
                      {overallMetrics.cohortStress.avgManagementScore}/100
                    </p>
                    <p className="text-[10.5px] font-semibold text-[#137333]">
                      {overallMetrics.cohortStress.avgManagementTier}
                    </p>
                  </div>

                  <div className="rounded-xl border border-black/[0.08] bg-[#F8FAFC] p-3">
                    <p className="text-[11px] text-[#64748B]">Panic Rush Errors</p>
                    <p className="font-mono text-lg font-bold text-[#C5221F] tabular-nums mt-0.5">
                      {overallMetrics.cohortStress.totalPanicRushes}
                    </p>
                    <p className="text-[10.5px] text-[#64748B]">Fast wrong / skipped items</p>
                  </div>

                  <div className="rounded-xl border border-black/[0.08] bg-[#F8FAFC] p-3">
                    <p className="text-[11px] text-[#64748B]">Overtime Stalls</p>
                    <p className="font-mono text-lg font-bold text-[#B06000] tabular-nums mt-0.5">
                      {overallMetrics.cohortStress.totalOvertimeStalls}
                    </p>
                    <p className="text-[10.5px] text-[#64748B]">Slow bottlenecks without points</p>
                  </div>
                </div>

                {/* Composure Tier Breakdown */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  {(
                    [
                      {
                        tier: 'Composure Master' as const,
                        cls: 'border-[#34A853]/30 bg-[#E6F4EA] text-[#137333]',
                      },
                      {
                        tier: 'Steady Under Pressure' as const,
                        cls: 'border-[#4285F4]/30 bg-[#E8F0FE] text-[#1967D2]',
                      },
                      {
                        tier: 'Adaptive Balancer' as const,
                        cls: 'border-[#FBBC05]/45 bg-[#FEF7E0] text-[#B06000]',
                      },
                      {
                        tier: 'Pressure Sensitive' as const,
                        cls: 'border-[#EA4335]/30 bg-[#FCE8E6] text-[#C5221F]',
                      },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.tier}
                      className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 ${item.cls}`}
                    >
                      <span className="font-semibold truncate">{item.tier}</span>
                      <span className="font-mono font-bold tabular-nums shrink-0">
                        {overallMetrics.cohortStress.tierCounts[item.tier]}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Clickable Student Stress & Composure Table */}
                <div className="overflow-x-auto max-h-64 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-white z-10">
                      <tr className="border-b border-black/[0.08] text-[#64748B] font-medium">
                        <th className="py-2 pr-3">Student</th>
                        <th className="py-2 pr-3">Reg. No.</th>
                        <th className="py-2 pr-3 text-right">Stress Level</th>
                        <th className="py-2 pr-3">Management Tier</th>
                        <th className="py-2 pr-3 text-right">Management %</th>
                        <th className="py-2 pr-3 text-right">Error Recovery</th>
                        <th className="py-2 text-right">Profile</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06]">
                      {overallMetrics.cohortStress.studentRows.slice(0, 12).map((row, idx) => (
                        <tr key={`${row.studentKey}-${idx}`} className="hover:bg-[#F8FAFC] transition-colors">
                          <td className="py-2 pr-3">
                            {renderSessionStudentTrigger({
                              sourceId: `cohort-stress-${row.studentKey}-${idx}`,
                              studentKey: row.studentKey,
                              name: row.name,
                              registerNumber: row.registerNumber,
                            })}
                          </td>
                          <td className="py-2 pr-3 font-mono text-[#64748B]">{row.registerNumber}</td>
                          <td className="py-2 pr-3 text-right font-mono font-semibold tabular-nums">
                            <span
                              className={
                                row.stressTone === 'positive'
                                  ? 'text-[#137333]'
                                  : row.stressTone === 'info'
                                    ? 'text-[#1967D2]'
                                    : row.stressTone === 'warning'
                                      ? 'text-[#B06000]'
                                      : 'text-[#C5221F]'
                              }
                            >
                              {row.stressLevelScore} · {row.stressBand}
                            </span>
                          </td>
                          <td className="py-2 pr-3 font-semibold text-[#0F172A]">
                            {row.managementTier}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono font-bold text-[#137333] tabular-nums">
                            {row.managementAbilityScore}%
                          </td>
                          <td className="py-2 pr-3 text-right font-mono text-[#475569] tabular-nums">
                            {row.errorRecoveryRate}%
                          </td>
                          <td className="py-2 text-right">
                            <span className="inline-flex items-center gap-1 justify-end">
                              <button
                                type="button"
                                onClick={() => jumpToStudent(row.studentKey)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] border border-[#4285F4]/30 px-2 py-0.5 text-[10.5px] font-semibold text-[#1967D2] hover:bg-[#D2E3FC] transition-colors whitespace-nowrap cursor-pointer"
                              >
                                <ArrowUpRight className="h-3 w-3 shrink-0" />
                                Switch
                              </button>
                              <a
                                href={buildStudentNewTabHref(
                                  row.studentKey,
                                  row.registerNumber,
                                  row.name
                                )}
                                target="_blank"
                                rel="noopener"
                                onMouseDown={(e) => {
                                  touchAuthSession();
                                  e.currentTarget.href = buildStudentNewTabHref(
                                    row.studentKey,
                                    row.registerNumber,
                                    row.name
                                  );
                                }}
                                onClick={(e) => {
                                  touchAuthSession();
                                  e.currentTarget.href = buildStudentNewTabHref(
                                    row.studentKey,
                                    row.registerNumber,
                                    row.name
                                  );
                                }}
                                className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] border border-[#34A853]/35 px-2 py-0.5 text-[10.5px] font-semibold text-[#137333] hover:bg-[#CEEAD6] transition-colors whitespace-nowrap"
                              >
                                <ExternalLink className="h-3 w-3 shrink-0" />
                                New Tab
                              </a>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
       * LEVEL 2: STUDENT WISE (GITHUB + LEETCODE PROFILE + INTELLIGENCE)
       * =================================================================== */}
      {level === 'student' && (
        <div className="space-y-6">
          {/* Student Live Search & Switcher Bar */}
          <div className="apple-card-static p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="h-3.5 w-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={studentPickerQuery}
                  onChange={(e) => setStudentPickerQuery(e.target.value)}
                  placeholder="Search student by name, register no., email…"
                  className="w-full rounded-xl border border-black/[0.1] bg-white pl-8 pr-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4285F4] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={studentSelectList.length <= 1 || !activeStudent}
                onClick={() => {
                  if (!activeStudent || studentSelectList.length === 0) return;
                  const idx = studentSelectList.findIndex((s) => s.key === activeStudent.key);
                  const prevIdx = idx <= 0 ? studentSelectList.length - 1 : idx - 1;
                  jumpToStudent(studentSelectList[prevIdx].key);
                }}
                className="inline-flex items-center justify-center rounded-xl border border-black/[0.1] bg-white p-2 text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-40"
                title="Previous student"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <select
                value={activeStudent?.key || ''}
                onChange={(e) => jumpToStudent(e.target.value)}
                aria-label="Select Student Profile"
                className="rounded-xl border border-[#4285F4]/40 bg-[#E8F0FE] px-3 py-2 text-xs font-semibold text-[#1967D2] focus:border-[#4285F4] focus:outline-none min-w-[230px]"
              >
                {studentSelectList.length === 0 ? (
                  <option value="">No matching students</option>
                ) : (
                  studentSelectList.map((stu) => (
                    <option key={stu.key} value={stu.key}>
                      {stu.name} ({stu.registerNumber})
                      {stu.averagePct !== null ? ` — ${stu.averagePct}%` : ''}
                    </option>
                  ))
                )}
              </select>

              <button
                type="button"
                disabled={studentSelectList.length <= 1 || !activeStudent}
                onClick={() => {
                  if (!activeStudent || studentSelectList.length === 0) return;
                  const idx = studentSelectList.findIndex((s) => s.key === activeStudent.key);
                  const nextIdx = (idx + 1) % studentSelectList.length;
                  jumpToStudent(studentSelectList[nextIdx].key);
                }}
                className="inline-flex items-center justify-center rounded-xl border border-black/[0.1] bg-white p-2 text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-40"
                title="Next student"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {!activeStudent || !studentFilteredProfile || !studentReport || !studentVisualPack ? (
            <div className="apple-card-static p-10 text-center text-sm text-[#64748B] flex flex-col items-center gap-2">
              {pendingStudentJump && isLoadingData ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin text-[#1967D2]" />
                  <span>
                    Loading profile for{' '}
                    <strong className="text-[#0F172A]">
                      {pendingStudentJump.name ||
                        pendingStudentJump.registerNumber ||
                        pendingStudentJump.studentKey}
                    </strong>
                    …
                  </span>
                </>
              ) : (
                <span>No student profile data available yet.</span>
              )}
            </div>
          ) : (
            <>
              {/* GitHub + LeetCode Style Personal Profile Header + Hero Gauge */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className="xl:col-span-7 apple-card-static p-5 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4285F4] via-[#34A853] to-[#FBBC05] font-display text-xl font-bold text-white shadow-sm">
                        {studentFilteredProfile.name
                          .split(' ')
                          .map((p) => p[0])
                          .slice(0, 2)
                          .join('')
                          .toUpperCase() || 'ST'}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-lg font-bold text-[#0F172A]">
                            {studentFilteredProfile.name}
                          </h3>
                          <span className="font-mono text-xs font-semibold text-[#1967D2]">
                            {studentFilteredProfile.registerNumber}
                          </span>
                        </div>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          {studentFilteredProfile.department}
                          {studentFilteredProfile.email ? ` · ${studentFilteredProfile.email}` : ''}
                        </p>
                        <p className="text-xs text-[#137333] font-semibold mt-1.5 flex items-center gap-1.5">
                          <Compass className="h-3.5 w-3.5" />
                          {studentReport.personalityTitle}
                        </p>
                        <p className="text-[11px] text-[#475569] mt-0.5 max-w-xl">
                          {studentReport.personalitySummary}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-right shrink-0">
                      <div>
                        <p className="text-[10px] text-[#64748B]">Pass Streak</p>
                        <p className="font-mono text-lg font-bold text-[#B06000] tabular-nums inline-flex items-center gap-1">
                          <Flame className="h-4 w-4 text-[#FBBC05]" />
                          {studentReport.passStreak}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#64748B]">Awards</p>
                        <p className="font-mono text-lg font-bold text-[#1967D2] tabular-nums inline-flex items-center gap-1">
                          <Award className="h-4 w-4 text-[#4285F4]" />
                          {studentReport.awards.length}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Profile Metrics Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    <div className="rounded-xl border border-black/[0.08] bg-[#F8FAFC] p-3">
                      <p className="text-[10.5px] text-[#64748B]">Attendance</p>
                      <p className="font-mono text-base font-bold text-[#0F172A] tabular-nums mt-0.5">
                        {studentFilteredProfile.attendedCount}/{studentFilteredProfile.eligibleCount}
                      </p>
                      <p className="text-[10px] text-[#64748B]">
                        {studentFilteredProfile.notAppearedCount} missed
                      </p>
                    </div>
                    <div className="rounded-xl border border-black/[0.08] bg-[#F8FAFC] p-3">
                      <p className="text-[10.5px] text-[#64748B]">Cumulative Mean</p>
                      <p className="font-mono text-base font-bold text-[#1967D2] tabular-nums mt-0.5">
                        {studentReport.meanPct}%
                      </p>
                      <p className="text-[10px] text-[#64748B]">Across graded tests</p>
                    </div>
                    <div className="rounded-xl border border-black/[0.08] bg-[#F8FAFC] p-3">
                      <p className="text-[10.5px] text-[#64748B]">Best Performance</p>
                      <p className="font-mono text-base font-bold text-[#137333] tabular-nums mt-0.5">
                        {studentReport.bestPct}%
                      </p>
                      <p className="text-[10px] text-[#64748B] truncate">
                        {studentReport.bestExamTitle}
                      </p>
                    </div>
                    <div className="rounded-xl border border-black/[0.08] bg-[#F8FAFC] p-3">
                      <p className="text-[10.5px] text-[#64748B]">Consistency</p>
                      <p className="font-mono text-sm font-bold text-[#B06000] tabular-nums mt-0.5">
                        {studentReport.consistencyLabel}
                      </p>
                      <p className="text-[10px] text-[#64748B] font-mono tabular-nums">
                        ±{studentReport.stdDev}% std dev
                      </p>
                    </div>
                  </div>

                  {/* Personal Stress Level & Stress Management Ability Strip inside Student Profile */}
                  <div className="rounded-xl border border-[#4285F4]/25 bg-[#F8FAFC] p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                        <ShieldCheck className="h-4 w-4 text-[#34A853]" />
                        Stress Management Ability
                      </span>
                      <span
                        className={`rounded-lg border px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums ${
                          studentReport.stressProfile.stressTone === 'positive'
                            ? 'border-[#34A853]/35 bg-[#E6F4EA] text-[#137333]'
                            : studentReport.stressProfile.stressTone === 'info'
                              ? 'border-[#4285F4]/35 bg-[#E8F0FE] text-[#1967D2]'
                              : studentReport.stressProfile.stressTone === 'warning'
                                ? 'border-[#FBBC05]/45 bg-[#FEF7E0] text-[#B06000]'
                                : 'border-[#EA4335]/35 bg-[#FCE8E6] text-[#C5221F]'
                        }`}
                      >
                        Stress: {studentReport.stressProfile.stressLevelScore}/100 ·{' '}
                        {studentReport.stressProfile.stressBand}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 text-xs">
                      <div>
                        <p className="text-[10px] text-[#64748B]">Composure Tier</p>
                        <p className="font-semibold text-[#137333] truncate">
                          {studentReport.stressProfile.managementTier}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#64748B]">Management Score</p>
                        <p className="font-mono font-bold text-[#1967D2] tabular-nums">
                          {studentReport.stressProfile.managementAbilityScore}/100
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#64748B]">Post-Error Recovery</p>
                        <p className="font-mono font-bold text-[#0F172A] tabular-nums">
                          {studentReport.stressProfile.errorRecoveryRate}%
                          {studentReport.stressProfile.avgTransitionSwingSec > 0
                            ? ` · ±${studentReport.stressProfile.avgTransitionSwingSec}s`
                            : ''}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Activity Calendar Heatmap inside GitHub/LeetCode profile card */}
                  <div className="border-t border-black/[0.06] pt-3.5 space-y-2">
                    <p className="text-xs font-semibold text-[#0F172A]">
                      Examination Activity Calendar
                    </p>
                    <ActivityCalendarHeatmap entries={studentVisualPack.calendarEntries} />
                  </div>
                </div>

                {/* Hero Performance Intelligence Score */}
                <div data-pdf-chart="student-hero-gauge" className="xl:col-span-5 apple-card-static p-5 flex items-center">
                  <HeroPerformanceGauge
                    score={studentReport.performanceIndex}
                    delta={studentReport.indexDelta}
                    accuracy={studentReport.dna.accuracy}
                    speed={studentReport.dna.speed}
                    consistency={studentReport.dna.consistency}
                    improvementDelta={studentReport.improvementDelta}
                    subtitle="Personal Performance Intelligence Score"
                  />
                </div>
              </div>

              {/* Signature Student Performance DNA + Performance Constellation */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div data-pdf-chart="student-dna-radar" className="lg:col-span-6 apple-card-static p-5 space-y-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#0F172A]">
                      Signature Student Performance DNA
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      6-dimensional profile overlaid against full-cohort benchmark
                    </p>
                  </div>
                  <PerformanceDNARadar
                    dna={studentReport.dna}
                    benchmark={studentReport.cohortDnaBenchmark}
                    primaryLabel={activeStudent.name.split(' ')[0] || 'Student'}
                  />
                </div>

                <div data-pdf-chart="student-constellation" className="lg:col-span-6 apple-card-static p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-[#0F172A]">
                        Interactive Performance Constellation
                      </h3>
                      <p className="text-xs text-[#64748B]">
                        Click any subject/topic node to filter question drill-down below
                      </p>
                    </div>
                    {selectedConstellationTopic !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setSelectedConstellationTopic('all')}
                        className="text-[11px] font-semibold text-[#1967D2] hover:underline whitespace-nowrap shrink-0"
                      >
                        Clear Topic ({selectedConstellationTopic})
                      </button>
                    )}
                  </div>
                  <PerformanceConstellation
                    nodes={studentVisualPack.constellationNodes}
                    onSelectNode={(n) =>
                      setSelectedConstellationTopic((prev) =>
                        prev === n.label ? 'all' : n.label
                      )
                    }
                  />
                </div>
              </div>

              {/* Achievement Universe (Gold / Silver / Bronze) */}
              <div className="apple-card-static p-5 space-y-3">
                <div>
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Achievement Universe
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Rule-based Gold, Silver &amp; Bronze distinctions verified against live submission evidence
                  </p>
                </div>
                <AchievementUniverse awards={studentReport.awards} />
              </div>

              {/* Cross-Session Serpentine Progression Snake (placed directly after Achievement Universe) */}
              <div data-pdf-chart="student-snake" className="apple-card-static p-5 space-y-3">
                <div>
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Cross-Session Serpentine Progression Snake
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Click any session node to jump to full-cohort Session Analytics
                  </p>
                </div>
                <SnakeTrajectoryChart
                  nodes={studentVisualPack.snakeNodes}
                  onNodeClick={(n) => jumpToSession(n.id)}
                />
              </div>

              {/* Strengths + Learning Behaviour + Gap Identification + Action Plan + AI Insights */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-4 apple-card-static p-5 space-y-4">
                  <div className="space-y-2">
                    <h3 className="font-display text-sm font-bold text-[#0F172A] flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#34A853]" />
                      Core Strengths &amp; Behaviour
                    </h3>
                    <ul className="space-y-1.5 text-xs text-[#334155]">
                      {studentReport.strengths.map((st, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-[#34A853] font-bold">•</span>
                          <span>{st}</span>
                        </li>
                      ))}
                      {studentReport.learningBehaviour.map((lb, idx) => (
                        <li key={`lb-${idx}`} className="flex items-start gap-2 text-[#64748B]">
                          <span className="text-[#4285F4] font-bold">›</span>
                          <span>{lb}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="border-t border-black/[0.06] pt-3 space-y-2">
                    <h4 className="font-display text-xs font-bold text-[#1967D2]">
                      Personalized Action Plan
                    </h4>
                    <ol className="space-y-1.5 text-xs text-[#334155] list-decimal list-inside">
                      {studentReport.actionPlan.map((step, i) => (
                        <li key={i} className="leading-relaxed">
                          {step}
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>

                <div className="lg:col-span-4 apple-card-static p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#0F172A] flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-[#FBBC05]" />
                    Automated Gap Identification
                  </h3>
                  {studentReport.gaps.length === 0 ? (
                    <p className="text-xs text-[#137333] py-4">
                      No critical academic gaps detected across current evaluation metrics.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {studentReport.gaps.map((g) => (
                        <div
                          key={g.id}
                          className={`rounded-xl border p-3 text-xs space-y-1 ${
                            g.severity === 'high'
                              ? 'border-[#EA4335]/30 bg-[#FCE8E6]'
                              : 'border-[#FBBC05]/45 bg-[#FEF7E0]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#0F172A]">{g.title}</span>
                            <span
                              className={`font-mono text-[10px] font-bold tabular-nums ${
                                g.severity === 'high' ? 'text-[#C5221F]' : 'text-[#B06000]'
                              }`}
                            >
                              {g.actualLabel}
                            </span>
                          </div>
                          <p className="text-[10.5px] text-[#334155]">{g.recommendation}</p>
                          <p className="font-mono text-[10px] text-[#64748B]">{g.referenceLabel}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-4 apple-card-static p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#0F172A] flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#4285F4]" />
                    Personal Insights Feed
                  </h3>
                  <div className="space-y-2.5">
                    {studentReport.insights.length === 0 ? (
                      <p className="text-xs text-[#64748B]">
                        Insights generate automatically once graded test records are available.
                      </p>
                    ) : (
                      studentReport.insights.map((ins) => (
                        <div
                          key={ins.id}
                          className={`rounded-xl border p-3 text-xs space-y-1 ${INSIGHT_TONE_CLASSES[ins.tone]}`}
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold">
                            <span>{ins.headline}</span>
                            {ins.metric && (
                              <span className="font-mono text-[11px] tabular-nums shrink-0">
                                {ins.metric}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] opacity-90">{ins.detail}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Academic Journey + Trajectory Forecast */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div data-pdf-chart="student-journey" className="xl:col-span-7 apple-card-static p-5 space-y-3">
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Academic Journey Timeline
                  </h3>
                  <AcademicJourneyTimeline
                    points={studentVisualPack.journeyPoints}
                    onSelectPoint={(pt) => jumpToSession(pt.id)}
                  />
                </div>

                <div data-pdf-chart="student-forecast" className="xl:col-span-5 apple-card-static p-5 space-y-3">
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Score Trajectory &amp; Forecast
                  </h3>
                  <TrajectoryForecastChart {...studentReport.forecast} />
                </div>
              </div>

              {/* 3D Student vs Class Avg + Grade Donut */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div data-pdf-chart="student-compare-3d" className="lg:col-span-7 apple-card-static p-5 space-y-3">
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    3D Score vs. Class Average
                  </h3>
                  <Chart3DBarGroup
                    unitSuffix="%"
                    maxValue={100}
                    height={235}
                    data={studentVisualPack.compareBars}
                  />
                </div>

                <div data-pdf-chart="student-grade-3d" className="lg:col-span-5 apple-card-static p-5 space-y-3">
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    3D Personal Grade Spread
                  </h3>
                  <Chart3DDonut
                    centerPrimary={`${studentReport.meanPct}%`}
                    centerSecondary="Mean Score"
                    slices={GRADE_ORDER.map((g) => ({
                      label: `Grade ${g}`,
                      value: studentVisualPack.gradeCounts[g],
                      color: GRADE_COLORS[g],
                    }))}
                  />
                </div>
              </div>

              {/* Question Map + Sankey + Waterfall + Speed vs Accuracy */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div data-pdf-chart="student-bubble" className="lg:col-span-7 apple-card-static p-5 space-y-3">
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Question Intelligence Bubble Map
                  </h3>
                  <QuestionBubbleMap
                    items={
                      selectedConstellationTopic === 'all'
                        ? studentReport.questionItems
                        : studentReport.questionItems.filter(
                            (q) => q.topic === selectedConstellationTopic
                          )
                    }
                  />
                </div>

                <div data-pdf-chart="student-sankey" className="lg:col-span-5 apple-card-static p-5 space-y-3">
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Answer Behaviour Flow
                  </h3>
                  <SankeyBehaviourFlow {...studentReport.behaviourCounts} />
                </div>

                <div data-pdf-chart="student-waterfall" className="lg:col-span-6 apple-card-static p-5 space-y-3">
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Marks Contribution Waterfall
                  </h3>
                  <MarksWaterfallChart steps={studentVisualPack.waterfallSteps} />
                </div>

                <div data-pdf-chart="student-quadrant" className="lg:col-span-6 apple-card-static p-5 space-y-3">
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Speed vs. Accuracy Matrix
                  </h3>
                  <SpeedAccuracyQuadrant points={studentVisualPack.quadrantPoints} />
                </div>
              </div>

              {/* Extra Analysis Section: Stress Level & Stress Management Ability */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div data-pdf-chart="student-stress-card" className="xl:col-span-5 apple-card-static p-5 space-y-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-[#34A853]" />
                      Stress Management Ability
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Resilience measured from inter-problem solve time jumps &amp; post-error recovery
                    </p>
                  </div>
                  <StressManagementCard profile={studentReport.stressProfile} />
                </div>

                <div data-pdf-chart="student-stress-wave" className="xl:col-span-7 apple-card-static p-5 space-y-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
                      <HeartPulse className="h-4 w-4 text-[#EA4335]" />
                      Inter-Problem Stress Waveform &amp; Answer Outcomes
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Solve-time transitions between sequential problems paired with correct/wrong answer strain
                    </p>
                  </div>
                  <StressTransitionWaveform points={studentReport.stressProfile.timelinePoints} />
                </div>
              </div>

              {/* Drill-Down Session Transcript & Topic Records Table */}
              <div className="apple-card-static p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#0F172A]">
                    Examination Transcript &amp; Drill-Down
                  </h3>
                  <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                    {studentFilteredProfile.testRecords.length} exam record(s)
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-black/[0.08] text-[#64748B] font-medium">
                        <th className="py-2 pr-3">Session / Test</th>
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3 text-right">Marks</th>
                        <th className="py-2 pr-3 text-right">Score %</th>
                        <th className="py-2 pr-3 text-right">Class Avg</th>
                        <th className="py-2 text-right">Rank</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06]">
                      {studentFilteredProfile.testRecords.map((rec) => {
                        const cAvg = studentVisualPack.examClassAvgMap.get(rec.examId);
                        return (
                          <tr
                            key={`${rec.examId}-${rec.testCode}`}
                            className="hover:bg-[#F8FAFC] transition-colors"
                          >
                            <td className="py-2.5 pr-3">
                              <button
                                type="button"
                                onClick={() => jumpToSession(rec.examId)}
                                className="inline-flex items-center gap-1 font-semibold text-[#1967D2] hover:underline text-left"
                              >
                                {rec.testCode !== '—' ? `${rec.testCode} · ` : ''}
                                {rec.examTitle}
                                <ArrowUpRight className="h-3 w-3 shrink-0" />
                              </button>
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[#64748B] tabular-nums">
                              {rec.examDate}
                            </td>
                            <td className="py-2.5 pr-3 text-[#475569]">{rec.status}</td>
                            <td className="py-2.5 pr-3 text-right font-mono text-[#0F172A] tabular-nums">
                              {rec.marksObtained !== null
                                ? `${rec.marksObtained}/${rec.maxMarks}`
                                : '—'}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono font-bold text-[#1967D2] tabular-nums">
                              {rec.percentage !== null ? `${rec.percentage}%` : '—'}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono text-[#64748B] tabular-nums">
                              {cAvg !== undefined ? `${cAvg}%` : '—'}
                            </td>
                            <td className="py-2.5 text-right font-mono font-semibold text-[#B06000] tabular-nums">
                              {rec.rank ? `#${rec.rank}/${rec.totalCandidates}` : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* =====================================================================
       * LEVEL 3: SESSION / PARTICULAR TEST — FULL COHORT / ENTIRE TEST FOCUS
       * =================================================================== */}
      {level === 'session' && (
        <div className="space-y-6">
          {!sessionCohortAnalytics ? (
            <div className="apple-card-static p-10 text-center text-sm text-[#64748B]">
              No examination sessions available for current filters.
            </div>
          ) : (
            <>
              {/* Session Header Banner */}
              <div className="apple-card-static p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#1967D2] font-semibold">
                    <span>{sessionCohortAnalytics.ex.testCode || 'EXAM'}</span>
                    <span className="text-[#94A3B8]">·</span>
                    <span>{sessionCohortAnalytics.ex.subject}</span>
                    <span className="text-[#94A3B8]">·</span>
                    <span className="text-[#475569]">
                      {sessionCohortAnalytics.ex.department || defaultDepartment || 'General'}
                    </span>
                    {questionTypeFilter !== 'all' && (
                      <>
                        <span className="text-[#94A3B8]">·</span>
                        <span className="text-[#137333]">Filtered: {questionTypeFilter}</span>
                      </>
                    )}
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#0F172A] mt-1">
                    {sessionCohortAnalytics.ex.title}
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Entire Test Cohort Analytics · {sessionCohortAnalytics.totalSubCount} submitted
                    out of {sessionCohortAnalytics.eligibleCount} eligible · Pass ≥{' '}
                    {sessionCohortAnalytics.ex.passingPercentage ?? 40}%
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowLowestRankPanel((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      showLowestRankPanel
                        ? 'border-[#EA4335]/35 bg-[#FCE8E6] text-[#C5221F]'
                        : 'border-black/[0.1] bg-white text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {showLowestRankPanel ? (
                      <EyeOff className="h-3.5 w-3.5 text-[#EA4335]" />
                    ) : (
                      <Eye className="h-3.5 w-3.5 text-[#EA4335]" />
                    )}
                    {showLowestRankPanel ? 'Hide Lowest Rank Side Panel' : 'Show Lowest Rank Holders'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenResults(sessionCohortAnalytics.ex.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#4285F4]/35 bg-[#E8F0FE] px-3.5 py-2 text-xs font-semibold text-[#1967D2] hover:bg-[#D2E3FC] transition-colors whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Open Full Grading &amp; Results
                  </button>
                </div>
              </div>

              {/* TOP 3 RANKS PODIUM + ACCESSIBLE LOWEST RANK HOLDERS SIDE PANEL */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div
                  className={`${
                    showLowestRankPanel ? 'lg:col-span-8' : 'lg:col-span-12'
                  } apple-card-static p-5 space-y-4`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
                        <Trophy className="h-4 w-4 text-[#FBBC05]" />
                        Top 3 Rank Holders — {sessionCohortAnalytics.ex.testCode || sessionCohortAnalytics.ex.title}
                      </h4>
                      <p className="text-xs text-[#64748B]">
                        Click any candidate name to open their full Student Wise intelligence profile
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                      Cohort Size: {sessionCohortAnalytics.totalSubCount}
                    </span>
                  </div>

                  {sessionCohortAnalytics.top3Ranks.length === 0 ? (
                    <div className="py-8 text-center text-xs text-[#64748B]">
                      No submitted scripts recorded for this examination yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                      {sessionCohortAnalytics.top3Ranks.map((entry, idx) => {
                        const tierBorder =
                          idx === 0
                            ? 'border-[#FBBC05]/45 bg-gradient-to-br from-[#FEF7E0] to-white'
                            : idx === 1
                              ? 'border-[#4285F4]/35 bg-gradient-to-br from-[#E8F0FE] to-white'
                              : 'border-[#34A853]/35 bg-gradient-to-br from-[#E6F4EA] to-white';
                        const medalColor =
                          idx === 0
                            ? 'text-[#B06000]'
                            : idx === 1
                              ? 'text-[#1967D2]'
                              : 'text-[#137333]';
                        const rankLabel = idx === 0 ? '1st Rank' : idx === 1 ? '2nd Rank' : '3rd Rank';

                        return (
                          <div
                            key={entry.sub.id}
                            className={`rounded-2xl border p-4 space-y-3 transition-transform hover:-translate-y-0.5 ${tierBorder}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className={`font-mono text-xs font-bold ${medalColor}`}>
                                {rankLabel}
                              </span>
                              <span className="font-mono text-xs font-bold text-[#0F172A] tabular-nums">
                                Grade {entry.grade}
                              </span>
                            </div>

                            <div>
                              {renderSessionStudentTrigger({
                                sourceId: `top3-${entry.sub.id}`,
                                studentKey: entry.studentKey,
                                name: entry.sub.studentName,
                                registerNumber: entry.sub.registerNumber,
                                className:
                                  'text-left group inline-flex items-center gap-1 font-display text-sm font-bold text-[#0F172A] hover:text-[#1967D2] transition-colors cursor-pointer',
                              })}
                              <p className="font-mono text-[11px] text-[#64748B]">
                                {entry.sub.registerNumber}
                              </p>
                            </div>

                            <div className="flex items-baseline justify-between border-t border-black/[0.08] pt-2.5">
                              <div>
                                <p className="text-[10px] text-[#64748B]">Marks</p>
                                <p className="font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                                  {entry.marks}/{entry.maxMarks}
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="text-[10px] text-[#64748B]">Score %</p>
                                <p className={`font-mono text-base font-bold tabular-nums ${medalColor}`}>
                                  {entry.pct}%
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="text-[10px] text-[#64748B]">Duration</p>
                                <p className="font-mono text-xs text-[#475569] tabular-nums">
                                  {entry.durationMin}m
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Accessible Lowest Rank Holders Side Panel */}
                {showLowestRankPanel && (
                  <div className="lg:col-span-4 apple-card-static border border-[#EA4335]/30 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="font-display text-sm font-bold text-[#0F172A] flex items-center gap-2">
                        <TrendingDown className="h-4 w-4 text-[#EA4335]" />
                        Lowest Rank Holders
                      </h4>
                      <span className="font-mono text-[10px] font-semibold text-[#C5221F]">
                        Bottom {sessionCohortAnalytics.lowestRankHolders.length}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B]">
                      Click any student name to analyze question gaps &amp; learning profile
                    </p>
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {sessionCohortAnalytics.lowestRankHolders.map((entry) => {
                        const lowSourceId = `low-${entry.sub.id}`;
                        const isLowActive = sessionStudentAction?.sourceId === lowSourceId;
                        return (
                          <div
                            key={entry.sub.id}
                            className="w-full rounded-xl border border-[#EA4335]/25 bg-[#FCE8E6] px-3 py-2 space-y-2 transition-colors hover:bg-[#FAD2CF]/70"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                toggleSessionStudentAction({
                                  sourceId: lowSourceId,
                                  studentKey: entry.studentKey,
                                  name: entry.sub.studentName,
                                  registerNumber: entry.sub.registerNumber,
                                })
                              }
                              className="w-full flex items-center justify-between text-left cursor-pointer"
                            >
                              <div className="min-w-0 pr-2">
                                <p className="text-xs font-semibold text-[#0F172A] truncate">
                                  #{entry.rank} · {entry.sub.studentName}
                                </p>
                                <p className="font-mono text-[10px] text-[#64748B]">
                                  {entry.sub.registerNumber} · {entry.marks}/{entry.maxMarks}
                                </p>
                              </div>
                              <span className="font-mono text-xs font-bold text-[#C5221F] tabular-nums shrink-0">
                                {entry.pct}%
                              </span>
                            </button>
                            {isLowActive &&
                              renderSessionStudentChoiceBar(
                                entry.studentKey,
                                entry.sub.studentName,
                                entry.sub.registerNumber
                              )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Entire Test Cohort Intelligence Gauge + Full Cohort KPIs */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div data-pdf-chart="session-hero-gauge" className="xl:col-span-5 apple-card-static p-5 flex items-center">
                  <HeroPerformanceGauge
                    score={sessionCohortAnalytics.cohortSessionIndex}
                    accuracy={sessionCohortAnalytics.cohortIntel.dna.accuracy}
                    speed={sessionCohortAnalytics.cohortIntel.dna.speed}
                    consistency={sessionCohortAnalytics.cohortIntel.dna.consistency}
                    improvementDelta={round1(
                      sessionCohortAnalytics.classAvgPct -
                        (sessionCohortAnalytics.ex.passingPercentage ?? 40)
                    )}
                    subtitle="Entire Test Cohort Intelligence Index"
                  />
                </div>

                <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <GoogleIndicatorCard
                    tone="blue"
                    compact
                    label="Attendance"
                    icon={Users}
                    value={`${sessionCohortAnalytics.totalSubCount}/${sessionCohortAnalytics.eligibleCount}`}
                    subtext="Candidates submitted"
                  />

                  <GoogleIndicatorCard
                    tone="green"
                    compact
                    label="Cohort Pass Rate"
                    icon={CheckCircle2}
                    valueColorMode="tone"
                    value={`${sessionCohortAnalytics.passRate}%`}
                    subtext={
                      <span className="font-mono tabular-nums">
                        {sessionCohortAnalytics.passCount} passed · {sessionCohortAnalytics.failCount} failed
                      </span>
                    }
                  />

                  <GoogleIndicatorCard
                    tone="blue"
                    compact
                    label="Class Average"
                    icon={Target}
                    valueColorMode="tone"
                    value={`${sessionCohortAnalytics.classAvgPct}%`}
                    subtext={
                      <span className="font-mono tabular-nums">
                        {sessionCohortAnalytics.classAvgMarks} / {sessionCohortAnalytics.maxMarks} marks
                      </span>
                    }
                  />

                  <GoogleIndicatorCard
                    tone="yellow"
                    compact
                    label="Highest Score"
                    icon={Trophy}
                    valueColorMode="tone"
                    value={`${sessionCohortAnalytics.highestPct}%`}
                    subtext={
                      <span className="font-mono tabular-nums">
                        {sessionCohortAnalytics.highestMarks} / {sessionCohortAnalytics.maxMarks} marks
                      </span>
                    }
                  />

                  <GoogleIndicatorCard
                    tone="red"
                    compact
                    label="Lowest Score"
                    icon={TrendingDown}
                    valueColorMode="tone"
                    value={`${sessionCohortAnalytics.lowestPct}%`}
                    subtext="Score spread floor"
                  />

                  <GoogleIndicatorCard
                    tone="green"
                    compact
                    label="Avg Duration"
                    icon={Clock}
                    valueColorMode="tone"
                    value={`${sessionCohortAnalytics.classAvgDurationMin}m`}
                    subtext={
                      <span className="font-mono tabular-nums">
                        Limit: {sessionCohortAnalytics.ex.durationMinutes}m
                      </span>
                    }
                  />
                </div>
              </div>

              {/* Session Performance Movement Narrative (Between Top Charts & Class Marks Benchmarks) */}
              {(() => {
                const mv = sessionCohortAnalytics.movementSummary;
                const regimeStyle =
                  mv.regimeTone === 'positive'
                    ? 'border-[#34A853]/30 bg-[#E6F4EA] text-[#137333]'
                    : mv.regimeTone === 'warning'
                      ? 'border-[#FBBC05]/45 bg-[#FEF7E0] text-[#B06000]'
                      : mv.regimeTone === 'critical'
                        ? 'border-[#EA4335]/30 bg-[#FCE8E6] text-[#C5221F]'
                        : 'border-[#4285F4]/30 bg-[#E8F0FE] text-[#1967D2]';

                return (
                  <div className="apple-card-static p-5 border-l-4 border-l-[#4285F4] space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#1967D2] shrink-0">
                          <Activity className="h-4 w-4" />
                        </div>
                        <div>
                          <h4 className="font-display text-sm sm:text-base font-bold text-[#0F172A]">
                            Session Performance Movement &amp; Cohort Dynamics
                          </h4>
                          <p className="text-[11px] text-[#64748B]">
                            Statistical brief across score dispersion, returning-student shift, question flow &amp; pacing
                          </p>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center self-start sm:self-auto rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold ${regimeStyle}`}
                      >
                        {mv.headline}
                      </span>
                    </div>

                    <p className="text-xs sm:text-[13px] leading-relaxed text-[#334155] bg-[#F8FAFC] rounded-xl border border-black/[0.06] px-4 py-3">
                      {mv.summaryParagraph}
                    </p>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="rounded-xl border border-black/[0.06] bg-white px-3.5 py-2.5">
                        <p className="text-[10.5px] font-medium text-[#64748B]">Cohort Spread (IQR)</p>
                        <p className="mt-0.5 font-mono text-sm font-bold text-[#1967D2] tabular-nums">
                          {mv.regimeLabel}
                        </p>
                        <p className="mt-0.5 font-mono text-[10.5px] text-[#64748B] tabular-nums">
                          Median {mv.medianPct}% · Q1–Q3: {mv.q1Pct}%–{mv.q3Pct}%
                        </p>
                      </div>

                      <div className="rounded-xl border border-black/[0.06] bg-white px-3.5 py-2.5">
                        <p className="text-[10.5px] font-medium text-[#64748B]">
                          {mv.matchedPriorCount >= 2 ? 'Student Momentum' : 'Pass Threshold Margin'}
                        </p>
                        {mv.matchedPriorCount >= 2 && mv.meanShiftDelta !== null ? (
                          <>
                            <p
                              className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                                mv.meanShiftDelta > 0
                                  ? 'text-[#137333]'
                                  : mv.meanShiftDelta < 0
                                    ? 'text-[#C5221F]'
                                    : 'text-[#1967D2]'
                              }`}
                            >
                              {mv.meanShiftDelta > 0 ? '+' : ''}
                              {mv.meanShiftDelta}% Avg Shift
                            </p>
                            <p className="mt-0.5 font-mono text-[10.5px] text-[#64748B] tabular-nums">
                              {mv.improvedCount} up · {mv.steadyCount} steady · {mv.declinedCount} down
                            </p>
                          </>
                        ) : (
                          <>
                            <p
                              className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                                sessionCohortAnalytics.classAvgPct >=
                                (sessionCohortAnalytics.ex.passingPercentage ?? 40)
                                  ? 'text-[#137333]'
                                  : 'text-[#C5221F]'
                              }`}
                            >
                              {round1(
                                sessionCohortAnalytics.classAvgPct -
                                  (sessionCohortAnalytics.ex.passingPercentage ?? 40)
                              ) >= 0
                                ? '+'
                                : ''}
                              {round1(
                                sessionCohortAnalytics.classAvgPct -
                                  (sessionCohortAnalytics.ex.passingPercentage ?? 40)
                              )}
                              % vs Pass
                            </p>
                            <p className="mt-0.5 font-mono text-[10.5px] text-[#64748B] tabular-nums">
                              {mv.distinctionCount} ≥80% · {mv.borderlineCount} borderline
                            </p>
                          </>
                        )}
                      </div>

                      <div className="rounded-xl border border-black/[0.06] bg-white px-3.5 py-2.5">
                        <p className="text-[10.5px] font-medium text-[#64748B]">Question Flow (Q1→Qn)</p>
                        <p
                          className={`mt-0.5 font-mono text-sm font-bold tabular-nums ${
                            mv.flowTone === 'positive'
                              ? 'text-[#137333]'
                              : mv.flowTone === 'warning'
                                ? 'text-[#B06000]'
                                : 'text-[#1967D2]'
                          }`}
                        >
                          {mv.flowLabel}
                        </p>
                        <p className="mt-0.5 font-mono text-[10.5px] text-[#64748B] tabular-nums">
                          {mv.earlyAccPct !== null && mv.lateAccPct !== null
                            ? `Early ${mv.earlyAccPct}% → Late ${mv.lateAccPct}%`
                            : 'Awaiting item data'}
                        </p>
                      </div>

                      <div className="rounded-xl border border-black/[0.06] bg-white px-3.5 py-2.5">
                        <p className="text-[10.5px] font-medium text-[#64748B]">Pace vs. Precision</p>
                        <p className="mt-0.5 font-mono text-sm font-bold text-[#0F172A] tabular-nums">
                          {mv.paceLabel}
                        </p>
                        <p className="mt-0.5 font-mono text-[10.5px] text-[#64748B] tabular-nums">
                          {mv.paceCorrelationR !== null
                            ? `Pearson r = ${mv.paceCorrelationR >= 0 ? '+' : ''}${mv.paceCorrelationR}`
                            : `Std Dev ±${mv.stdDevPct}%`}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Bullet Gauge (Class Avg vs Highest vs Max Marks) + Cohort Insights */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6 apple-card-static p-5 space-y-4">
                  <h4 className="font-display text-base font-bold text-[#0F172A]">
                    Class Marks vs. Maximum &amp; Pass Benchmark
                  </h4>
                  <BulletGaugeBar
                    label="Class Mean Marks"
                    value={sessionCohortAnalytics.classAvgMarks}
                    maxValue={sessionCohortAnalytics.maxMarks}
                    classAvgValue={round1(
                      (sessionCohortAnalytics.maxMarks *
                        (sessionCohortAnalytics.ex.passingPercentage ?? 40)) /
                        100
                    )}
                    color={GOOGLE_PALETTE.blue}
                  />
                  <BulletGaugeBar
                    label="Top Ranker Marks"
                    value={sessionCohortAnalytics.highestMarks}
                    maxValue={sessionCohortAnalytics.maxMarks}
                    classAvgValue={sessionCohortAnalytics.classAvgMarks}
                    color={GOOGLE_PALETTE.green}
                  />
                  <div data-pdf-chart="session-scatter">
                    <ScatterPlotChart
                      passThresholdPct={sessionCohortAnalytics.ex.passingPercentage ?? 40}
                      points={sessionCohortAnalytics.rankedCandidates
                        .filter((r) => r.durationMin > 0)
                        .map((r) => ({
                          id: r.sub.id,
                          label: `${r.sub.studentName} (#${r.rank})`,
                          xMinutes: r.durationMin,
                          yPct: r.pct,
                          passed: r.passed,
                        }))}
                    />
                  </div>
                </div>

                <div className="lg:col-span-6 apple-card-static p-5 space-y-3">
                  <h4 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#4285F4]" />
                    Session Cohort Intelligence Feed
                  </h4>
                  <div className="space-y-2.5">
                    {sessionCohortAnalytics.sessionInsights.map((ins) => (
                      <div
                        key={ins.id}
                        className={`rounded-xl border p-3 text-xs space-y-1 ${INSIGHT_TONE_CLASSES[ins.tone]}`}
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold">
                          <span>{ins.headline}</span>
                          {ins.metric && (
                            <span className="font-mono text-[11px] tabular-nums shrink-0">
                              {ins.metric}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] opacity-90">{ins.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3D Cohort Trio: Pass/Fail Donut + Grade Columns + Histogram */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div data-pdf-chart="session-pass-donut" className="lg:col-span-4 apple-card-static p-5 space-y-3">
                  <h4 className="font-display text-sm font-bold text-[#0F172A]">
                    3D Session Pass / Fail Split
                  </h4>
                  <Chart3DDonut
                    centerPrimary={`${sessionCohortAnalytics.passRate}%`}
                    centerSecondary="Pass Rate"
                    slices={[
                      {
                        label: 'Passed',
                        value: sessionCohortAnalytics.passCount,
                        color: GOOGLE_PALETTE.green,
                      },
                      {
                        label: 'Below Pass',
                        value: sessionCohortAnalytics.failCount,
                        color: GOOGLE_PALETTE.red,
                      },
                    ]}
                  />
                </div>

                <div data-pdf-chart="session-grade-3d" className="lg:col-span-4 apple-card-static p-5 space-y-3">
                  <h4 className="font-display text-sm font-bold text-[#0F172A]">
                    3D Session Grade Columns
                  </h4>
                  <Chart3DBarGroup
                    height={225}
                    showLegend={false}
                    data={GRADE_ORDER.map((g) => ({
                      label: g,
                      values: [
                        {
                          seriesName: 'Students',
                          value: sessionCohortAnalytics.gradeCounts[g],
                          color: GRADE_COLORS[g],
                        },
                      ],
                    }))}
                  />
                </div>

                <div data-pdf-chart="session-buckets-3d" className="lg:col-span-4 apple-card-static p-5 space-y-3">
                  <h4 className="font-display text-sm font-bold text-[#0F172A]">
                    3D Session Score Brackets
                  </h4>
                  <Chart3DBarGroup
                    height={225}
                    showLegend={false}
                    data={sessionCohortAnalytics.scoreBuckets.map((b) => ({
                      label: b.label,
                      values: [{ seriesName: 'Candidates', value: b.count, color: b.color }],
                    }))}
                  />
                </div>
              </div>

              {/* Cohort Q1..Qn Snake Flow + Topic Radar (placed directly above Bubble Map) */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div data-pdf-chart="session-snake" className="xl:col-span-7 apple-card-static p-5 space-y-3">
                  <div>
                    <h4 className="font-display text-base font-bold text-[#0F172A]">
                      Cohort Q1–Qn Serpentine Difficulty Flow
                    </h4>
                    <p className="text-xs text-[#64748B]">
                      Class accuracy % progression across sequential test questions
                    </p>
                  </div>
                  <SnakeTrajectoryChart nodes={sessionCohortAnalytics.cohortQuestionSnakeNodes} />
                </div>

                <div data-pdf-chart="session-topic-radar" className="xl:col-span-5 apple-card-static p-5 space-y-3">
                  <div>
                    <h4 className="font-display text-base font-bold text-[#0F172A]">
                      Topic Skill Radar (Class Mean vs. 75% Target)
                    </h4>
                    <p className="text-xs text-[#64748B]">
                      Cohort mastery across topics included in this examination
                    </p>
                  </div>
                  <RadarStrengthChart
                    axes={sessionCohortAnalytics.topicRadarAxes}
                    primaryLabel="Class Avg %"
                    benchmarkLabel="Target 75%"
                  />
                </div>
              </div>

              {/* Full-Test Question Intelligence Map + Sankey + Waterfall + Quadrant */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div data-pdf-chart="session-bubble" className="lg:col-span-7 apple-card-static p-5 space-y-3">
                  <div>
                    <h4 className="font-display text-base font-bold text-[#0F172A]">
                      Cohort Question Intelligence Bubble Map (Q1–Qn)
                    </h4>
                    <p className="text-xs text-[#64748B]">
                      Click any bubble to inspect cohort accuracy, avg marks &amp; question prompt
                    </p>
                  </div>
                  <QuestionBubbleMap items={sessionCohortAnalytics.cohortIntel.questionItems} />
                </div>

                <div data-pdf-chart="session-sankey" className="lg:col-span-5 apple-card-static p-5 space-y-3">
                  <div>
                    <h4 className="font-display text-base font-bold text-[#0F172A]">
                      Entire Test Answer Behaviour Flow
                    </h4>
                    <p className="text-xs text-[#64748B]">
                      All candidate responses tracked across attempted, skipped &amp; evaluated states
                    </p>
                  </div>
                  <SankeyBehaviourFlow {...sessionCohortAnalytics.cohortIntel.behaviourCounts} />
                </div>

                <div data-pdf-chart="session-waterfall" className="lg:col-span-6 apple-card-static p-5 space-y-3">
                  <div>
                    <h4 className="font-display text-base font-bold text-[#0F172A]">
                      Topic / Question Type Contribution to Class Mean
                    </h4>
                    <p className="text-xs text-[#64748B]">
                      Average cohort marks contributed by each topic or question type
                    </p>
                  </div>
                  <MarksWaterfallChart steps={sessionCohortAnalytics.cohortIntel.waterfallSteps} />
                </div>

                <div data-pdf-chart="session-quadrant" className="lg:col-span-6 apple-card-static p-5 space-y-3">
                  <div>
                    <h4 className="font-display text-base font-bold text-[#0F172A]">
                      Candidate Speed vs. Accuracy Matrix
                    </h4>
                    <p className="text-xs text-[#64748B]">
                      Every candidate plotted — click any dot to switch or open in a new tab
                    </p>
                    {sessionStudentAction?.sourceId === 'quadrant-session' && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-[#4285F4]/25 bg-[#E8F0FE]/60 px-3 py-1.5 text-xs">
                        <span className="font-semibold text-[#0F172A]">
                          {sessionStudentAction.name}
                        </span>
                        {renderSessionStudentChoiceBar(
                          sessionStudentAction.studentKey,
                          sessionStudentAction.name,
                          sessionStudentAction.registerNumber
                        )}
                      </div>
                    )}
                  </div>
                  <SpeedAccuracyQuadrant
                    points={sessionCohortAnalytics.cohortIntel.quadrantPoints}
                    onPointClick={(pt) => {
                      const regOrId = pt.id.split('::')[0];
                      const match = studentProfiles.find(
                        (s) =>
                          s.registerNumber.trim().toLowerCase() === regOrId.trim().toLowerCase() ||
                          s.key === regOrId
                      );
                      if (match) {
                        toggleSessionStudentAction({
                          sourceId: 'quadrant-session',
                          studentKey: match.key,
                          name: match.name,
                          registerNumber: match.registerNumber,
                        });
                      }
                    }}
                  />
                </div>
              </div>

              {/* Session Candidate Stress Level & Stress Management Analysis */}
              <div className="apple-card-static p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FCE8E6] text-[#C5221F] shrink-0">
                      <HeartPulse className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="font-display text-base font-bold text-[#0F172A]">
                        Session Stress Level &amp; Stress Management Analysis
                      </h4>
                      <p className="text-xs text-[#64748B]">
                        Inter-question solve pacing transitions, error bounce-back &amp; composure tiers — switch view or open any student in a new tab
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-semibold">
                    <span className="rounded-lg border border-[#4285F4]/30 bg-[#E8F0FE] px-2.5 py-1 text-[#1967D2]">
                      Avg Stress: {sessionCohortAnalytics.sessionStress.avgStressScore}/100 (
                      {sessionCohortAnalytics.sessionStress.avgStressBand})
                    </span>
                    <span className="rounded-lg border border-[#34A853]/30 bg-[#E6F4EA] px-2.5 py-1 text-[#137333]">
                      Mean Composure: {sessionCohortAnalytics.sessionStress.avgManagementScore}/100
                    </span>
                  </div>
                </div>

                {sessionCohortAnalytics.sessionStress.studentRows.length > 0 && (
                  <div className="overflow-x-auto max-h-72 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-white z-10">
                        <tr className="border-b border-black/[0.08] text-[#64748B] font-medium">
                          <th className="py-2 pr-3">Student</th>
                          <th className="py-2 pr-3">Reg. No.</th>
                          <th className="py-2 pr-3 text-right">Stress Level</th>
                          <th className="py-2 pr-3">Management Ability</th>
                          <th className="py-2 pr-3 text-right">Pace Swing</th>
                          <th className="py-2 pr-3 text-right">Recovery</th>
                          <th className="py-2 pr-3 text-right">Rushes / Stalls</th>
                          <th className="py-2 text-right">Profile</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.06]">
                        {sessionCohortAnalytics.sessionStress.studentRows.map((row, idx) => (
                          <tr key={`${row.studentKey}-${idx}`} className="hover:bg-[#F8FAFC] transition-colors">
                            <td className="py-2 pr-3">
                              {renderSessionStudentTrigger({
                                sourceId: `stress-${row.studentKey}-${idx}`,
                                studentKey: row.studentKey,
                                name: row.name,
                                registerNumber: row.registerNumber,
                              })}
                            </td>
                            <td className="py-2 pr-3 font-mono text-[#64748B]">
                              {row.registerNumber}
                            </td>
                            <td className="py-2 pr-3 text-right font-mono font-semibold tabular-nums">
                              <span
                                className={
                                  row.stressTone === 'positive'
                                    ? 'text-[#137333]'
                                    : row.stressTone === 'info'
                                      ? 'text-[#1967D2]'
                                      : row.stressTone === 'warning'
                                        ? 'text-[#B06000]'
                                        : 'text-[#C5221F]'
                                }
                              >
                                {row.stressLevelScore} ({row.stressBand})
                              </span>
                            </td>
                            <td className="py-2 pr-3">
                              <span className="font-semibold text-[#0F172A]">
                                {row.managementAbilityScore}%
                              </span>{' '}
                              <span className="text-[11px] text-[#64748B]">
                                · {row.managementTier}
                              </span>
                            </td>
                            <td className="py-2 pr-3 text-right font-mono text-[#475569] tabular-nums">
                              {row.avgTransitionSwingSec > 0 ? `±${row.avgTransitionSwingSec}s` : '—'}
                            </td>
                            <td className="py-2 pr-3 text-right font-mono font-semibold text-[#137333] tabular-nums">
                              {row.errorRecoveryRate}%
                            </td>
                            <td className="py-2 pr-3 text-right font-mono text-[#64748B] tabular-nums">
                              {row.panicRushErrorCount} / {row.overtimeStallCount}
                            </td>
                            <td className="py-2 text-right">
                              <span className="inline-flex items-center gap-1 justify-end">
                                <button
                                  type="button"
                                  onClick={() => jumpToStudent(row.studentKey)}
                                  className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] border border-[#4285F4]/30 px-2 py-0.5 text-[10.5px] font-semibold text-[#1967D2] hover:bg-[#D2E3FC] transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <ArrowUpRight className="h-3 w-3 shrink-0" />
                                  Switch
                                </button>
                                <a
                                  href={buildStudentNewTabHref(
                                    row.studentKey,
                                    row.registerNumber,
                                    row.name
                                  )}
                                  target="_blank"
                                  rel="noopener"
                                  onMouseDown={(e) => {
                                    touchAuthSession();
                                    e.currentTarget.href = buildStudentNewTabHref(
                                      row.studentKey,
                                      row.registerNumber,
                                      row.name
                                    );
                                  }}
                                  onClick={(e) => {
                                    touchAuthSession();
                                    e.currentTarget.href = buildStudentNewTabHref(
                                      row.studentKey,
                                      row.registerNumber,
                                      row.name
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] border border-[#34A853]/35 px-2 py-0.5 text-[10.5px] font-semibold text-[#137333] hover:bg-[#CEEAD6] transition-colors whitespace-nowrap"
                                >
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                  New Tab
                                </a>
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Complete Searchable Session Leaderboard */}
              <div className="apple-card-static p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-display text-base font-bold text-[#0F172A]">
                      Full Session Cohort Leaderboard ({filteredSessionTableRows.length})
                    </h4>
                    <p className="text-xs text-[#64748B]">
                      Click any student name to switch directly to their Student Wise intelligence dashboard
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="h-3.5 w-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={sessionSearchQuery}
                      onChange={(e) => setSessionSearchQuery(e.target.value)}
                      placeholder="Filter candidate or grade…"
                      className="w-full rounded-xl border border-black/[0.1] bg-white pl-8 pr-3 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4285F4] focus:outline-none"
                    />
                  </div>
                </div>

                {filteredSessionTableRows.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#64748B]">
                    No candidates match your current search or filter criteria.
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-white z-10">
                        <tr className="border-b border-black/[0.08] text-[#64748B] font-medium">
                          <th className="py-2 pr-3">Rank</th>
                          <th className="py-2 pr-3">Student Name</th>
                          <th className="py-2 pr-3">Register No.</th>
                          <th className="py-2 pr-3 text-right">Marks</th>
                          <th className="py-2 pr-3 text-right">Score %</th>
                          <th className="py-2 pr-3 text-right">Duration</th>
                          <th className="py-2 pr-3 text-center">Grade</th>
                          <th className="py-2 text-right">Result</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/[0.06]">
                        {filteredSessionTableRows.map((row) => (
                          <tr key={row.sub.id} className="hover:bg-[#F8FAFC] transition-colors">
                            <td className="py-2.5 pr-3 font-mono font-bold text-[#475569] tabular-nums">
                              #{row.rank}
                            </td>
                            <td className="py-2.5 pr-3">
                              {renderSessionStudentTrigger({
                                sourceId: `lb-${row.sub.id}`,
                                studentKey: row.studentKey,
                                name: row.sub.studentName,
                                registerNumber: row.sub.registerNumber,
                              })}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[#64748B]">
                              {row.sub.registerNumber}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono font-semibold text-[#0F172A] tabular-nums">
                              {row.marks}/{row.maxMarks}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono font-bold text-[#1967D2] tabular-nums">
                              {row.pct}%
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono text-[#64748B] tabular-nums">
                              {row.durationMin}m
                            </td>
                            <td className="py-2.5 pr-3 text-center font-mono font-bold text-[#0F172A]">
                              {row.grade}
                            </td>
                            <td className="py-2.5 text-right font-semibold">
                              <span
                                className={row.passed ? 'text-[#137333]' : 'text-[#C5221F]'}
                              >
                                {row.passed ? 'Passed' : 'Needs Support'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Separate Passed Students & Failed Students Lists */}
              {(() => {
                const passThreshold = sessionCohortAnalytics.ex.passingPercentage ?? 40;
                const passedList = sessionCohortAnalytics.rankedCandidates.filter((r) => r.passed);
                const failedList = sessionCohortAnalytics.rankedCandidates.filter((r) => !r.passed);

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {/* Passed Students List */}
                    <div className="apple-card-static p-5 border-t-4 border-t-[#34A853] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-[#34A853] shrink-0" />
                          <div>
                            <h4 className="font-display text-sm sm:text-base font-bold text-[#0F172A]">
                              Passed Students ({passedList.length})
                            </h4>
                            <p className="text-[11px] text-[#64748B]">
                              Candidates meeting or exceeding the ≥{passThreshold}% pass benchmark
                            </p>
                          </div>
                        </div>
                        <span className="rounded-lg border border-[#34A853]/30 bg-[#E6F4EA] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#137333] tabular-nums shrink-0">
                          {sessionCohortAnalytics.passRate}% Pass
                        </span>
                      </div>

                      {passedList.length === 0 ? (
                        <p className="py-6 text-center text-xs text-[#64748B]">
                          No candidates passed the threshold in this examination session.
                        </p>
                      ) : (
                        <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="sticky top-0 bg-white z-10">
                              <tr className="border-b border-black/[0.08] text-[#64748B] font-medium">
                                <th className="py-2 pr-2.5">Rank</th>
                                <th className="py-2 pr-2.5">Student Name</th>
                                <th className="py-2 pr-2.5">Reg. No.</th>
                                <th className="py-2 pr-2.5 text-right">Marks</th>
                                <th className="py-2 pr-2.5 text-right">Score %</th>
                                <th className="py-2 text-center">Grade</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-black/[0.06]">
                              {passedList.map((row) => (
                                <tr key={row.sub.id} className="hover:bg-[#E6F4EA]/35 transition-colors">
                                  <td className="py-2 pr-2.5 font-mono font-bold text-[#475569] tabular-nums">
                                    #{row.rank}
                                  </td>
                                  <td className="py-2 pr-2.5">
                                    {renderSessionStudentTrigger({
                                      sourceId: `passed-${row.sub.id}`,
                                      studentKey: row.studentKey,
                                      name: row.sub.studentName,
                                      registerNumber: row.sub.registerNumber,
                                      className:
                                        'inline-flex items-center gap-1 font-semibold text-[#137333] hover:underline text-left cursor-pointer',
                                    })}
                                  </td>
                                  <td className="py-2 pr-2.5 font-mono text-[#64748B]">
                                    {row.sub.registerNumber}
                                  </td>
                                  <td className="py-2 pr-2.5 text-right font-mono font-semibold text-[#0F172A] tabular-nums">
                                    {row.marks}/{row.maxMarks}
                                  </td>
                                  <td className="py-2 pr-2.5 text-right font-mono font-bold text-[#137333] tabular-nums">
                                    {row.pct}%
                                  </td>
                                  <td className="py-2 text-center font-mono font-bold text-[#0F172A]">
                                    {row.grade}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Failed Students List */}
                    <div className="apple-card-static p-5 border-t-4 border-t-[#EA4335] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4 text-[#EA4335] shrink-0" />
                          <div>
                            <h4 className="font-display text-sm sm:text-base font-bold text-[#0F172A]">
                              Failed Students ({failedList.length})
                            </h4>
                            <p className="text-[11px] text-[#64748B]">
                              Candidates below the {passThreshold}% pass mark requiring academic follow-up
                            </p>
                          </div>
                        </div>
                        <span className="rounded-lg border border-[#EA4335]/30 bg-[#FCE8E6] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#C5221F] tabular-nums shrink-0">
                          {round1(100 - sessionCohortAnalytics.passRate)}% Below Pass
                        </span>
                      </div>

                      {failedList.length === 0 ? (
                        <p className="py-6 text-center text-xs text-[#137333] font-medium">
                          All submitted candidates passed this examination session.
                        </p>
                      ) : (
                        <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="sticky top-0 bg-white z-10">
                              <tr className="border-b border-black/[0.08] text-[#64748B] font-medium">
                                <th className="py-2 pr-2.5">Rank</th>
                                <th className="py-2 pr-2.5">Student Name</th>
                                <th className="py-2 pr-2.5">Reg. No.</th>
                                <th className="py-2 pr-2.5 text-right">Marks</th>
                                <th className="py-2 pr-2.5 text-right">Score %</th>
                                <th className="py-2 text-right">Gap to Pass</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-black/[0.06]">
                              {failedList.map((row) => (
                                <tr key={row.sub.id} className="hover:bg-[#FCE8E6]/35 transition-colors">
                                  <td className="py-2 pr-2.5 font-mono font-bold text-[#475569] tabular-nums">
                                    #{row.rank}
                                  </td>
                                  <td className="py-2 pr-2.5">
                                    {renderSessionStudentTrigger({
                                      sourceId: `failed-${row.sub.id}`,
                                      studentKey: row.studentKey,
                                      name: row.sub.studentName,
                                      registerNumber: row.sub.registerNumber,
                                      className:
                                        'inline-flex items-center gap-1 font-semibold text-[#C5221F] hover:underline text-left cursor-pointer',
                                    })}
                                  </td>
                                  <td className="py-2 pr-2.5 font-mono text-[#64748B]">
                                    {row.sub.registerNumber}
                                  </td>
                                  <td className="py-2 pr-2.5 text-right font-mono font-semibold text-[#0F172A] tabular-nums">
                                    {row.marks}/{row.maxMarks}
                                  </td>
                                  <td className="py-2 pr-2.5 text-right font-mono font-bold text-[#C5221F] tabular-nums">
                                    {row.pct}%
                                  </td>
                                  <td className="py-2 text-right font-mono text-[#C5221F] tabular-nums">
                                    -{round1(Math.max(0, passThreshold - row.pct))}%
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Session Question-Wise Timing, Correct / Wrong / Skipped Counts & Student Response Audit */}
              <SessionQuestionBreakdownPanel
                items={sessionCohortAnalytics.questionBreakdown.items}
                evaluatedSubmissionCount={
                  sessionCohortAnalytics.questionBreakdown.evaluatedSubmissionCount
                }
                summaryOnlySubmissionCount={
                  sessionCohortAnalytics.questionBreakdown.summaryOnlySubmissionCount
                }
                title="Session Question Analysis & Student Responses"
                actionLabel="Open Student Profile"
                onInspectStudent={(stu) => jumpToStudent(stu.studentKey)}
                buildStudentNewTabUrl={(stu) =>
                  buildStudentNewTabHref(stu.studentKey, stu.registerNumber, stu.name)
                }
              />
            </>
          )}
        </div>
      )}

      {pdfCustomizerTarget && (
        <PdfExportCustomizerModal
          open={pdfCustomizerTarget !== null}
          level={pdfCustomizerTarget}
          scopeLabel={
            pdfCustomizerTarget === 'student' && studentFilteredProfile
              ? `${studentFilteredProfile.name} (${studentFilteredProfile.registerNumber})`
              : pdfCustomizerTarget === 'session' && sessionCohortAnalytics
                ? `${sessionCohortAnalytics.ex.testCode || 'EXAM'} · ${sessionCohortAnalytics.ex.title}`
                : activeFilterLabels.length > 0
                  ? activeFilterLabels.join(' · ')
                  : 'All Departments, Subjects & Sessions'
          }
          preview={activePdfPreviewPayload}
          charts={pdfPreviewCharts}
          capturingCharts={capturingPreviewCharts}
          history={pdfHistories[pdfCustomizerTarget]}
          isExporting={isExportingPdf !== null}
          onChangeHistory={(next) =>
            setPdfHistories((prev) => ({ ...prev, [pdfCustomizerTarget]: next }))
          }
          onUndo={() =>
            setPdfHistories((prev) => ({
              ...prev,
              [pdfCustomizerTarget]: undoPdfHistory(prev[pdfCustomizerTarget]),
            }))
          }
          onRedo={() =>
            setPdfHistories((prev) => ({
              ...prev,
              [pdfCustomizerTarget]: redoPdfHistory(prev[pdfCustomizerTarget]),
            }))
          }
          onClose={() => setPdfCustomizerTarget(null)}
          onConfirmExport={() =>
            void runPdfExportForLevel(
              pdfCustomizerTarget,
              pdfHistories[pdfCustomizerTarget].present
            )
          }
        />
      )}
    </div>
  );
};
