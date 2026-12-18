import type { AdminExamSummary } from '../../../services/api';
import {
  getEffectiveExamTotalMarks,
  getSubmissionAnswerForQuestion,
  isSubmissionCountedAsOfficial,
} from '../../../services/evaluationEngine';
import type { LogbookEntry, Question, QuestionResponseRecord, Submission } from '../../../types';

function canonicalStudentId(raw: string | undefined | null): string {
  return String(raw || '')
    .trim()
    .replace(/[\s_-]+/g, '')
    .toLowerCase();
}

function getEffectiveQuestionsForSubmission(
  ex: AdminExamSummary,
  sub: Submission
): Question[] {
  if (ex.questions && ex.questions.length > 0) {
    return ex.questions;
  }
  const keys = Object.keys(sub.answers || {}).sort((a, b) => {
    const na = Number(a.replace(/\D+/g, '')) || 0;
    const nb = Number(b.replace(/\D+/g, '')) || 0;
    return na - nb || a.localeCompare(b);
  });
  if (keys.length === 0) return [];
  const maxRef = getEffectiveExamTotalMarks(ex) || sub.maxMarks || keys.length;
  const perQMarks = keys.length > 0 ? Number((maxRef / keys.length).toFixed(2)) : 1;
  return keys.map((qKey, idx) => ({
    id: qKey,
    type: 'single_choice',
    topic: sub.answers?.[qKey]?.topic || ex.subject || 'General',
    prompt: `${qKey} (${ex.title})`,
    options: [],
    correctOptionIds: [],
    marks: perQMarks,
    negativeMarks: 0,
    order: idx + 1,
  }));
}

export interface DashboardStudentProfile {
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

export type GradeLetter = 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';
export type AwardTier = 'Gold' | 'Silver' | 'Bronze';

export interface StudentDNADimensions {
  accuracy: number;
  speed: number;
  problemSolving: number;
  logicalReasoning: number;
  conceptual: number;
  consistency: number;
}

export interface StudentAward {
  id: string;
  title: string;
  category:
    | 'Speed & Time'
    | 'Accuracy & Logic'
    | 'Question Specialist'
    | 'Consistency & Discipline'
    | 'Knowledge & Concept'
    | 'Exam Strategy'
    | 'Subject Mastery'
    | 'Special Recognition';
  tier: AwardTier;
  scope: 'Overall' | 'Session';
  reason: string;
  metricBadge: string;
}

export interface ImprovementGap {
  id: string;
  title: string;
  severity: 'high' | 'moderate';
  actualLabel: string;
  referenceLabel: string;
  recommendation: string;
}

export interface QuestionIntelligenceItem {
  id: string;
  qNum: number;
  examId: string;
  examTitle: string;
  testCode: string;
  topic: string;
  typeLabel: string;
  prompt: string;
  maxMarks: number;
  marksObtained: number;
  accuracyPct: number;
  timeSec: number;
  expectedTimeSec: number;
  status: 'correct' | 'partial' | 'incorrect' | 'skipped' | 'pending';
  attemptsCount?: number;
}

export interface IntelligenceInsightItem {
  id: string;
  tone: 'positive' | 'warning' | 'info' | 'critical';
  headline: string;
  detail: string;
  metric?: string;
}

export type StressLevelBand = 'Low Stress' | 'Moderate Load' | 'Elevated Pressure' | 'High Strain';
export type StressManagementTier =
  | 'Composure Master'
  | 'Steady Under Pressure'
  | 'Adaptive Balancer'
  | 'Pressure Sensitive';

export interface QuestionStressPoint {
  id: string;
  qNum: number;
  label: string;
  testCode: string;
  topic: string;
  timeSec: number;
  expectedSec: number;
  timeDeltaPrevSec: number | null;
  status: 'correct' | 'partial' | 'incorrect' | 'skipped' | 'pending';
  accuracyPct: number;
  stressScore: number;
  pressureDriver: string;
}

export interface StudentStressProfile {
  stressLevelScore: number;
  stressBand: StressLevelBand;
  stressTone: 'positive' | 'info' | 'warning' | 'critical';
  managementAbilityScore: number;
  managementTier: StressManagementTier;
  managementSummary: string;
  pacingStabilityScore: number;
  errorRecoveryRate: number;
  pressureAccuracyScore: number;
  rushControlScore: number;
  avgTransitionSwingSec: number;
  maxTimeSpikeSec: number;
  panicRushErrorCount: number;
  overtimeStallCount: number;
  postErrorRecoveryCount: number;
  postErrorOpportunityCount: number;
  timelinePoints: QuestionStressPoint[];
  coachingTip: string;
}

export interface CohortStressStudentRow {
  studentKey: string;
  name: string;
  registerNumber: string;
  meanPct: number;
  stressLevelScore: number;
  stressBand: StressLevelBand;
  stressTone: 'positive' | 'info' | 'warning' | 'critical';
  managementAbilityScore: number;
  managementTier: StressManagementTier;
  avgTransitionSwingSec: number;
  errorRecoveryRate: number;
  panicRushErrorCount: number;
  overtimeStallCount: number;
}

export interface CohortStressSummary {
  evaluatedStudents: number;
  avgStressScore: number;
  avgStressBand: StressLevelBand;
  avgManagementScore: number;
  avgManagementTier: StressManagementTier;
  totalPanicRushes: number;
  totalOvertimeStalls: number;
  tierCounts: Record<StressManagementTier, number>;
  bandCounts: Record<StressLevelBand, number>;
  studentRows: CohortStressStudentRow[];
}

export interface StudentIntelligenceReport {
  performanceIndex: number;
  indexDelta: number;
  accuracyPct: number;
  avgSpeedSecPerQuestion: number;
  avgDurationMin: number;
  bestPct: number;
  bestExamTitle: string;
  meanPct: number;
  stdDev: number;
  consistencyLabel: string;
  improvementDelta: number;
  passStreak: number;
  dna: StudentDNADimensions;
  cohortDnaBenchmark: StudentDNADimensions;
  personalityTitle: string;
  personalitySummary: string;
  learningBehaviour: string[];
  strengths: string[];
  awards: StudentAward[];
  gaps: ImprovementGap[];
  actionPlan: string[];
  insights: IntelligenceInsightItem[];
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
  forecast: {
    labels: string[];
    actuals: number[];
    projectedNext: number | null;
    lowerBound: number | null;
    upperBound: number | null;
  };
  stressProfile: StudentStressProfile;
}

export const GRADE_ORDER: GradeLetter[] = ['A+', 'A', 'B', 'C', 'D', 'F'];

export function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function clampPct(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val * 10) / 10));
}

export function computeGrade(pct: number, passPct = 40): GradeLetter {
  if (pct < passPct) return 'F';
  if (pct >= 90) return 'A+';
  if (pct >= 80) return 'A';
  if (pct >= 70) return 'B';
  if (pct >= 60) return 'C';
  return 'D';
}

export function resolveEffectivePct(sub: Submission, exam?: AdminExamSummary): number {
  const effectiveExamMarks = exam ? getEffectiveExamTotalMarks(exam) : 0;
  const maxMarks =
    sub.maxMarks > 0 ? sub.maxMarks : effectiveExamMarks > 0 ? effectiveExamMarks : 0;
  if (maxMarks > 0) {
    const computed = (Number(sub.totalMarksObtained || 0) / maxMarks) * 100;
    return clampPct(computed);
  }
  return clampPct(Number(sub.percentage || 0));
}

export function resolvePassed(sub: Submission, exam?: AdminExamSummary): boolean {
  const pct = resolveEffectivePct(sub, exam);
  const threshold = exam?.passingPercentage ?? 40;
  return pct >= threshold;
}

export function formatQuestionTypeLabel(q: Question): string {
  if (q.topic && q.topic.trim()) return q.topic.trim();
  switch (q.type) {
    case 'single_choice':
      return 'Single Choice';
    case 'multiple_choice':
      return 'Multiple Choice';
    case 'true_false':
      return 'True / False';
    case 'short_answer':
      return 'Short Answer';
    case 'descriptive':
      return 'Descriptive';
    default:
      return 'General';
  }
}

export function classifyResponseStatus(
  q: Question,
  rec?: QuestionResponseRecord
): 'correct' | 'partial' | 'incorrect' | 'skipped' | 'pending' {
  if (!rec || rec.evaluationState === 'unanswered') return 'skipped';
  if (rec.evaluationState === 'pending_manual') return 'pending';
  const maxM = Math.max(0, q.marks || 0);
  const awarded = rec.marksAwarded ?? 0;
  if (rec.isCorrect === true || (maxM > 0 && awarded >= maxM)) return 'correct';
  if (awarded > 0 && awarded < maxM) return 'partial';
  return 'incorrect';
}

export function computeLinearForecast(values: number[]): {
  projectedNext: number | null;
  lowerBound: number | null;
  upperBound: number | null;
} {
  if (values.length < 2) {
    return {
      projectedNext: values.length === 1 ? round1(values[0]) : null,
      lowerBound: null,
      upperBound: null,
    };
  }
  const n = values.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;
  const rawNext = intercept + slope * n;

  // Residual standard error for cautious confidence interval
  let errSum = 0;
  for (let i = 0; i < n; i++) {
    const pred = intercept + slope * i;
    errSum += Math.pow(values[i] - pred, 2);
  }
  const stdErr = Math.sqrt(errSum / Math.max(1, n - 1));
  const margin = Math.max(4, Math.min(18, round1(stdErr * 1.15)));
  const projectedNext = clampPct(rawNext);
  return {
    projectedNext,
    lowerBound: clampPct(projectedNext - margin),
    upperBound: clampPct(projectedNext + margin),
  };
}

export function classifyStressBand(score: number): {
  band: StressLevelBand;
  tone: 'positive' | 'info' | 'warning' | 'critical';
} {
  if (score <= 28) return { band: 'Low Stress', tone: 'positive' };
  if (score <= 52) return { band: 'Moderate Load', tone: 'info' };
  if (score <= 72) return { band: 'Elevated Pressure', tone: 'warning' };
  return { band: 'High Strain', tone: 'critical' };
}

export function classifyManagementTier(score: number): StressManagementTier {
  if (score >= 78) return 'Composure Master';
  if (score >= 62) return 'Steady Under Pressure';
  if (score >= 45) return 'Adaptive Balancer';
  return 'Pressure Sensitive';
}

/**
 * Computes Stress Level & Stress Management Ability strictly from:
 * 1. Time taken to solve between consecutive problems (inter-problem Δt & time spikes)
 * 2. Answer outcomes (correct / partial / incorrect / skipped)
 * 3. Post-error recovery resilience & late-paper composure
 */
export function computeStudentStressProfile(params: {
  questionItems: QuestionIntelligenceItem[];
  studentSubs: Submission[];
  examById: Map<string, AdminExamSummary>;
  meanPct: number;
  stdDev: number;
  accuracyPct: number;
  behaviourCounts: {
    total: number;
    attempted: number;
    skipped: number;
    correct: number;
    partial: number;
    incorrect: number;
    pending: number;
  };
}): StudentStressProfile {
  const {
    questionItems,
    studentSubs,
    examById,
    meanPct,
    stdDev,
    accuracyPct,
    behaviourCounts,
  } = params;

  if (questionItems.length === 0 && studentSubs.length === 0) {
    return {
      stressLevelScore: 0,
      stressBand: 'Low Stress',
      stressTone: 'info',
      managementAbilityScore: 0,
      managementTier: 'Adaptive Balancer',
      managementSummary:
        'Complete at least one graded examination to generate stress & composure telemetry.',
      pacingStabilityScore: 0,
      errorRecoveryRate: 0,
      pressureAccuracyScore: 0,
      rushControlScore: 0,
      avgTransitionSwingSec: 0,
      maxTimeSpikeSec: 0,
      panicRushErrorCount: 0,
      overtimeStallCount: 0,
      postErrorRecoveryCount: 0,
      postErrorOpportunityCount: 0,
      timelinePoints: [],
      coachingTip: 'Telemetry activates automatically after the first completed test submission.',
    };
  }

  // Order question items chronologically by exam date, then qNum
  const orderedQuestions = [...questionItems].sort((a, b) => {
    const exA = examById.get(a.examId);
    const exB = examById.get(b.examId);
    const dA = (exA?.examDate || exA?.createdAt || '').slice(0, 10);
    const dB = (exB?.examDate || exB?.createdAt || '').slice(0, 10);
    const dateCmp = dA.localeCompare(dB);
    if (dateCmp !== 0) return dateCmp;
    if (a.examId !== b.examId) return a.examId.localeCompare(b.examId);
    return a.qNum - b.qNum;
  });

  // Group by examId to evaluate inter-problem transitions within each test
  const timelineAll: QuestionStressPoint[] = [];
  let transitionSwingSum = 0;
  let transitionCount = 0;
  let maxTimeSpikeSec = 0;
  let panicRushErrorCount = 0;
  let overtimeStallCount = 0;
  let postErrorOpportunityCount = 0;
  let postErrorRecoveryCount = 0;
  let pressureItemsCount = 0;
  let pressureAccSum = 0;
  let stressSum = 0;
  let timedItemCount = 0;

  // Estimate fallback per-question seconds if per-question timers are absent
  const fallbackSecPerExam = new Map<string, number>();
  for (const sub of studentSubs) {
    const ex = examById.get(sub.examId);
    const qN = Math.max(1, ex?.questions.length || 1);
    if (sub.totalTimeSpentSeconds > 0) {
      fallbackSecPerExam.set(sub.examId, Math.round(sub.totalTimeSpentSeconds / qN));
    }
  }

  const itemsByExam = new Map<string, QuestionIntelligenceItem[]>();
  for (const qi of orderedQuestions) {
    const arr = itemsByExam.get(qi.examId) || [];
    arr.push(qi);
    itemsByExam.set(qi.examId, arr);
  }

  for (const [examId, qList] of itemsByExam) {
    const totalInPaper = qList.length;
    let prevPoint: QuestionIntelligenceItem | null = null;
    let prevWasStrainTrigger = false;

    qList.forEach((qi, idx) => {
      const expSec = Math.max(20, qi.expectedTimeSec || 60);
      const effectiveTime = qi.timeSec > 0 ? qi.timeSec : fallbackSecPerExam.get(examId) || 0;
      const hasRealQTime = qi.timeSec > 0;
      if (hasRealQTime) timedItemCount++;

      const timeDeltaPrevSec =
        hasRealQTime && prevPoint && prevPoint.timeSec > 0
          ? Math.round(qi.timeSec - prevPoint.timeSec)
          : null;

      if (timeDeltaPrevSec !== null) {
        const absDelta = Math.abs(timeDeltaPrevSec);
        transitionSwingSum += absDelta;
        transitionCount++;
        if (absDelta > maxTimeSpikeSec) maxTimeSpikeSec = absDelta;
      }

      const ratio = effectiveTime > 0 ? effectiveTime / expSec : 1;
      const isRush = hasRealQTime && ratio < 0.55;
      const isOvertime = hasRealQTime && ratio > 1.55;
      const isLatePhase = totalInPaper >= 3 && idx >= Math.floor(totalInPaper * 0.65);

      let qStress = 18;
      // Time load contribution
      if (hasRealQTime) {
        if (ratio > 1.25) {
          qStress += Math.min(36, (ratio - 1.25) * 32);
        } else if (ratio < 0.45 && qi.status !== 'correct') {
          qStress += 26;
        } else {
          qStress += 4;
        }
      } else if (effectiveTime > 0 && ratio > 1.15) {
        qStress += Math.min(18, (ratio - 1.15) * 20);
      }

      // Inter-problem pacing jump between consecutive problems
      if (timeDeltaPrevSec !== null) {
        const swingRatio = Math.abs(timeDeltaPrevSec) / expSec;
        if (swingRatio > 0.65) {
          qStress += Math.min(20, (swingRatio - 0.65) * 22);
        }
      }

      // Outcome accuracy impact
      let driver = 'Composed Flow';
      if (qi.status === 'correct') {
        qStress -= 10;
        if (prevWasStrainTrigger) {
          postErrorOpportunityCount++;
          postErrorRecoveryCount++;
          driver = 'Error Recovery';
        } else if (isOvertime) {
          driver = 'Deliberate Solve';
        }
      } else if (qi.status === 'partial') {
        qStress += 12;
        if (prevWasStrainTrigger) postErrorOpportunityCount++;
        driver = isOvertime ? 'Heavy Friction' : 'Partial Recall';
      } else if (qi.status === 'incorrect') {
        qStress += 28;
        if (prevWasStrainTrigger) postErrorOpportunityCount++;
        if (isRush) {
          qStress += 14;
          panicRushErrorCount++;
          driver = 'Panic Rush Error';
        } else if (isOvertime) {
          qStress += 12;
          overtimeStallCount++;
          driver = 'Overtime Stall';
        } else {
          driver = 'Accuracy Slip';
        }
      } else if (qi.status === 'skipped') {
        qStress += 24;
        if (prevWasStrainTrigger) postErrorOpportunityCount++;
        if (isOvertime) {
          overtimeStallCount++;
          driver = 'Time-Out Skip';
        } else if (isRush) {
          panicRushErrorCount++;
          driver = 'Instant Skip';
        } else {
          driver = 'Skipped Under Load';
        }
      }

      // Residual carry-over pressure from immediately preceding wrong/skipped/stall item
      if (prevWasStrainTrigger) {
        qStress += 8;
      }

      if (isLatePhase || isOvertime) {
        pressureItemsCount++;
        pressureAccSum += qi.accuracyPct;
      }

      const clampedStress = clampPct(qStress);
      stressSum += clampedStress;

      timelineAll.push({
        id: qi.id,
        qNum: qi.qNum,
        label: `Q${qi.qNum}`,
        testCode: qi.testCode,
        topic: qi.topic,
        timeSec: effectiveTime,
        expectedSec: expSec,
        timeDeltaPrevSec,
        status: qi.status,
        accuracyPct: qi.accuracyPct,
        stressScore: clampedStress,
        pressureDriver: driver,
      });

      prevWasStrainTrigger =
        qi.status === 'incorrect' || qi.status === 'skipped' || (isOvertime && qi.status !== 'correct');
      prevPoint = qi;
    });
  }

  // Fallback computation if question-level items are unavailable (sheet-synced summary scores only)
  const hasQuestionDetail = timelineAll.length > 0;
  const avgTransitionSwingSec =
    transitionCount > 0 ? Math.round(transitionSwingSum / transitionCount) : 0;

  let totalDurationStrain = 0;
  if (studentSubs.length > 0) {
    const utilRatios = studentSubs
      .map((s) => {
        const alloc = Math.max(60, (examById.get(s.examId)?.durationMinutes || 30) * 60);
        return s.totalTimeSpentSeconds > 0 ? s.totalTimeSpentSeconds / alloc : 0;
      })
      .filter((r) => r > 0);
    if (utilRatios.length > 0) {
      const avgUtil = utilRatios.reduce((a, b) => a + b, 0) / utilRatios.length;
      if (avgUtil > 0.92) totalDurationStrain = Math.min(22, (avgUtil - 0.92) * 80);
      else if (avgUtil < 0.25 && accuracyPct < 60) totalDurationStrain = 24;
    }
  }

  let stressLevelScore = 30;
  if (hasQuestionDetail) {
    const baseAvgStress = stressSum / timelineAll.length;
    const errorRatio =
      behaviourCounts.total > 0
        ? (behaviourCounts.incorrect + behaviourCounts.skipped) / behaviourCounts.total
        : (100 - accuracyPct) / 100;
    const rushPenalty =
      timelineAll.length > 0 ? (panicRushErrorCount / timelineAll.length) * 35 : 0;
    const stallPenalty =
      timelineAll.length > 0 ? (overtimeStallCount / timelineAll.length) * 30 : 0;
    const swingPenalty =
      timedItemCount > 0 ? Math.min(18, (avgTransitionSwingSec / 45) * 14) : Math.min(12, stdDev * 0.6);

    stressLevelScore = clampPct(
      baseAvgStress * 0.58 +
        errorRatio * 26 +
        rushPenalty +
        stallPenalty +
        swingPenalty * 0.5 +
        totalDurationStrain * 0.35
    );
  } else {
    // Summary-only fallback using accuracy deficit + score volatility + duration pressure
    const deficit = Math.max(0, 100 - meanPct);
    const volatility = Math.min(25, stdDev * 1.1);
    stressLevelScore = clampPct(14 + deficit * 0.55 + volatility + totalDurationStrain * 0.5);
  }

  // Stress Management Sub-Scores (0..100, higher = calmer & more resilient)
  const expectedAvgSec =
    orderedQuestions.length > 0
      ? orderedQuestions.reduce((s, q) => s + Math.max(20, q.expectedTimeSec || 60), 0) /
        orderedQuestions.length
      : 60;

  const pacingStabilityScore =
    transitionCount > 0
      ? clampPct(100 - (avgTransitionSwingSec / Math.max(25, expectedAvgSec)) * 58)
      : clampPct(100 - stdDev * 2.1);

  const errorRecoveryRate =
    postErrorOpportunityCount > 0
      ? clampPct((postErrorRecoveryCount / postErrorOpportunityCount) * 100)
      : clampPct(accuracyPct * 0.85 + Math.max(0, 15 - stdDev * 0.6));

  const pressureAccuracyScore =
    pressureItemsCount > 0 ? clampPct(pressureAccSum / pressureItemsCount) : clampPct(accuracyPct);

  const rushControlScore =
    timelineAll.length > 0
      ? clampPct(100 - (panicRushErrorCount / Math.max(1, timelineAll.length)) * 180)
      : clampPct(accuracyPct * 0.8 + 18);

  const managementAbilityScore = clampPct(
    errorRecoveryRate * 0.3 +
      pacingStabilityScore * 0.25 +
      pressureAccuracyScore * 0.25 +
      rushControlScore * 0.2
  );

  const { band: stressBand, tone: stressTone } = classifyStressBand(stressLevelScore);
  const managementTier = classifyManagementTier(managementAbilityScore);

  // Build crisp summary & tailored coaching tip
  let managementSummary = '';
  if (managementTier === 'Composure Master') {
    managementSummary = `Demonstrates strong exam composure (${managementAbilityScore}/100): smooth pacing transitions${avgTransitionSwingSec > 0 ? ` (±${avgTransitionSwingSec}s)` : ''} and ${errorRecoveryRate}% bounce-back accuracy after setbacks.`;
  } else if (managementTier === 'Steady Under Pressure') {
    managementSummary = `Maintains steady control under timed conditions (${managementAbilityScore}/100), holding ${pressureAccuracyScore}% precision on high-load questions.`;
  } else if (managementTier === 'Adaptive Balancer') {
    managementSummary = `Moderately affected by tricky questions (${stressBand.toLowerCase()} at ${stressLevelScore}/100); pacing or accuracy fluctuates slightly after hard items.`;
  } else {
    managementSummary = `Heightened cognitive strain detected (${stressLevelScore}/100): ${panicRushErrorCount} rapid-error click(s) and ${overtimeStallCount} overtime stall(s) reduced recovery momentum.`;
  }

  let coachingTip = '';
  if (panicRushErrorCount >= 2 && rushControlScore < 72) {
    coachingTip =
      'Pause for 5 seconds before locking answers after a difficult problem to prevent cascade rush errors.';
  } else if (overtimeStallCount >= 2 && pacingStabilityScore < 70) {
    coachingTip =
      'Cap stubborn single-question stalls at 90 seconds, flag the item, and preserve energy for late-paper points.';
  } else if (postErrorOpportunityCount >= 2 && errorRecoveryRate < 55) {
    coachingTip =
      'Practice resetting focus immediately after tough questions—each new problem starts with a clean slate.';
  } else if (managementAbilityScore >= 78) {
    coachingTip =
      'Pacing discipline and post-error resilience are key strengths; maintain this calm rhythm in timed finals.';
  } else {
    coachingTip =
      'Use quick midpoint time checkpoints to keep inter-question solve pace steady through the final section.';
  }

  return {
    stressLevelScore,
    stressBand,
    stressTone,
    managementAbilityScore,
    managementTier,
    managementSummary,
    pacingStabilityScore,
    errorRecoveryRate,
    pressureAccuracyScore,
    rushControlScore,
    avgTransitionSwingSec,
    maxTimeSpikeSec,
    panicRushErrorCount,
    overtimeStallCount,
    postErrorRecoveryCount,
    postErrorOpportunityCount,
    timelinePoints: timelineAll.slice(-24),
    coachingTip,
  };
}

export function buildCohortStressSummary(params: {
  students: DashboardStudentProfile[];
  exams: AdminExamSummary[];
  allSubmissions: Submission[];
  questionTypeFilter?: string;
}): CohortStressSummary {
  const { students, exams, allSubmissions, questionTypeFilter = 'all' } = params;
  const examById = new Map<string, AdminExamSummary>();
  for (const ex of exams) examById.set(ex.id, ex);

  const tierCounts: Record<StressManagementTier, number> = {
    'Composure Master': 0,
    'Steady Under Pressure': 0,
    'Adaptive Balancer': 0,
    'Pressure Sensitive': 0,
  };
  const bandCounts: Record<StressLevelBand, number> = {
    'Low Stress': 0,
    'Moderate Load': 0,
    'Elevated Pressure': 0,
    'High Strain': 0,
  };

  const studentRows: CohortStressStudentRow[] = [];
  let stressSum = 0;
  let mgmtSum = 0;
  let totalPanicRushes = 0;
  let totalOvertimeStalls = 0;

  for (const stu of students) {
    if (stu.attendedCount === 0 && stu.averagePct === null) continue;
    const regLower = stu.registerNumber.trim().toLowerCase();
    const regCanon = canonicalStudentId(stu.registerNumber);
    const emailLower = (stu.email || '').trim().toLowerCase();
    const stuSubs = allSubmissions.filter((sub) => {
      if (!isSubmissionCountedAsOfficial(sub, examById.get(sub.examId))) return false;
      const sReg = sub.registerNumber.trim().toLowerCase();
      const sCanon = canonicalStudentId(sub.registerNumber);
      const sMail = (sub.studentEmail || '').trim().toLowerCase();
      return (
        (regLower && sReg === regLower) ||
        (regCanon && sCanon === regCanon) ||
        (emailLower && sMail === emailLower)
      );
    });
    if (stuSubs.length === 0) continue;

    const chrono = [...stu.testRecords]
      .filter((r) => r.percentage !== null)
      .sort((a, b) => a.examDate.localeCompare(b.examDate));
    const pcts = chrono.map((r) => r.percentage ?? 0);
    const meanPct = pcts.length > 0 ? round1(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0;
    const variance =
      pcts.length > 1
        ? pcts.reduce((acc, p) => acc + Math.pow(p - meanPct, 2), 0) / pcts.length
        : 0;
    const stdDev = round1(Math.sqrt(variance));

    const qItems: QuestionIntelligenceItem[] = [];
    const bCounts = {
      total: 0,
      attempted: 0,
      skipped: 0,
      correct: 0,
      partial: 0,
      incorrect: 0,
      pending: 0,
    };

    for (const sub of stuSubs) {
      const ex = examById.get(sub.examId);
      if (!ex) continue;
      const answerKeys = Object.keys(sub.answers || {});
      if (answerKeys.length === 0) continue;
      const effectiveQuestions = getEffectiveQuestionsForSubmission(ex, sub);
      const isSubset = Boolean(
        ((typeof ex.randomQuestionLimit === 'number' &&
          ex.randomQuestionLimit >= 1 &&
          ex.randomQuestionLimit < effectiveQuestions.length) ||
          sub.source === 'sheet_sync') &&
          answerKeys.length > 0 &&
          answerKeys.length < effectiveQuestions.length
      );
      const qCount = Math.max(1, isSubset ? answerKeys.length : effectiveQuestions.length);
      const expectedSecDefault = Math.max(
        35,
        Math.min(180, Math.round(((ex.durationMinutes || 30) * 60) / qCount))
      );

      effectiveQuestions.forEach((q, idx) => {
        const typeLabel = formatQuestionTypeLabel(q);
        if (
          questionTypeFilter !== 'all' &&
          typeLabel.toLowerCase() !== questionTypeFilter.toLowerCase()
        ) {
          return;
        }
        const rec = getSubmissionAnswerForQuestion(sub, q, idx);
        if (isSubset && !rec) return;
        const status = classifyResponseStatus(q, rec);
        const maxM = Math.max(0, q.marks || 0);
        const obtained = Math.max(0, rec?.marksAwarded ?? 0);
        const expectedSec =
          q.type === 'descriptive'
            ? Math.max(expectedSecDefault, 150)
            : q.type === 'short_answer'
              ? Math.max(expectedSecDefault, 90)
              : expectedSecDefault;
        bCounts.total++;
        if (status === 'skipped') bCounts.skipped++;
        else {
          bCounts.attempted++;
          if (status === 'correct') bCounts.correct++;
          else if (status === 'partial') bCounts.partial++;
          else if (status === 'pending') bCounts.pending++;
          else bCounts.incorrect++;
        }
        qItems.push({
          id: `${sub.id}-${q.id}`,
          qNum: idx + 1,
          examId: ex.id,
          examTitle: ex.title,
          testCode: ex.testCode || 'TEST',
          topic: typeLabel,
          typeLabel,
          prompt: q.prompt,
          maxMarks: maxM,
          marksObtained: obtained,
          accuracyPct: maxM > 0 ? clampPct((obtained / maxM) * 100) : status === 'correct' ? 100 : 0,
          timeSec: rec?.timeSpentSeconds || 0,
          expectedTimeSec: expectedSec,
          status,
        });
      });
    }

    const evalN = bCounts.attempted - bCounts.pending;
    const accPct =
      evalN > 0
        ? clampPct(((bCounts.correct + bCounts.partial * 0.5) / evalN) * 100)
        : meanPct;

    const sp = computeStudentStressProfile({
      questionItems: qItems,
      studentSubs: stuSubs,
      examById,
      meanPct,
      stdDev,
      accuracyPct: accPct,
      behaviourCounts: bCounts,
    });

    tierCounts[sp.managementTier]++;
    bandCounts[sp.stressBand]++;
    stressSum += sp.stressLevelScore;
    mgmtSum += sp.managementAbilityScore;
    totalPanicRushes += sp.panicRushErrorCount;
    totalOvertimeStalls += sp.overtimeStallCount;

    studentRows.push({
      studentKey: stu.key,
      name: stu.name,
      registerNumber: stu.registerNumber,
      meanPct,
      stressLevelScore: sp.stressLevelScore,
      stressBand: sp.stressBand,
      stressTone: sp.stressTone,
      managementAbilityScore: sp.managementAbilityScore,
      managementTier: sp.managementTier,
      avgTransitionSwingSec: sp.avgTransitionSwingSec,
      errorRecoveryRate: sp.errorRecoveryRate,
      panicRushErrorCount: sp.panicRushErrorCount,
      overtimeStallCount: sp.overtimeStallCount,
    });
  }

  const evaluatedStudents = studentRows.length;
  const avgStressScore = evaluatedStudents > 0 ? round1(stressSum / evaluatedStudents) : 0;
  const avgManagementScore = evaluatedStudents > 0 ? round1(mgmtSum / evaluatedStudents) : 0;

  return {
    evaluatedStudents,
    avgStressScore,
    avgStressBand: classifyStressBand(avgStressScore).band,
    avgManagementScore,
    avgManagementTier: classifyManagementTier(avgManagementScore),
    totalPanicRushes,
    totalOvertimeStalls,
    tierCounts,
    bandCounts,
    studentRows: studentRows.sort((a, b) => b.managementAbilityScore - a.managementAbilityScore),
  };
}

/**
 * Generates an entire deterministic Student Intelligence Report
 * strictly from real submissions, exam definitions, and cohort comparisons.
 */
export function buildStudentIntelligenceReport(params: {
  student: DashboardStudentProfile;
  exams: AdminExamSummary[];
  allSubmissions: Submission[];
  logbookEntries: LogbookEntry[];
  questionTypeFilter?: string;
}): StudentIntelligenceReport {
  const { student, exams, allSubmissions, questionTypeFilter = 'all' } = params;

  const examById = new Map<string, AdminExamSummary>();
  for (const ex of exams) examById.set(ex.id, ex);

  const regLower = student.registerNumber.trim().toLowerCase();
  const regCanon = canonicalStudentId(student.registerNumber);
  const emailLower = (student.email || '').trim().toLowerCase();

  // Match all submitted attempts belonging to this student
  const studentSubs = allSubmissions.filter((sub) => {
    if (!isSubmissionCountedAsOfficial(sub, examById.get(sub.examId))) return false;
    const sReg = sub.registerNumber.trim().toLowerCase();
    const sCanon = canonicalStudentId(sub.registerNumber);
    const sMail = (sub.studentEmail || '').trim().toLowerCase();
    return (
      (regLower && sReg === regLower) ||
      (regCanon && sCanon === regCanon) ||
      (emailLower && sMail === emailLower)
    );
  });

  // Sort chronologically using exam date or submittedAt
  const chronologicalRecords = [...student.testRecords]
    .filter((r) => r.percentage !== null)
    .sort((a, b) => a.examDate.localeCompare(b.examDate));

  const pcts = chronologicalRecords.map((r) => r.percentage ?? 0);
  const meanPct = pcts.length > 0 ? round1(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0;
  const bestRec = chronologicalRecords.reduce<
    DashboardStudentProfile['testRecords'][number] | null
  >((best, cur) => (!best || (cur.percentage ?? 0) > (best.percentage ?? 0) ? cur : best), null);
  const bestPct = bestRec?.percentage ?? 0;
  const bestExamTitle = bestRec?.examTitle ?? 'No attempts yet';

  const variance =
    pcts.length > 1
      ? pcts.reduce((acc, p) => acc + Math.pow(p - meanPct, 2), 0) / pcts.length
      : 0;
  const stdDev = round1(Math.sqrt(variance));
  const consistencyLabel =
    pcts.length < 2
      ? 'Single Session'
      : stdDev <= 7
        ? 'High Consistency'
        : stdDev <= 15
          ? 'Moderate Variance'
          : 'Fluctuating';

  const improvementDelta =
    chronologicalRecords.length >= 2
      ? round1(
          (chronologicalRecords[chronologicalRecords.length - 1].percentage ?? 0) -
            (chronologicalRecords[0].percentage ?? 0)
        )
      : 0;

  const prevLatestDelta =
    chronologicalRecords.length >= 2
      ? round1(
          (chronologicalRecords[chronologicalRecords.length - 1].percentage ?? 0) -
            (chronologicalRecords[chronologicalRecords.length - 2].percentage ?? 0)
        )
      : 0;

  // Pass streak (consecutive latest passed sessions)
  let passStreak = 0;
  for (let i = chronologicalRecords.length - 1; i >= 0; i--) {
    const rec = chronologicalRecords[i];
    const ex = examById.get(rec.examId);
    if ((rec.percentage ?? 0) >= (ex?.passingPercentage ?? 40)) {
      passStreak++;
    } else {
      break;
    }
  }

  // Question-level intelligence extraction
  const questionItems: QuestionIntelligenceItem[] = [];
  const behaviourCounts = {
    total: 0,
    attempted: 0,
    skipped: 0,
    correct: 0,
    partial: 0,
    incorrect: 0,
    pending: 0,
  };

  let totalTimeSecSum = 0;
  let totalTimedQuestions = 0;
  let totalExpectedSecSum = 0;
  let fastAccurateCount = 0;
  let fastTotalCount = 0;

  // DNA category accumulators
  let probAttempts = 0;
  let probScoreSum = 0;
  let probMaxSum = 0;
  let logicAttempts = 0;
  let logicScoreSum = 0;
  let logicMaxSum = 0;
  let conceptAttempts = 0;
  let conceptScoreSum = 0;
  let conceptMaxSum = 0;

  // Question type mastery stats map
  const typePerfMap = new Map<
    string,
    { label: string; attempts: number; correct: number; marksSum: number; maxSum: number; timeSum: number }
  >();
  // Subject mastery stats map
  const subjectPerfMap = new Map<
    string,
    { subject: string; pctSum: number; count: number; isTopperCount: number }
  >();

  for (const sub of studentSubs) {
    const ex = examById.get(sub.examId);
    if (!ex) continue;

    // Subject summary
    const pct = resolveEffectivePct(sub, ex);
    const subjName = (ex.subject || 'General').trim();
    const sRow = subjectPerfMap.get(subjName) || {
      subject: subjName,
      pctSum: 0,
      count: 0,
      isTopperCount: 0,
    };
    sRow.pctSum += pct;
    sRow.count += 1;

    const exSubs = allSubmissions.filter(
      (s) => s.examId === ex.id && isSubmissionCountedAsOfficial(s, ex)
    );
    const maxInExam = exSubs.length > 0 ? Math.max(...exSubs.map((s) => resolveEffectivePct(s, ex))) : 0;
    if (exSubs.length > 1 && pct >= maxInExam) sRow.isTopperCount += 1;
    subjectPerfMap.set(subjName, sRow);

    const answerKeys = Object.keys(sub.answers || {});
    const effectiveQuestions = getEffectiveQuestionsForSubmission(ex, sub);
    const isSubset = Boolean(
      ((typeof ex.randomQuestionLimit === 'number' &&
        ex.randomQuestionLimit >= 1 &&
        ex.randomQuestionLimit < effectiveQuestions.length) ||
        sub.source === 'sheet_sync') &&
        answerKeys.length > 0 &&
        answerKeys.length < effectiveQuestions.length
    );
    const qCount = Math.max(1, isSubset ? answerKeys.length : effectiveQuestions.length);
    const expectedSecDefault = Math.max(
      35,
      Math.min(180, Math.round(((ex.durationMinutes || 30) * 60) / qCount))
    );

    effectiveQuestions.forEach((q, idx) => {
      const typeLabel = formatQuestionTypeLabel(q);
      if (
        questionTypeFilter !== 'all' &&
        typeLabel.toLowerCase() !== questionTypeFilter.toLowerCase()
      ) {
        return;
      }

      const rec = getSubmissionAnswerForQuestion(sub, q, idx);
      const hasAnyDetail = answerKeys.length > 0;
      if (!hasAnyDetail) return;
      if (isSubset && !rec) return;

      const status = classifyResponseStatus(q, rec);
      const maxM = Math.max(0, q.marks || 0);
      const obtained = Math.max(0, rec?.marksAwarded ?? 0);
      const qTime = rec?.timeSpentSeconds || 0;
      const expectedSec =
        q.type === 'descriptive'
          ? Math.max(expectedSecDefault, 150)
          : q.type === 'short_answer'
            ? Math.max(expectedSecDefault, 90)
            : expectedSecDefault;

      behaviourCounts.total += 1;
      if (status === 'skipped') {
        behaviourCounts.skipped += 1;
      } else {
        behaviourCounts.attempted += 1;
        if (status === 'correct') behaviourCounts.correct += 1;
        else if (status === 'partial') behaviourCounts.partial += 1;
        else if (status === 'pending') behaviourCounts.pending += 1;
        else behaviourCounts.incorrect += 1;
      }

      if (qTime > 0) {
        totalTimeSecSum += qTime;
        totalExpectedSecSum += expectedSec;
        totalTimedQuestions += 1;
        if (qTime <= expectedSec) {
          fastTotalCount += 1;
          if (status === 'correct') fastAccurateCount += 1;
        }
      }

      const tLow = typeLabel.toLowerCase();
      const tRow = typePerfMap.get(typeLabel) || {
        label: typeLabel,
        attempts: 0,
        correct: 0,
        marksSum: 0,
        maxSum: 0,
        timeSum: 0,
      };
      if (status !== 'skipped') {
        tRow.attempts += 1;
        if (status === 'correct') tRow.correct += 1;
        tRow.marksSum += obtained;
        tRow.maxSum += maxM;
        tRow.timeSum += qTime;
      }
      typePerfMap.set(typeLabel, tRow);

      // DNA bucket mapping
      if (status !== 'skipped') {
        if (
          q.type === 'multiple_choice' ||
          q.type === 'short_answer' ||
          /numerical|math|calcul|appli|case|code|program|problem/i.test(tLow)
        ) {
          probAttempts += 1;
          probScoreSum += obtained;
          probMaxSum += maxM;
        }
        if (
          q.type === 'true_false' ||
          q.type === 'single_choice' ||
          /logic|reason|lateral|puzzle|aptitude|analyt/i.test(tLow)
        ) {
          logicAttempts += 1;
          logicScoreSum += obtained;
          logicMaxSum += maxM;
        }
        if (
          q.type === 'descriptive' ||
          q.type === 'short_answer' ||
          /concept|theory|principle|fundamental|explain|understand/i.test(tLow) ||
          Boolean(q.topic)
        ) {
          conceptAttempts += 1;
          conceptScoreSum += obtained;
          conceptMaxSum += maxM;
        }
      }

      const qAccPct = maxM > 0 ? clampPct((obtained / maxM) * 100) : status === 'correct' ? 100 : 0;

      questionItems.push({
        id: `${sub.id}-${q.id}`,
        qNum: idx + 1,
        examId: ex.id,
        examTitle: ex.title,
        testCode: ex.testCode || 'TEST',
        topic: typeLabel,
        typeLabel,
        prompt: q.prompt,
        maxMarks: maxM,
        marksObtained: obtained,
        accuracyPct: qAccPct,
        timeSec: qTime,
        expectedTimeSec: expectedSec,
        status,
      });
    });
  }

  // Fallback timing from submission total duration if per-question times weren't stored
  const totalExamSeconds = studentSubs.reduce(
    (sum, s) => sum + (s.totalTimeSpentSeconds || 0),
    0
  );
  const avgDurationMin =
    studentSubs.length > 0 ? round1(totalExamSeconds / studentSubs.length / 60) : 0;
  const avgSpeedSecPerQuestion =
    totalTimedQuestions > 0
      ? Math.round(totalTimeSecSum / totalTimedQuestions)
      : behaviourCounts.attempted > 0 && totalExamSeconds > 0
        ? Math.round(totalExamSeconds / behaviourCounts.attempted)
        : 0;

  // Accuracy %
  const attemptedEvaluated = behaviourCounts.attempted - behaviourCounts.pending;
  const accuracyPct =
    attemptedEvaluated > 0
      ? clampPct(
          ((behaviourCounts.correct + behaviourCounts.partial * 0.5) / attemptedEvaluated) * 100
        )
      : meanPct;

  // Speed Efficiency score (0..100): compares speed vs expected time, tempered by accuracy
  let speedScore = 65;
  if (totalTimedQuestions > 0 && totalExpectedSecSum > 0) {
    const timeRatio = totalTimeSecSum / totalExpectedSecSum; // <1 is faster than expected
    const rawPace = clampPct(115 - timeRatio * 42);
    speedScore = clampPct(rawPace * 0.65 + accuracyPct * 0.35);
  } else if (studentSubs.length > 0 && avgDurationMin > 0) {
    const avgAllocatedMin =
      studentSubs.reduce((sum, s) => sum + (examById.get(s.examId)?.durationMinutes || 30), 0) /
      studentSubs.length;
    const ratio = avgDurationMin / Math.max(1, avgAllocatedMin);
    speedScore = clampPct((112 - ratio * 40) * 0.65 + accuracyPct * 0.35);
  } else if (meanPct > 0) {
    speedScore = clampPct(meanPct * 0.85 + 10);
  }

  const problemSolvingScore =
    probMaxSum > 0
      ? clampPct((probScoreSum / probMaxSum) * 100)
      : probAttempts > 0
        ? accuracyPct
        : meanPct;
  const logicalScore =
    logicMaxSum > 0
      ? clampPct((logicScoreSum / logicMaxSum) * 100)
      : logicAttempts > 0
        ? accuracyPct
        : meanPct;
  const conceptualScore =
    conceptMaxSum > 0
      ? clampPct((conceptScoreSum / conceptMaxSum) * 100)
      : conceptAttempts > 0
        ? accuracyPct
        : meanPct;
  const consistencyScore =
    pcts.length >= 2
      ? clampPct(100 - stdDev * 2.1)
      : meanPct > 0
        ? clampPct(62 + meanPct * 0.3)
        : 0;

  const dna: StudentDNADimensions = {
    accuracy: round1(accuracyPct),
    speed: round1(speedScore),
    problemSolving: round1(problemSolvingScore),
    logicalReasoning: round1(logicalScore),
    conceptual: round1(conceptualScore),
    consistency: round1(consistencyScore),
  };

  // Cohort DNA benchmark computed from all submissions
  const allSubmitted = allSubmissions.filter((s) =>
    isSubmissionCountedAsOfficial(s, examById.get(s.examId))
  );
  const cohortMean =
    allSubmitted.length > 0
      ? round1(
          allSubmitted.reduce((sum, s) => sum + resolveEffectivePct(s, examById.get(s.examId)), 0) /
            allSubmitted.length
        )
      : 65;

  const cohortDnaBenchmark: StudentDNADimensions = {
    accuracy: cohortMean,
    speed: round1(clampPct(cohortMean * 0.92 + 6)),
    problemSolving: round1(clampPct(cohortMean * 0.95)),
    logicalReasoning: round1(clampPct(cohortMean * 1.02)),
    conceptual: round1(clampPct(cohortMean * 0.96)),
    consistency: 72,
  };

  // Composite Performance Intelligence Index (0..100)
  const impBonus = Math.max(-8, Math.min(12, improvementDelta * 0.4));
  const performanceIndex =
    chronologicalRecords.length === 0
      ? 0
      : clampPct(
          meanPct * 0.4 +
            dna.accuracy * 0.25 +
            dna.speed * 0.15 +
            dna.consistency * 0.15 +
            Math.max(0, impBonus) * 0.5
        );

  // Personality Classification
  let personalityTitle = 'Balanced Academic Performer';
  let personalitySummary =
    'Demonstrates steady accuracy and measured pacing across available assessment records.';

  if (chronologicalRecords.length === 0) {
    personalityTitle = 'Awaiting First Attempt';
    personalitySummary = 'No completed examination sessions recorded for this student yet.';
  } else if (dna.accuracy >= 82 && dna.speed >= 78) {
    personalityTitle = 'Rapid Precision Strategist';
    personalitySummary =
      'Combines fast decision-making with top-tier answer accuracy across timed questions.';
  } else if (dna.accuracy >= 82 && dna.speed < 70) {
    personalityTitle = 'Deep Analytical Thinker';
    personalitySummary =
      'Prioritizes thorough verification over speed, achieving high accuracy on attempted questions.';
  } else if (dna.speed >= 78 && dna.accuracy < 68) {
    personalityTitle = 'High-Pace Explorer';
    personalitySummary =
      'Moves quickly through question papers; slowing down to double-check key steps will unlock higher scores.';
  } else if (improvementDelta >= 10) {
    personalityTitle = 'Ascending Momentum Builder';
    personalitySummary =
      'Shows strong upward academic momentum, actively converting earlier gaps into higher scores.';
  } else if (dna.consistency >= 82) {
    personalityTitle = 'Steady Discipline Specialist';
    personalitySummary =
      'Maintains highly predictable marks and reliable accuracy across examination sessions.';
  }

  // Learning Behaviour observations
  const learningBehaviour: string[] = [];
  if (behaviourCounts.total > 0) {
    const attemptRate = Math.round((behaviourCounts.attempted / behaviourCounts.total) * 100);
    learningBehaviour.push(
      `Attempted ${attemptRate}% of encountered questions (${behaviourCounts.attempted}/${behaviourCounts.total}).`
    );
    if (avgSpeedSecPerQuestion > 0) {
      learningBehaviour.push(
        `Averaged ${avgSpeedSecPerQuestion}s per question across timed responses.`
      );
    }
    if (behaviourCounts.skipped > 0) {
      learningBehaviour.push(
        `Left ${behaviourCounts.skipped} question(s) unanswered (${Math.round((behaviourCounts.skipped / behaviourCounts.total) * 100)}% skip rate).`
      );
    }
  } else if (chronologicalRecords.length > 0) {
    learningBehaviour.push(
      `Completed ${chronologicalRecords.length} session(s) with ${student.eligibleCount > 0 ? Math.round((student.attendedCount / student.eligibleCount) * 100) : 100}% exam participation.`
    );
  }

  // Rule-Based Achievement Engine (8 Categories, Gold/Silver/Bronze)
  const awards: StudentAward[] = [];
  const pushAward = (a: StudentAward) => awards.push(a);

  // A. Speed & Time Management
  if (avgSpeedSecPerQuestion > 0 && dna.speed >= 72 && dna.accuracy >= 70) {
    const tier: AwardTier = dna.speed >= 90 ? 'Gold' : dna.speed >= 80 ? 'Silver' : 'Bronze';
    pushAward({
      id: 'speed-master',
      title: 'Speed Master',
      category: 'Speed & Time',
      tier,
      scope: 'Overall',
      reason: `Solved questions at ${avgSpeedSecPerQuestion}s avg while holding ${dna.accuracy}% accuracy.`,
      metricBadge: `${avgSpeedSecPerQuestion}s/q`,
    });
  }
  if (fastAccurateCount >= 4 && fastTotalCount > 0) {
    const fastAcc = Math.round((fastAccurateCount / fastTotalCount) * 100);
    if (fastAcc >= 75) {
      pushAward({
        id: 'quick-thinker',
        title: 'Quick Thinker',
        category: 'Speed & Time',
        tier: fastAcc >= 92 ? 'Gold' : fastAcc >= 84 ? 'Silver' : 'Bronze',
        scope: 'Session',
        reason: `Answered ${fastAccurateCount} questions within expected time at ${fastAcc}% accuracy.`,
        metricBadge: `${fastAcc}% fast`,
      });
    }
  }
  if (meanPct >= 75 && dna.speed >= 70) {
    pushAward({
      id: 'efficient-solver',
      title: 'Efficient Solver',
      category: 'Speed & Time',
      tier: meanPct >= 88 ? 'Gold' : meanPct >= 80 ? 'Silver' : 'Bronze',
      scope: 'Overall',
      reason: `Achieved ${meanPct}% mean marks with strong time efficiency (${dna.speed}/100).`,
      metricBadge: `${meanPct}% avg`,
    });
  } else if (dna.accuracy >= 80 && dna.speed < 68 && behaviourCounts.attempted >= 3) {
    pushAward({
      id: 'careful-analyst',
      title: 'Careful Analyst',
      category: 'Speed & Time',
      tier: dna.accuracy >= 90 ? 'Gold' : 'Silver',
      scope: 'Session',
      reason: `Invested thorough analysis time to achieve ${dna.accuracy}% accuracy.`,
      metricBadge: `${dna.accuracy}% acc`,
    });
  }

  // B. Accuracy & Problem Solving
  if (dna.accuracy >= 75 && (behaviourCounts.attempted >= 3 || chronologicalRecords.length >= 1)) {
    const tier: AwardTier = dna.accuracy >= 95 ? 'Gold' : dna.accuracy >= 85 ? 'Silver' : 'Bronze';
    pushAward({
      id: 'accuracy-champion',
      title: 'Accuracy Champion',
      category: 'Accuracy & Logic',
      tier,
      scope: 'Overall',
      reason: `Maintained ${dna.accuracy}% precision across evaluated responses.`,
      metricBadge: `${dna.accuracy}%`,
    });
  }
  if (dna.problemSolving >= 75 && probAttempts >= 2) {
    pushAward({
      id: 'good-problem-solver',
      title: 'Good Problem Solver',
      category: 'Accuracy & Logic',
      tier: dna.problemSolving >= 92 ? 'Gold' : dna.problemSolving >= 85 ? 'Silver' : 'Bronze',
      scope: 'Overall',
      reason: `Scored ${dna.problemSolving}% across problem-solving and multi-option questions.`,
      metricBadge: `${dna.problemSolving}%`,
    });
  }
  if (dna.logicalReasoning >= 80 && logicAttempts >= 2) {
    pushAward({
      id: 'logic-expert',
      title: 'Logical Reasoning Expert',
      category: 'Accuracy & Logic',
      tier: dna.logicalReasoning >= 92 ? 'Gold' : 'Silver',
      scope: 'Overall',
      reason: `Achieved ${dna.logicalReasoning}% on logic and analytical reasoning items.`,
      metricBadge: `${dna.logicalReasoning}%`,
    });
  }
  if (behaviourCounts.attempted >= 5 && behaviourCounts.incorrect <= 1 && dna.accuracy >= 80) {
    pushAward({
      id: 'precision-performer',
      title: 'Precision Performer',
      category: 'Accuracy & Logic',
      tier: 'Gold',
      scope: 'Session',
      reason: `Minimal error footprint — only ${behaviourCounts.incorrect} wrong attempt(s) out of ${behaviourCounts.attempted}.`,
      metricBadge: `${behaviourCounts.incorrect} errors`,
    });
  }

  // C. Question-Type Specialist Awards
  for (const [, tp] of typePerfMap) {
    if (tp.attempts < 2) continue;
    const tpPct = tp.maxSum > 0 ? Math.round((tp.marksSum / tp.maxSum) * 100) : Math.round((tp.correct / tp.attempts) * 100);
    if (tpPct < 75) continue;
    const low = tp.label.toLowerCase();
    const title = /num|calc|math/.test(low)
      ? 'Numerical Wizard'
      : /logic|lateral|reason/.test(low)
        ? 'Logic Champion'
        : /appli|case/.test(low)
          ? 'Applied Knowledge Pro'
          : /desc|essay|express/.test(low)
            ? 'Expression Expert'
            : /diag|visual|img/.test(low)
              ? 'Visual Thinker'
              : /single choice|multiple choice|mcq/.test(low)
                ? 'MCQ Master'
                : `${tp.label} Specialist`;
    pushAward({
      id: `qtype-${tp.label}`,
      title,
      category: 'Question Specialist',
      tier: tpPct >= 92 ? 'Gold' : tpPct >= 84 ? 'Silver' : 'Bronze',
      scope: 'Session',
      reason: `Scored ${tpPct}% (${tp.correct}/${tp.attempts} correct) on ${tp.label} questions.`,
      metricBadge: `${tpPct}%`,
    });
  }

  // D. Consistency & Discipline
  if (chronologicalRecords.length >= 3 && stdDev <= 10 && meanPct >= 60) {
    pushAward({
      id: 'consistency-champ',
      title: 'Consistency Champion',
      category: 'Consistency & Discipline',
      tier: chronologicalRecords.length >= 6 ? 'Gold' : chronologicalRecords.length >= 4 ? 'Silver' : 'Bronze',
      scope: 'Overall',
      reason: `Kept score variance to ±${stdDev}% across ${chronologicalRecords.length} examinations.`,
      metricBadge: `±${stdDev}%`,
    });
  }
  if (improvementDelta >= 5 && chronologicalRecords.length >= 2) {
    pushAward({
      id: 'improvement-champ',
      title: 'Continuous Improver',
      category: 'Consistency & Discipline',
      tier: improvementDelta >= 15 ? 'Gold' : improvementDelta >= 10 ? 'Silver' : 'Bronze',
      scope: 'Overall',
      reason: `Raised score by +${improvementDelta} percentage points from first to latest test.`,
      metricBadge: `+${improvementDelta}%`,
    });
  }
  if (passStreak >= 2) {
    pushAward({
      id: 'streak-achiever',
      title: 'Streak Achiever',
      category: 'Consistency & Discipline',
      tier: passStreak >= 5 ? 'Gold' : passStreak >= 3 ? 'Silver' : 'Bronze',
      scope: 'Overall',
      reason: `Cleared passing benchmark in ${passStreak} consecutive recent examinations.`,
      metricBadge: `${passStreak} streak`,
    });
  }
  if (student.attendedCount >= 2 && student.notAppearedCount === 0) {
    pushAward({
      id: 'regular-performer',
      title: 'Regular Performer',
      category: 'Consistency & Discipline',
      tier: student.attendedCount >= 5 ? 'Gold' : 'Silver',
      scope: 'Overall',
      reason: `100% attendance (${student.attendedCount}/${student.eligibleCount}) across scheduled sessions.`,
      metricBadge: '100% att.',
    });
  }

  // E & F. Knowledge & Strategy
  if (dna.conceptual >= 80 && conceptAttempts >= 2) {
    pushAward({
      id: 'concept-master',
      title: 'Concept Master',
      category: 'Knowledge & Concept',
      tier: dna.conceptual >= 92 ? 'Gold' : 'Silver',
      scope: 'Overall',
      reason: `Strong conceptual command (${dna.conceptual}%) on core syllabus items.`,
      metricBadge: `${dna.conceptual}%`,
    });
  }
  if (behaviourCounts.total >= 4 && behaviourCounts.attempted / behaviourCounts.total >= 0.75 && dna.accuracy >= 75) {
    pushAward({
      id: 'smart-attemptor',
      title: 'Smart Attemptor',
      category: 'Exam Strategy',
      tier: dna.accuracy >= 88 ? 'Gold' : 'Silver',
      scope: 'Session',
      reason: `Balanced high attempt coverage with ${dna.accuracy}% accuracy and controlled risk.`,
      metricBadge: `${dna.accuracy}%`,
    });
  }

  // G. Subject-Specific Awards
  for (const [, sr] of subjectPerfMap) {
    const sAvg = round1(sr.pctSum / sr.count);
    if (sAvg >= 78 || sr.isTopperCount > 0) {
      pushAward({
        id: `subj-${sr.subject}`,
        title: `${sr.subject} Specialist`,
        category: 'Subject Mastery',
        tier: sAvg >= 90 || sr.isTopperCount > 0 ? 'Gold' : 'Silver',
        scope: 'Overall',
        reason:
          sr.isTopperCount > 0
            ? `Ranked #1 in ${sr.subject} with ${sAvg}% average score.`
            : `Maintained ${sAvg}% mastery across ${sr.subject}.`,
        metricBadge: `${sAvg}%`,
      });
    }
  }

  // H. Special Recognition
  if (chronologicalRecords.some((r) => r.rank === 1)) {
    const topRec = chronologicalRecords.find((r) => r.rank === 1)!;
    pushAward({
      id: 'top-performer',
      title: 'Session Top Performer',
      category: 'Special Recognition',
      tier: 'Gold',
      scope: 'Session',
      reason: `Ranked #1 out of ${topRec.totalCandidates} candidates in ${topRec.examTitle}.`,
      metricBadge: 'Rank #1',
    });
  }
  if (meanPct >= 88 && chronologicalRecords.length >= 2) {
    pushAward({
      id: 'excellence-award',
      title: 'Academic Excellence Award',
      category: 'Special Recognition',
      tier: 'Gold',
      scope: 'Overall',
      reason: `Sustained ${meanPct}% cumulative average across ${chronologicalRecords.length} examinations.`,
      metricBadge: `${meanPct}%`,
    });
  }

  // Sort Gold -> Silver -> Bronze
  const tierRank: Record<AwardTier, number> = { Gold: 0, Silver: 1, Bronze: 2 };
  awards.sort((a, b) => tierRank[a.tier] - tierRank[b.tier]);

  // Identify Strengths
  const strengths: string[] = [];
  if (dna.accuracy >= 75) {
    strengths.push(`Strong overall answer precision (${dna.accuracy}% accuracy).`);
  }
  const strongTypes = Array.from(typePerfMap.values())
    .map((t) => ({
      ...t,
      pct: t.maxSum > 0 ? Math.round((t.marksSum / t.maxSum) * 100) : Math.round((t.correct / Math.max(1, t.attempts)) * 100),
    }))
    .filter((t) => t.attempts >= 1 && t.pct >= 72)
    .sort((a, b) => b.pct - a.pct);

  for (const st of strongTypes.slice(0, 3)) {
    strengths.push(`High command in ${st.label} (${st.pct}% across ${st.attempts} attempts).`);
  }
  if (improvementDelta >= 5) {
    strengths.push(`Positive upward momentum (+${improvementDelta} pts across recent sessions).`);
  }
  if (dna.consistency >= 80 && chronologicalRecords.length >= 2) {
    strengths.push(`Reliable score stability (±${stdDev}% variation across tests).`);
  }
  if (strengths.length === 0 && bestRec) {
    strengths.push(`Peak session achievement of ${bestPct}% in ${bestExamTitle}.`);
  }

  // Gap Identification Engine
  const gaps: ImprovementGap[] = [];
  if (dna.accuracy < 65 && (behaviourCounts.attempted > 0 || chronologicalRecords.length > 0)) {
    gaps.push({
      id: 'gap-accuracy',
      title: 'Improve Answer Accuracy',
      severity: dna.accuracy < 45 ? 'high' : 'moderate',
      actualLabel: `${dna.accuracy}% accuracy`,
      referenceLabel: 'Target ≥ 75%',
      recommendation: 'Review incorrect responses and verify foundational concepts before submitting.',
    });
  }
  if (dna.speed < 62 && totalTimedQuestions > 0) {
    gaps.push({
      id: 'gap-speed',
      title: 'Improve Processing Speed',
      severity: dna.speed < 45 ? 'high' : 'moderate',
      actualLabel: `${avgSpeedSecPerQuestion}s / question`,
      referenceLabel: `Target ≤ ${Math.round(totalExpectedSecSum / Math.max(1, totalTimedQuestions))}s`,
      recommendation: 'Practice timed drills to reduce hesitation on familiar question patterns.',
    });
  }
  if (behaviourCounts.total >= 4 && behaviourCounts.skipped / behaviourCounts.total > 0.18) {
    const skipPct = Math.round((behaviourCounts.skipped / behaviourCounts.total) * 100);
    gaps.push({
      id: 'gap-completion',
      title: 'Improve Exam Completion',
      severity: skipPct > 30 ? 'high' : 'moderate',
      actualLabel: `${skipPct}% skipped`,
      referenceLabel: 'Target ≤ 10% skipped',
      recommendation: 'Allocate section checkpoints so final questions are never left unattempted.',
    });
  }
  if (behaviourCounts.attempted >= 4 && behaviourCounts.incorrect / behaviourCounts.attempted > 0.35) {
    const errPct = Math.round((behaviourCounts.incorrect / behaviourCounts.attempted) * 100);
    gaps.push({
      id: 'gap-guesswork',
      title: 'Reduce Guesswork & Negative Risk',
      severity: errPct > 50 ? 'high' : 'moderate',
      actualLabel: `${errPct}% wrong of attempted`,
      referenceLabel: 'Target ≤ 25%',
      recommendation: 'Eliminate distractor options methodically instead of rapid guessing.',
    });
  }
  if (chronologicalRecords.length >= 2 && stdDev > 15) {
    gaps.push({
      id: 'gap-consistency',
      title: 'Stabilize Cross-Test Consistency',
      severity: 'moderate',
      actualLabel: `±${stdDev}% variance`,
      referenceLabel: 'Target ≤ ±10%',
      recommendation: 'Standardize pre-exam revision checklists before every scheduled test.',
    });
  }

  const weakTypes = Array.from(typePerfMap.values())
    .map((t) => ({
      ...t,
      pct: t.maxSum > 0 ? Math.round((t.marksSum / t.maxSum) * 100) : Math.round((t.correct / Math.max(1, t.attempts)) * 100),
    }))
    .filter((t) => t.attempts >= 1 && t.pct < 60)
    .sort((a, b) => a.pct - b.pct);

  for (const wt of weakTypes.slice(0, 2)) {
    gaps.push({
      id: `gap-topic-${wt.label}`,
      title: `Strengthen ${wt.label}`,
      severity: wt.pct < 40 ? 'high' : 'moderate',
      actualLabel: `${wt.pct}% (${wt.correct}/${wt.attempts})`,
      referenceLabel: 'Target ≥ 70%',
      recommendation: `Target focused practice sets specifically on ${wt.label} questions.`,
    });
  }

  // Action Plan
  const actionPlan: string[] = [];
  if (weakTypes.length > 0) {
    actionPlan.push(
      `Dedicate focused practice to ${weakTypes[0].label} (currently ${weakTypes[0].pct}%) with post-attempt error review.`
    );
  }
  if (gaps.some((g) => g.id === 'gap-speed')) {
    actionPlan.push(
      'Run timed 10-question sprint sets matching examination pacing targets.'
    );
  }
  if (gaps.some((g) => g.id === 'gap-completion')) {
    actionPlan.push(
      'Use a two-pass strategy: answer fast high-confidence questions first, then return to flagged items.'
    );
  }
  if (actionPlan.length === 0 && chronologicalRecords.length > 0) {
    actionPlan.push(
      'Maintain current revision cadence and tackle higher-difficulty multi-concept exercises.',
      'Target top-rank consistency across upcoming department assessments.'
    );
  } else {
    actionPlan.push('Review graded explanations for every missed question after each test.');
  }

  // AI Insight Feed for Student
  const insights: IntelligenceInsightItem[] = [];
  if (chronologicalRecords.length >= 2 && prevLatestDelta !== 0) {
    insights.push({
      id: 'ins-delta',
      tone: prevLatestDelta > 0 ? 'positive' : 'warning',
      headline:
        prevLatestDelta > 0
          ? `Latest score climbed by +${prevLatestDelta} percentage points`
          : `Latest score dipped by ${prevLatestDelta} percentage points`,
      detail: `Moved from ${chronologicalRecords[chronologicalRecords.length - 2].percentage}% to ${chronologicalRecords[chronologicalRecords.length - 1].percentage}% in ${chronologicalRecords[chronologicalRecords.length - 1].examTitle}.`,
      metric: `${prevLatestDelta > 0 ? '+' : ''}${prevLatestDelta}%`,
    });
  }
  if (strongTypes.length > 0) {
    insights.push({
      id: 'ins-strong',
      tone: 'positive',
      headline: `${strongTypes[0].label} is a core academic strength`,
      detail: `Achieved ${strongTypes[0].pct}% score accuracy across ${strongTypes[0].attempts} attempted question(s).`,
      metric: `${strongTypes[0].pct}%`,
    });
  }
  if (weakTypes.length > 0) {
    insights.push({
      id: 'ins-weak',
      tone: 'critical',
      headline: `${weakTypes[0].label} requires targeted attention`,
      detail: `Current accuracy sits at ${weakTypes[0].pct}% — closing this gap offers the fastest score gain.`,
      metric: `${weakTypes[0].pct}%`,
    });
  }
  if (bestRec) {
    insights.push({
      id: 'ins-best',
      tone: 'info',
      headline: `Personal best recorded in ${bestExamTitle}`,
      detail: `Scored ${bestRec.marksObtained}/${bestRec.maxMarks} (${bestPct}%)${bestRec.rank ? `, ranking #${bestRec.rank} of ${bestRec.totalCandidates}` : ''}.`,
      metric: `${bestPct}%`,
    });
  }

  // Forecast linear range
  const fc = computeLinearForecast(pcts);
  const forecast = {
    labels: chronologicalRecords.map((r) => (r.testCode !== '—' ? r.testCode : r.examTitle.slice(0, 10))),
    actuals: pcts,
    projectedNext: fc.projectedNext,
    lowerBound: fc.lowerBound,
    upperBound: fc.upperBound,
  };

  // Stress Level & Stress Management Ability Profile
  const stressProfile = computeStudentStressProfile({
    questionItems,
    studentSubs,
    examById,
    meanPct,
    stdDev,
    accuracyPct: dna.accuracy,
    behaviourCounts,
  });

  if (
    stressProfile.managementAbilityScore >= 80 &&
    (questionItems.length >= 4 || chronologicalRecords.length >= 2)
  ) {
    awards.push({
      id: 'composure-master',
      title: 'Composed Under Pressure',
      category: 'Consistency & Discipline',
      tier: stressProfile.managementAbilityScore >= 88 ? 'Gold' : 'Silver',
      scope: 'Overall',
      reason: `Held ${stressProfile.managementAbilityScore}/100 stress management with ${stressProfile.errorRecoveryRate}% post-error recovery.`,
      metricBadge: `${stressProfile.managementAbilityScore}% calm`,
    });
    awards.sort((a, b) => tierRank[a.tier] - tierRank[b.tier]);
  }

  if (stressProfile.timelinePoints.length >= 2 || chronologicalRecords.length >= 1) {
    insights.push({
      id: 'ins-stress',
      tone:
        stressProfile.stressLevelScore <= 38
          ? 'positive'
          : stressProfile.stressLevelScore <= 60
            ? 'info'
            : 'warning',
      headline: `Stress Profile: ${stressProfile.stressBand} · ${stressProfile.managementTier}`,
      detail: stressProfile.managementSummary,
      metric: `${stressProfile.managementAbilityScore}/100 calm`,
    });
  }

  return {
    performanceIndex,
    indexDelta: prevLatestDelta,
    accuracyPct: dna.accuracy,
    avgSpeedSecPerQuestion,
    avgDurationMin,
    bestPct,
    bestExamTitle,
    meanPct,
    stdDev,
    consistencyLabel,
    improvementDelta,
    passStreak,
    dna,
    cohortDnaBenchmark,
    personalityTitle,
    personalitySummary,
    learningBehaviour,
    strengths,
    awards,
    gaps,
    actionPlan,
    insights,
    questionItems,
    behaviourCounts,
    forecast,
    stressProfile,
  };
}

/* ============================================================================
 * SESSION MOVEMENT RESEARCH ENGINE
 * Evaluates intra-session score dispersion (quartiles/IQR/skew), cross-session
 * student momentum, Q1..Qn progression stamina, and pace-precision correlation.
 * ========================================================================== */
export interface SessionMovementSummary {
  headline: string;
  summaryParagraph: string;
  regimeLabel: string;
  regimeTone: 'positive' | 'info' | 'warning' | 'critical';
  medianPct: number;
  q1Pct: number;
  q3Pct: number;
  iqrPct: number;
  stdDevPct: number;
  borderlineCount: number;
  distinctionCount: number;
  matchedPriorCount: number;
  improvedCount: number;
  steadyCount: number;
  declinedCount: number;
  meanShiftDelta: number | null;
  topClimberName: string | null;
  topClimberDelta: number | null;
  flowLabel: string;
  flowTone: 'positive' | 'info' | 'warning' | 'critical';
  earlyAccPct: number | null;
  midAccPct: number | null;
  lateAccPct: number | null;
  paceLabel: string;
  paceCorrelationR: number | null;
}

function interpolateQuantile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  if (sortedAsc.length === 1) return round1(sortedAsc[0]);
  const idx = (sortedAsc.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return round1(sortedAsc[lo]);
  const weight = idx - lo;
  return round1(sortedAsc[lo] * (1 - weight) + sortedAsc[hi] * weight);
}

export function buildSessionMovementSummary(params: {
  exam: AdminExamSummary;
  rankedCandidates: Array<{
    sub: Submission;
    pct: number;
    passed: boolean;
    durationMin: number;
    rank: number;
  }>;
  questionItems: QuestionIntelligenceItem[];
  classAvgPct: number;
  passRate: number;
  classAvgDurationMin: number;
  allExams: AdminExamSummary[];
  allSubmissions: Submission[];
  computePctForSub: (sub: Submission, ex: AdminExamSummary | undefined) => number;
}): SessionMovementSummary {
  const {
    exam,
    rankedCandidates,
    questionItems,
    classAvgPct,
    passRate,
    classAvgDurationMin,
    allExams,
    allSubmissions,
    computePctForSub,
  } = params;

  const n = rankedCandidates.length;
  const passThresh = exam.passingPercentage ?? 40;

  if (n === 0) {
    return {
      headline: 'Awaiting Cohort Submissions',
      summaryParagraph:
        'No graded student attempts have been recorded for this session yet. Once candidates submit or sync results, cohort dispersion, student momentum against earlier tests, and question-flow stamina will populate automatically.',
      regimeLabel: 'No Submissions',
      regimeTone: 'info',
      medianPct: 0,
      q1Pct: 0,
      q3Pct: 0,
      iqrPct: 0,
      stdDevPct: 0,
      borderlineCount: 0,
      distinctionCount: 0,
      matchedPriorCount: 0,
      improvedCount: 0,
      steadyCount: 0,
      declinedCount: 0,
      meanShiftDelta: null,
      topClimberName: null,
      topClimberDelta: null,
      flowLabel: 'Pending Data',
      flowTone: 'info',
      earlyAccPct: null,
      midAccPct: null,
      lateAccPct: null,
      paceLabel: 'Pending Data',
      paceCorrelationR: null,
    };
  }

  // 1. Non-parametric Quartiles, IQR, Standard Deviation & Skewness
  const sortedAsc = [...rankedCandidates.map((r) => r.pct)].sort((a, b) => a - b);
  const q1Pct = interpolateQuantile(sortedAsc, 0.25);
  const medianPct = interpolateQuantile(sortedAsc, 0.5);
  const q3Pct = interpolateQuantile(sortedAsc, 0.75);
  const iqrPct = round1(q3Pct - q1Pct);
  const lowestPct = sortedAsc[0];
  const highestPct = sortedAsc[sortedAsc.length - 1];

  const variance =
    n > 1
      ? sortedAsc.reduce((acc, p) => acc + Math.pow(p - classAvgPct, 2), 0) / n
      : 0;
  const stdDevPct = round1(Math.sqrt(variance));
  const borderlineCount = rankedCandidates.filter(
    (r) => Math.abs(r.pct - passThresh) <= 6
  ).length;
  const distinctionCount = rankedCandidates.filter((r) => r.pct >= 80).length;

  let regimeLabel = 'Balanced Dispersion';
  let regimeTone: SessionMovementSummary['regimeTone'] = 'info';
  if (n === 1) {
    regimeLabel = rankedCandidates[0].passed ? 'Single Script · Pass' : 'Single Script · Below Pass';
    regimeTone = rankedCandidates[0].passed ? 'positive' : 'warning';
  } else if (
    (iqrPct >= 28 || (stdDevPct >= 20 && highestPct - lowestPct >= 45)) &&
    passRate > 20 &&
    passRate < 88
  ) {
    regimeLabel = 'Polarized Cohort Split';
    regimeTone = 'warning';
  } else if (medianPct >= 75 && iqrPct <= 20) {
    regimeLabel = 'High-Mastery Convergence';
    regimeTone = 'positive';
  } else if (classAvgPct < passThresh + 8 && q3Pct < 65) {
    regimeLabel = 'Downward Compression';
    regimeTone = 'critical';
  } else if (iqrPct <= 16) {
    regimeLabel = 'Cohesive Cohort Band';
    regimeTone = 'positive';
  }

  // 2. Cross-Session Student Momentum (Prior exams -> this session)
  const examMap = new Map<string, AdminExamSummary>();
  for (const ex of allExams) examMap.set(ex.id, ex);
  const curDateKey = (exam.examDate || exam.createdAt || '').slice(0, 10);
  const curCreated = exam.createdAt || '';

  const priorExamIds = new Set(
    allExams
      .filter((other) => {
        if (other.id === exam.id) return false;
        const d = (other.examDate || other.createdAt || '').slice(0, 10);
        if (curDateKey && d) {
          if (d < curDateKey) return true;
          if (d === curDateKey && curCreated && (other.createdAt || '') < curCreated) return true;
          return false;
        }
        return (other.createdAt || '') < curCreated;
      })
      .map((e) => e.id)
  );

  // Build map of student prior attempts
  const priorScoresByStudent = new Map<string, number[]>();
  for (const sub of allSubmissions) {
    if (!isSubmissionCountedAsOfficial(sub, examMap.get(sub.examId)) || !priorExamIds.has(sub.examId)) {
      continue;
    }
    const reg = sub.registerNumber.trim().toLowerCase();
    const mail = (sub.studentEmail || '').trim().toLowerCase();
    const pct = computePctForSub(sub, examMap.get(sub.examId));
    if (reg) {
      const list = priorScoresByStudent.get(`reg:${reg}`) || [];
      list.push(pct);
      priorScoresByStudent.set(`reg:${reg}`, list);
    }
    if (mail) {
      const list = priorScoresByStudent.get(`mail:${mail}`) || [];
      list.push(pct);
      priorScoresByStudent.set(`mail:${mail}`, list);
    }
  }

  let matchedPriorCount = 0;
  let improvedCount = 0;
  let steadyCount = 0;
  let declinedCount = 0;
  let deltaSum = 0;
  let topClimberName: string | null = null;
  let topClimberDelta: number | null = null;

  for (const cand of rankedCandidates) {
    const reg = cand.sub.registerNumber.trim().toLowerCase();
    const mail = (cand.sub.studentEmail || '').trim().toLowerCase();
    const priorList =
      (reg ? priorScoresByStudent.get(`reg:${reg}`) : undefined) ||
      (mail ? priorScoresByStudent.get(`mail:${mail}`) : undefined);
    if (!priorList || priorList.length === 0) continue;

    const priorMean = priorList.reduce((a, b) => a + b, 0) / priorList.length;
    const delta = round1(cand.pct - priorMean);
    matchedPriorCount++;
    deltaSum += delta;
    if (delta >= 5) {
      improvedCount++;
      if (topClimberDelta === null || delta > topClimberDelta) {
        topClimberDelta = delta;
        topClimberName = cand.sub.studentName;
      }
    } else if (delta <= -5) {
      declinedCount++;
    } else {
      steadyCount++;
    }
  }

  const meanShiftDelta =
    matchedPriorCount > 0 ? round1(deltaSum / matchedPriorCount) : null;

  // 3. Intra-Session Question Progression (Early -> Middle -> Late)
  const orderedQs = [...questionItems].sort((a, b) => a.qNum - b.qNum);
  let earlyAccPct: number | null = null;
  let midAccPct: number | null = null;
  let lateAccPct: number | null = null;
  let flowLabel = 'Uniform Pacing';
  let flowTone: SessionMovementSummary['flowTone'] = 'info';

  if (orderedQs.length >= 3) {
    const c1 = Math.max(1, Math.floor(orderedQs.length / 3));
    const c2 = Math.max(c1 + 1, Math.floor((orderedQs.length * 2) / 3));
    const earlySlice = orderedQs.slice(0, c1);
    const midSlice = orderedQs.slice(c1, c2);
    const lateSlice = orderedQs.slice(c2);

    const avgAcc = (arr: QuestionIntelligenceItem[]) =>
      round1(arr.reduce((s, q) => s + q.accuracyPct, 0) / Math.max(1, arr.length));

    earlyAccPct = avgAcc(earlySlice);
    midAccPct = avgAcc(midSlice);
    lateAccPct = avgAcc(lateSlice);
    const flowDelta = round1(lateAccPct - earlyAccPct);

    if (flowDelta >= 8) {
      flowLabel = 'Warm-Up Climb';
      flowTone = 'positive';
    } else if (flowDelta <= -8) {
      flowLabel = 'Late-Paper Dip';
      flowTone = 'warning';
    } else if (midAccPct < earlyAccPct - 7 && midAccPct < lateAccPct - 7) {
      flowLabel = 'Mid-Exam Bottleneck';
      flowTone = 'warning';
    } else {
      flowLabel = 'Steady Stamina';
      flowTone = 'positive';
    }
  } else if (orderedQs.length > 0) {
    const avgAll = round1(
      orderedQs.reduce((s, q) => s + q.accuracyPct, 0) / orderedQs.length
    );
    earlyAccPct = avgAll;
    lateAccPct = avgAll;
  }

  // 4. Pace-to-Precision Correlation (Pearson r between time & score)
  const timed = rankedCandidates.filter((r) => r.durationMin > 0);
  let paceCorrelationR: number | null = null;
  let paceLabel = 'Untimed / Uniform';
  if (timed.length >= 3) {
    const meanT = timed.reduce((s, r) => s + r.durationMin, 0) / timed.length;
    const meanY = timed.reduce((s, r) => s + r.pct, 0) / timed.length;
    let num = 0;
    let denT = 0;
    let denY = 0;
    for (const r of timed) {
      const dt = r.durationMin - meanT;
      const dy = r.pct - meanY;
      num += dt * dy;
      denT += dt * dt;
      denY += dy * dy;
    }
    const denom = Math.sqrt(denT * denY);
    if (denom > 0.0001) {
      paceCorrelationR = Math.round((num / denom) * 100) / 100;
      if (paceCorrelationR >= 0.28) {
        paceLabel = 'Deliberate Pacing Paid Off';
      } else if (paceCorrelationR <= -0.28) {
        paceLabel = 'Fast & Decisive Leaders';
      } else {
        paceLabel = 'Concept-Driven Precision';
      }
    }
  } else if (classAvgDurationMin > 0) {
    paceLabel = `${classAvgDurationMin}m Avg Pace`;
  }

  // 5. Synthesize Short, Crisp Academic Research Narrative
  const sentences: string[] = [];

  if (n === 1) {
    const only = rankedCandidates[0];
    const diff = round1(only.pct - passThresh);
    sentences.push(
      `Only 1 graded submission (${only.sub.studentName} at ${only.pct}%) is recorded in ${exam.testCode || exam.title}, standing ${Math.abs(diff)}% ${diff >= 0 ? 'above' : 'below'} the ${passThresh}% pass threshold.`
    );
  } else {
    const skewNote =
      classAvgPct - medianPct >= 4
        ? `top-tier outliers pulled the mean (${classAvgPct}%) ahead of the median (${medianPct}%)`
        : medianPct - classAvgPct >= 4
          ? `a trailing lower tail pulled the mean (${classAvgPct}%) below the median (${medianPct}%)`
          : `the mean (${classAvgPct}%) and median (${medianPct}%) stayed closely aligned`;

    if (regimeLabel === 'Polarized Cohort Split') {
      sentences.push(
        `Student performance exhibited a polarized split across ${n} candidates (IQR ${iqrPct}% from ${q1Pct}% to ${q3Pct}%), where ${skewNote} and ${distinctionCount} candidate(s) crossed 80% while ${n - rankedCandidates.filter((r) => r.passed).length} trailed the pass mark.`
      );
    } else if (regimeLabel === 'High-Mastery Convergence') {
      sentences.push(
        `The cohort achieved tight upward convergence across ${n} candidates (Median ${medianPct}%, middle-50% spread ${q1Pct}%–${q3Pct}%), with ${distinctionCount} reaching distinction (>=80%) and ${skewNote}.`
      );
    } else if (regimeLabel === 'Downward Compression') {
      sentences.push(
        `Scores compressed toward the lower band across ${n} candidates (Median ${medianPct}%, IQR ${iqrPct}%), signaling elevated paper difficulty as ${skewNote}.`
      );
    } else {
      sentences.push(
        `Across ${n} candidates, scores settled into a ${regimeLabel.toLowerCase()} (middle 50% between ${q1Pct}% and ${q3Pct}%), where ${skewNote} and ${passRate}% cleared the ${passThresh}% threshold.`
      );
    }
  }

  if (matchedPriorCount >= 2 && meanShiftDelta !== null) {
    const dirWord =
      meanShiftDelta >= 3
        ? `climbed by an average of +${meanShiftDelta} pts`
        : meanShiftDelta <= -3
          ? `dipped by an average of ${meanShiftDelta} pts`
          : `held steady (${meanShiftDelta >= 0 ? '+' : ''}${meanShiftDelta} pts avg shift)`;
    const climberClause =
      topClimberName && topClimberDelta !== null
        ? `, led by ${topClimberName} (+${topClimberDelta}%).`
        : '.';
    sentences.push(
      `Compared with earlier tests, ${matchedPriorCount} returning student(s) ${dirWord}—${improvedCount} improved (>=+5%), ${steadyCount} held steady, and ${declinedCount} slipped${climberClause}`
    );
  } else if (earlyAccPct !== null && lateAccPct !== null && orderedQs.length >= 3) {
    if (flowLabel === 'Warm-Up Climb') {
      sentences.push(
        `In-exam accuracy gained momentum from ${earlyAccPct}% on opening questions to ${lateAccPct}% on the closing set, showing candidates warmed up effectively.`
      );
    } else if (flowLabel === 'Late-Paper Dip') {
      sentences.push(
        `Cohort accuracy dropped from ${earlyAccPct}% on opening items to ${lateAccPct}% toward the closing questions, indicating late-paper fatigue or time pressure.`
      );
    } else if (flowLabel === 'Mid-Exam Bottleneck' && midAccPct !== null) {
      sentences.push(
        `Accuracy moved through a mid-paper bottleneck—dipping from ${earlyAccPct}% early down to ${midAccPct}% mid-test before recovering to ${lateAccPct}% at the finish.`
      );
    } else {
      sentences.push(
        `Question-by-question accuracy stayed balanced from start (${earlyAccPct}%) to finish (${lateAccPct}%) across the paper.`
      );
    }
  }

  if (paceCorrelationR !== null) {
    if (paceCorrelationR >= 0.28) {
      sentences.push(
        `Pacing analysis (r = +${paceCorrelationR}) shows candidates who invested closer to ${classAvgDurationMin}m or more achieved higher precision${borderlineCount > 0 ? `, while ${borderlineCount} student(s) sit within ±6% of passing` : ''}.`
      );
    } else if (paceCorrelationR <= -0.28) {
      sentences.push(
        `Time-vs-score correlation (r = ${paceCorrelationR}) reveals top scorers solved decisively faster while longer attempts hit conceptual friction${borderlineCount > 0 ? `, with ${borderlineCount} candidate(s) sitting near the pass boundary` : ''}.`
      );
    } else if (borderlineCount > 0) {
      sentences.push(
        `Completion time varied independently of marks (r = ${paceCorrelationR}), and ${borderlineCount} candidate(s) currently cluster within ±6% of the pass threshold.`
      );
    }
  } else if (borderlineCount > 0 && n > 1) {
    sentences.push(
      `${borderlineCount} candidate(s) currently cluster within ±6% of the ${passThresh}% pass mark, making targeted question review impactful.`
    );
  }

  const headline = `${regimeLabel} · ${
    matchedPriorCount >= 2 && meanShiftDelta !== null
      ? `${meanShiftDelta >= 0 ? '+' : ''}${meanShiftDelta}% Cohort Shift`
      : flowLabel
  }`;

  return {
    headline,
    summaryParagraph: sentences.join(' '),
    regimeLabel,
    regimeTone,
    medianPct,
    q1Pct,
    q3Pct,
    iqrPct,
    stdDevPct,
    borderlineCount,
    distinctionCount,
    matchedPriorCount,
    improvedCount,
    steadyCount,
    declinedCount,
    meanShiftDelta,
    topClimberName,
    topClimberDelta,
    flowLabel,
    flowTone,
    earlyAccPct,
    midAccPct,
    lateAccPct,
    paceLabel,
    paceCorrelationR,
  };
}

export interface QuestionStudentEntry {
  submissionId: string;
  studentKey: string;
  name: string;
  registerNumber: string;
  email: string;
  marksAwarded: number;
  maxMarks: number;
  timeSec: number;
  status: 'correct' | 'partial' | 'incorrect' | 'skipped' | 'pending';
  answerSummary?: string;
}

export interface SessionQuestionBreakdownItem {
  questionId: string;
  qNum: number;
  prompt: string;
  topic: string;
  typeLabel: string;
  rawType: Question['type'];
  maxMarks: number;
  avgMarks: number;
  accuracyPct: number;
  avgTimeSec: number;
  timedResponses: number;
  evaluatedSubmissions: number;
  correctCount: number;
  wrongCount: number;
  partialCount: number;
  skippedCount: number;
  pendingCount: number;
  correctStudents: QuestionStudentEntry[];
  wrongStudents: QuestionStudentEntry[];
  skippedStudents: QuestionStudentEntry[];
  pendingStudents: QuestionStudentEntry[];
}

export interface SessionQuestionBreakdownResult {
  items: SessionQuestionBreakdownItem[];
  evaluatedSubmissionCount: number;
  summaryOnlySubmissionCount: number;
}

function summarizeResponseForAudit(q: Question, rec?: QuestionResponseRecord): string {
  if (!rec || rec.evaluationState === 'unanswered') return 'No answer submitted';
  if (rec.textAnswer && rec.textAnswer.trim()) {
    const t = rec.textAnswer.trim();
    return t.length > 72 ? `${t.slice(0, 70)}...` : t;
  }
  if (rec.selectedOptionIds && rec.selectedOptionIds.length > 0) {
    const optMap = new Map((q.options || []).map((o) => [o.id, o.text]));
    const joined = rec.selectedOptionIds.map((id) => optMap.get(id) || id).join(', ');
    return joined.length > 72 ? `${joined.slice(0, 70)}...` : joined;
  }
  if (rec.evaluationState === 'auto_correct') return 'Marked correct';
  if (rec.evaluationState === 'auto_incorrect') return 'Incorrect selection';
  if (rec.evaluationState === 'pending_manual') return 'Awaiting manual grading';
  return 'Attempted';
}

export function buildSessionQuestionBreakdown(params: {
  examSubject?: string;
  totalMarks?: number;
  questions: Question[];
  submissions: Submission[];
  randomQuestionLimit?: number;
  questionTypeFilter?: string;
  resolveStudentKey?: (sub: Submission) => string;
}): SessionQuestionBreakdownResult {
  const {
    examSubject = 'General',
    totalMarks = 0,
    questions,
    submissions,
    randomQuestionLimit,
    questionTypeFilter = 'all',
    resolveStudentKey,
  } = params;

  const submittedList = submissions.filter(
    (s) => s.status === 'submitted' || Boolean(s.submittedAt) || s.status === 'in_progress'
  );
  const detailedSubs = submittedList.filter((s) => Object.keys(s.answers || {}).length > 0);
  const summaryOnlySubmissionCount = Math.max(0, submittedList.length - detailedSubs.length);

  // Use defined paper questions when available; otherwise synthesize Q01..Qnn from response keys
  let resolvedQuestions: Array<{ q: Question; qNum: number }> = questions.map((q, idx) => ({
    q,
    qNum: q.order && q.order > 0 ? q.order : idx + 1,
  }));

  if (resolvedQuestions.length === 0 && detailedSubs.length > 0) {
    const keySet = new Set<string>();
    for (const sub of detailedSubs) {
      for (const k of Object.keys(sub.answers || {})) {
        keySet.add(k);
      }
    }
    const sortedKeys = Array.from(keySet).sort((a, b) => {
      const na = Number(a.replace(/\D+/g, '')) || 0;
      const nb = Number(b.replace(/\D+/g, '')) || 0;
      return na - nb || a.localeCompare(b);
    });
    const maxRef = totalMarks > 0 ? totalMarks : detailedSubs[0]?.maxMarks || 0;
    const expectedServedCount =
      typeof randomQuestionLimit === 'number' &&
      randomQuestionLimit >= 1 &&
      randomQuestionLimit < sortedKeys.length
        ? Math.floor(randomQuestionLimit)
        : sortedKeys.length;
    const perQMax =
      expectedServedCount > 0 && maxRef > 0
        ? Number((maxRef / expectedServedCount).toFixed(2))
        : 1;

    resolvedQuestions = sortedKeys.map((qKey, idx) => {
      let detectedTopic = '';
      for (const s of detailedSubs) {
        const t = s.answers?.[qKey]?.topic;
        if (t) {
          detectedTopic = t;
          break;
        }
      }
      return {
        q: {
          id: qKey,
          type: 'single_choice',
          topic: detectedTopic || examSubject || 'General',
          prompt: `${qKey} · Recorded in Google DataBase`,
          options: [],
          correctOptionIds: [],
          marks: perQMax,
          negativeMarks: 0,
          order: idx + 1,
        },
        qNum: idx + 1,
      };
    });
  }

  const isSubsetExam = Boolean(
    typeof randomQuestionLimit === 'number' &&
      randomQuestionLimit >= 1 &&
      randomQuestionLimit < resolvedQuestions.length
  );

  const items: SessionQuestionBreakdownItem[] = [];

  for (const { q, qNum } of resolvedQuestions) {
    const typeLabel = formatQuestionTypeLabel(q);
    if (
      questionTypeFilter !== 'all' &&
      typeLabel.toLowerCase() !== questionTypeFilter.toLowerCase()
    ) {
      continue;
    }

    const maxM = Math.max(0, q.marks || 0);
    const correctStudents: QuestionStudentEntry[] = [];
    const wrongStudents: QuestionStudentEntry[] = [];
    const skippedStudents: QuestionStudentEntry[] = [];
    const pendingStudents: QuestionStudentEntry[] = [];

    let partialCount = 0;
    let marksSum = 0;
    let timeSum = 0;
    let timedResponses = 0;
    let servedSubsCount = 0;

    for (const sub of detailedSubs) {
      const rec = getSubmissionAnswerForQuestion(sub, q, qNum - 1);
      const subAnswerCount = Object.keys(sub.answers || {}).length;
      if (
        (isSubsetExam || sub.source === 'sheet_sync') &&
        subAnswerCount > 0 &&
        subAnswerCount < resolvedQuestions.length &&
        !rec
      ) {
        continue;
      }
      servedSubsCount += 1;
      const status = classifyResponseStatus(q, rec);
      const obtained = Math.max(0, Number(rec?.marksAwarded ?? 0));
      const timeSec = Math.max(0, Math.round(Number(rec?.timeSpentSeconds ?? 0)));

      const fallbackKey =
        sub.registerNumber.trim().toLowerCase() ||
        (sub.studentEmail || '').trim().toLowerCase() ||
        sub.id;
      const studentKey = resolveStudentKey ? resolveStudentKey(sub) : fallbackKey;

      const entry: QuestionStudentEntry = {
        submissionId: sub.id,
        studentKey,
        name: sub.studentName || 'Unknown Student',
        registerNumber: sub.registerNumber || '—',
        email: sub.studentEmail || '',
        marksAwarded: round1(obtained),
        maxMarks: round1(maxM),
        timeSec,
        status,
        answerSummary: summarizeResponseForAudit(q, rec),
      };

      if (timeSec > 0) {
        timeSum += timeSec;
        timedResponses += 1;
      }

      if (status === 'skipped') {
        skippedStudents.push(entry);
      } else if (status === 'correct') {
        marksSum += obtained;
        correctStudents.push(entry);
      } else if (status === 'pending') {
        pendingStudents.push(entry);
      } else {
        marksSum += obtained;
        if (status === 'partial') partialCount += 1;
        wrongStudents.push(entry);
      }
    }

    const evalBase = servedSubsCount;
    const avgMarks = evalBase > 0 ? round1(marksSum / evalBase) : 0;
    const attemptedNonPending = correctStudents.length + wrongStudents.length;
    const fullAccuracyPct =
      attemptedNonPending > 0
        ? clampPct(((correctStudents.length + partialCount * 0.5) / attemptedNonPending) * 100)
        : maxM > 0 && evalBase > 0
          ? clampPct((avgMarks / maxM) * 100)
          : 0;
    const avgTimeSec = timedResponses > 0 ? Math.round(timeSum / timedResponses) : 0;

    // Sort student lists nicely (fastest accurate first for correct; highest marks/name for wrong; alphabetical for skipped)
    correctStudents.sort((a, b) => (a.timeSec || 9999) - (b.timeSec || 9999) || a.name.localeCompare(b.name));
    wrongStudents.sort((a, b) => b.marksAwarded - a.marksAwarded || a.name.localeCompare(b.name));
    skippedStudents.sort((a, b) => a.name.localeCompare(b.name));
    pendingStudents.sort((a, b) => a.name.localeCompare(b.name));

    items.push({
      questionId: q.id,
      qNum,
      prompt: q.prompt || `Question ${qNum}`,
      topic: q.topic || examSubject || 'General',
      typeLabel,
      rawType: q.type,
      maxMarks: round1(maxM),
      avgMarks,
      accuracyPct: fullAccuracyPct,
      avgTimeSec,
      timedResponses,
      evaluatedSubmissions: evalBase,
      correctCount: correctStudents.length,
      wrongCount: wrongStudents.length,
      partialCount,
      skippedCount: skippedStudents.length,
      pendingCount: pendingStudents.length,
      correctStudents,
      wrongStudents,
      skippedStudents,
      pendingStudents,
    });
  }

  return {
    items,
    evaluatedSubmissionCount: detailedSubs.length,
    summaryOnlySubmissionCount,
  };
}


