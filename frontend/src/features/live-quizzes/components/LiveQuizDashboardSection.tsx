import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileCode2,
  Loader2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  Trash2,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { adminApi, type AdminExamSummary } from '../../../services/api';
import {
  getEffectiveExamTotalMarks,
  getSubmissionAnswerForQuestion,
} from '../../../services/evaluationEngine';
import {
  fetchExamConfigFromDrive,
  fetchSheetSubmissionsForExam,
} from '../../../services/integrations/googleSheetsService';
import {
  isSimulationActivelyTicking,
  startOrEnsureLiveSimulation,
} from '../../../services/playgroundSimulator';
import type { Exam, Submission } from '../../../types';

interface LiveQuizDashboardSectionProps {
  exams: AdminExamSummary[];
  selectedQuizId: string | null;
  onSelectQuiz: (quizId: string) => void;
  onOpenEditor: (examId: string) => void;
  onOpenResults: (examId: string) => void;
  onConvertExamClick: (sourceExamId: string) => void;
  onDownloadHtml: (exam: Exam) => void;
  onDeleteQuiz?: (quiz: AdminExamSummary) => void;
  onRefreshParent?: () => void;
}

type PollIntervalMs = 1000 | 2000 | 5000 | 0;

interface QuestionAnswerChip {
  qNumber: string;
  status: 'correct' | 'wrong' | 'unanswered' | 'pending';
  choiceLabel: string;
  rawText: string;
  marksAwarded: number;
  timeSpentSeconds: number;
}

interface ClanLeaderboardEntry {
  clanKey: string;
  clanName: string;
  totalMarks: number;
  maxPossibleTotal: number;
  totalCorrectCount: number;
  avgMarks: number;
  avgAccuracyPct: number;
  activeCount: number;
  submittedCount: number;
  rosterCount: number;
  topScorerName: string;
  topScorerMarks: number;
  members: EnrichedParticipant[];
}

interface EnrichedParticipant {
  submission: Submission;
  rank: number;
  clanName: string;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  servedCount: number;
  effectiveMarks: number;
  effectiveMaxMarks: number;
  pct: number;
  isMalpractice: boolean;
  isInProgress: boolean;
  questionBreakdown: QuestionAnswerChip[];
}

function formatSecondsCompact(sec: number): string {
  const safe = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export const LiveQuizDashboardSection: React.FC<LiveQuizDashboardSectionProps> = ({
  exams,
  selectedQuizId,
  onSelectQuiz,
  onOpenEditor,
  onOpenResults,
  onConvertExamClick,
  onDownloadHtml,
  onDeleteQuiz,
  onRefreshParent,
}) => {
  const liveQuizzes = useMemo(
    () => exams.filter((ex) => ex.sessionMode === 'live_quiz'),
    [exams]
  );

  const convertibleSources = useMemo(
    () => exams.filter((ex) => ex.sessionMode !== 'live_quiz'),
    [exams]
  );

  const activeQuiz = useMemo(() => {
    if (liveQuizzes.length === 0) return null;
    if (selectedQuizId) {
      const found = liveQuizzes.find((q) => q.id === selectedQuizId);
      if (found) return found;
    }
    return liveQuizzes[0];
  }, [liveQuizzes, selectedQuizId]);

  const [participants, setParticipants] = useState<Submission[]>([]);
  const [quizDetail, setQuizDetail] = useState<Exam | null>(null);
  const [pollMs, setPollMs] = useState<PollIntervalMs>(1000);
  const [isPollingNow, setIsPollingNow] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [clanFilter, setClanFilter] = useState<string>('all');
  const [expandedClanKey, setExpandedClanKey] = useState<string | null>(null);
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const [quickConvertSourceId, setQuickConvertSourceId] = useState<string>('');

  const pollInFlightRef = useRef(false);
  const hydratedDriveQuizIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!quickConvertSourceId && convertibleSources.length > 0) {
      setQuickConvertSourceId(convertibleSources[0].id);
    }
  }, [convertibleSources, quickConvertSourceId]);

  useEffect(() => {
    setClanFilter('all');
    setExpandedClanKey(null);
    setExpandedStudentId(null);
  }, [activeQuiz?.id]);

  const loadLiveQuizSnapshot = useCallback(
    async (quiz: AdminExamSummary, pullRemote: boolean) => {
      if (pollInFlightRef.current) return;
      pollInFlightRef.current = true;
      setIsPollingNow(true);
      try {
        let targetQuiz: Exam = quiz;
        if (
          pullRemote &&
          navigator.onLine &&
          quiz.questions.length === 0 &&
          !hydratedDriveQuizIdsRef.current.has(quiz.id) &&
          (quiz.configFileId || quiz.googleDocId || quiz.testCode)
        ) {
          hydratedDriveQuizIdsRef.current.add(quiz.id);
          try {
            const driveRes = await fetchExamConfigFromDrive({
              scriptUrl: quiz.scriptUrl,
              spreadsheetId: quiz.spreadsheetId,
              configFileId: quiz.configFileId,
              googleDocId: quiz.googleDocId,
              testCode: quiz.testCode,
            });
            if (driveRes.ok && (driveRes.config || driveRes.googleDocText)) {
              const hydrated = await adminApi.hydrateExamFromDriveConfig(
                {
                  testCode: quiz.testCode || '',
                  examName: quiz.title,
                  facultyId: quiz.facultyId || '',
                  facultyName: quiz.createdByName || '',
                  createdDate: (quiz.createdAt || '').slice(0, 10),
                  examDate: quiz.examDate || '',
                  scheduleWindow: `${quiz.windowStart || '09:00'} - ${quiz.windowEnd || '11:00'}`,
                  totalMarks: quiz.totalMarks || 0,
                  eligibleStudents: quiz.allowedStudents?.length || 0,
                  attended: quiz.submissionCount || 0,
                  notAppeared: 0,
                  averageMark: 0,
                  highestMark: 0,
                  googleDocName: '',
                  googleDocId: quiz.googleDocId || '',
                  configFileId: quiz.configFileId || '',
                  resultTabName: quiz.subSheetName || '',
                  distributionType: 'HTML',
                  paperRole: quiz.paperRole,
                  parentPaperTestCode: quiz.parentPaperTestCode,
                  slotName: quiz.slotName,
                  sessionMode: quiz.sessionMode,
                },
                driveRes.config,
                { googleDocText: driveRes.googleDocText }
              );
              targetQuiz = hydrated.exam;
            }
          } catch {
            // Continue with sheet sync even if Drive config hydration fails
          }
        }

        if (pullRemote && (navigator.onLine || isSimulationActivelyTicking(targetQuiz.id))) {
          const remote = await fetchSheetSubmissionsForExam(targetQuiz);
          if (remote.ok) {
            await adminApi.mergeSheetSubmissions(targetQuiz.id, remote.rows, remote.found);
            setSyncError(null);
          } else if (remote.message) {
            setSyncError(remote.message);
          }
        }
        const liveRes = await adminApi.getLiveQuizParticipants(targetQuiz.id);
        setQuizDetail(liveRes.exam);
        setParticipants(liveRes.participants);
        setLastSyncedAt(new Date().toLocaleTimeString());
      } catch (err) {
        setSyncError(
          err instanceof Error ? err.message : 'Unable to refresh live quiz leaderboard.'
        );
      } finally {
        pollInFlightRef.current = false;
        setIsPollingNow(false);
      }
    },
    []
  );

  // Initial load whenever activeQuiz changes
  useEffect(() => {
    if (!activeQuiz) {
      setParticipants([]);
      setQuizDetail(null);
      return;
    }
    loadLiveQuizSnapshot(activeQuiz, true);
  }, [activeQuiz?.id, loadLiveQuizSnapshot]);

  // 1-second / configurable auto-poll loop with in-flight guard
  useEffect(() => {
    if (!activeQuiz || pollMs === 0) return;
    const timer = window.setInterval(() => {
      loadLiveQuizSnapshot(activeQuiz, true);
    }, pollMs);
    return () => window.clearInterval(timer);
  }, [activeQuiz, pollMs, loadLiveQuizSnapshot]);

  const effectiveExam = quizDetail || activeQuiz;

  // Build question lookup and inferred question count from submissions if question bank is unhydrated
  const inferredQuestionCountFromSubmissions = useMemo(() => {
    let maxQ = 0;
    for (const sub of participants) {
      const count = Object.keys(sub.answers || {}).length;
      if (count > maxQ) maxQ = count;
    }
    return maxQ;
  }, [participants]);

  const bankQuestionCount =
    (effectiveExam?.questions.length || 0) > 0
      ? effectiveExam!.questions.length
      : inferredQuestionCountFromSubmissions;

  const servedQuestionCount =
    effectiveExam?.randomQuestionLimit &&
    effectiveExam.randomQuestionLimit > 0 &&
    effectiveExam.randomQuestionLimit < bankQuestionCount
      ? Math.floor(effectiveExam.randomQuestionLimit)
      : bankQuestionCount;

  const effectiveMaxMarks = useMemo(() => {
    const fromExam = effectiveExam ? getEffectiveExamTotalMarks(effectiveExam) : 0;
    if (fromExam > 0) return fromExam;
    let maxSubM = 0;
    for (const sub of participants) {
      if ((sub.maxMarks || 0) > maxSubM) maxSubM = sub.maxMarks;
    }
    return maxSubM > 0 ? maxSubM : servedQuestionCount;
  }, [effectiveExam, participants, servedQuestionCount]);

  // Build clan lookup from roster (ID / email -> clanName)
  const rosterClanMap = useMemo(() => {
    const byId = new Map<string, string>();
    const byEmail = new Map<string, string>();
    const rosterCountByClan = new Map<string, { label: string; count: number }>();

    for (const stu of effectiveExam?.allowedStudents || []) {
      const cleanClan = (stu.clanName || '').trim();
      if (!cleanClan) continue;
      if (stu.registerNumber) {
        const regLower = stu.registerNumber.trim().toLowerCase();
        const regCanon = regLower.replace(/[\s_-]+/g, '');
        byId.set(regLower, cleanClan);
        if (regCanon) byId.set(regCanon, cleanClan);
      }
      if (stu.email) {
        byEmail.set(stu.email.trim().toLowerCase(), cleanClan);
      }
      const key = cleanClan.toLowerCase();
      const prev = rosterCountByClan.get(key) || { label: cleanClan, count: 0 };
      prev.count += 1;
      rosterCountByClan.set(key, prev);
    }

    return { byId, byEmail, rosterCountByClan };
  }, [effectiveExam]);

  const enrichedParticipants = useMemo<EnrichedParticipant[]>(() => {
    const examQuestions = effectiveExam?.questions || [];

    const rows = participants.map((sub) => {
      const answerRecords = Object.entries(sub.answers || {}).filter(
        ([, ans]) => ans.textAnswer !== '__NOT_SERVED__'
      );

      const questionBreakdown: QuestionAnswerChip[] = [];

      if (examQuestions.length > 0) {
        examQuestions.forEach((q, idx) => {
          const rec = getSubmissionAnswerForQuestion(sub, q, idx);
          if (rec?.textAnswer === '__NOT_SERVED__') return;
          const qNum = `Q${String(idx + 1).padStart(2, '0')}`;
          const rawText = (rec?.textAnswer || '').trim();
          const liveMatch = rawText.match(/^(correct|wrong|incorrect)(?:\s*\(([^)]+)\))?$/i);

          let choiceLabel = '';
          if (liveMatch && liveMatch[2]) {
            choiceLabel = liveMatch[2].trim().toUpperCase();
          } else if (rec?.selectedOptionIds && rec.selectedOptionIds.length > 0) {
            const labels = rec.selectedOptionIds.map((optId) => {
              const foundIdx = q.options.findIndex((o) => o.id === optId);
              if (foundIdx >= 0) return String.fromCharCode(65 + foundIdx);
              return String(optId).trim().toUpperCase();
            });
            choiceLabel = labels.join(';');
          } else if (rawText && !/^(unanswered|not served|not_served)$/i.test(rawText)) {
            choiceLabel = rawText;
          }

          const isCorrect =
            rec?.evaluationState === 'auto_correct' ||
            rec?.isCorrect === true ||
            Boolean(liveMatch && liveMatch[1].toLowerCase() === 'correct');
          const isWrong =
            !isCorrect &&
            (rec?.evaluationState === 'auto_incorrect' ||
              Boolean(
                liveMatch &&
                  (liveMatch[1].toLowerCase() === 'wrong' ||
                    liveMatch[1].toLowerCase() === 'incorrect')
              ));
          const isUnanswered =
            !rec ||
            rec.evaluationState === 'unanswered' ||
            (!isCorrect && !isWrong && (!rawText || /^unanswered$/i.test(rawText)));

          const status: QuestionAnswerChip['status'] = isCorrect
            ? 'correct'
            : isWrong
              ? 'wrong'
              : isUnanswered
                ? 'unanswered'
                : 'pending';

          const awarded =
            typeof rec?.marksAwarded === 'number'
              ? rec.marksAwarded
              : isCorrect
                ? q.marks || 1
                : 0;

          questionBreakdown.push({
            qNumber: qNum,
            status,
            choiceLabel: choiceLabel || (isCorrect ? '✓' : isWrong ? '✗' : '—'),
            rawText:
              rawText ||
              (isCorrect
                ? `Correct${choiceLabel ? ` (${choiceLabel})` : ''}`
                : isWrong
                  ? `Wrong${choiceLabel ? ` (${choiceLabel})` : ''}`
                  : 'Unanswered'),
            marksAwarded: awarded,
            timeSpentSeconds: rec?.timeSpentSeconds || 0,
          });
        });
      } else {
        const sortedEntries = [...answerRecords].sort(([ka], [kb]) => {
          const na = Number(ka.replace(/\D+/g, '')) || 0;
          const nb = Number(kb.replace(/\D+/g, '')) || 0;
          return na - nb;
        });

        sortedEntries.forEach(([qKey, rec], idx) => {
          const numMatch = qKey.match(/q[_\s-]*(\d+)/i);
          const qNum = numMatch
            ? `Q${String(Number(numMatch[1])).padStart(2, '0')}`
            : `Q${String(idx + 1).padStart(2, '0')}`;
          const rawText = (rec.textAnswer || '').trim();
          const liveMatch = rawText.match(/^(correct|wrong|incorrect)(?:\s*\(([^)]+)\))?$/i);
          const choiceLabel = liveMatch?.[2]
            ? liveMatch[2].trim().toUpperCase()
            : rec.selectedOptionIds?.length
              ? rec.selectedOptionIds.join(';').toUpperCase()
              : '';
          const isCorrect =
            rec.evaluationState === 'auto_correct' ||
            rec.isCorrect === true ||
            Boolean(liveMatch && liveMatch[1].toLowerCase() === 'correct');
          const isWrong =
            !isCorrect &&
            (rec.evaluationState === 'auto_incorrect' ||
              Boolean(
                liveMatch &&
                  (liveMatch[1].toLowerCase() === 'wrong' ||
                    liveMatch[1].toLowerCase() === 'incorrect')
              ));
          const isUnanswered =
            rec.evaluationState === 'unanswered' ||
            (!isCorrect && !isWrong && (!rawText || /^unanswered$/i.test(rawText)));

          const status: QuestionAnswerChip['status'] = isCorrect
            ? 'correct'
            : isWrong
              ? 'wrong'
              : isUnanswered
                ? 'unanswered'
                : 'pending';

          questionBreakdown.push({
            qNumber: qNum,
            status,
            choiceLabel: choiceLabel || (isCorrect ? '✓' : isWrong ? '✗' : '—'),
            rawText: rawText || 'Unanswered',
            marksAwarded:
              typeof rec.marksAwarded === 'number' ? rec.marksAwarded : isCorrect ? 1 : 0,
            timeSpentSeconds: rec.timeSpentSeconds || 0,
          });
        });
      }

      const correctCount = questionBreakdown.filter((q) => q.status === 'correct').length;
      const wrongCount = questionBreakdown.filter((q) => q.status === 'wrong').length;
      const answeredCount = questionBreakdown.filter(
        (q) => q.status !== 'unanswered'
      ).length;
      const resolvedServed =
        questionBreakdown.length > 0 ? questionBreakdown.length : servedQuestionCount;

      const subRegLow = (sub.registerNumber || '').trim().toLowerCase();
      const subRegCanon = subRegLow.replace(/[\s_-]+/g, '');
      const resolvedClan =
        (sub.clanName || '').trim() ||
        rosterClanMap.byId.get(subRegLow) ||
        rosterClanMap.byId.get(subRegCanon) ||
        rosterClanMap.byEmail.get((sub.studentEmail || '').trim().toLowerCase()) ||
        'Unassigned Clan';

      const maxM = sub.maxMarks > 0 ? sub.maxMarks : effectiveMaxMarks;
      const breakdownMarksSum = questionBreakdown.reduce(
        (sum, q) => sum + (q.marksAwarded > 0 ? q.marksAwarded : 0),
        0
      );
      const rawMarks = Number(sub.totalMarksObtained) || 0;
      const marks = Math.max(rawMarks, breakdownMarksSum);
      const pct = maxM > 0 ? Math.round((marks / maxM) * 1000) / 10 : 0;

      return {
        submission: sub,
        rank: 0,
        clanName: resolvedClan,
        answeredCount,
        correctCount,
        wrongCount,
        servedCount: resolvedServed,
        effectiveMarks: marks,
        effectiveMaxMarks: maxM,
        pct,
        isMalpractice: Boolean(
          sub.proctoringStatus &&
            sub.proctoringStatus.toLowerCase().includes('malpractice')
        ),
        isInProgress: sub.status === 'in_progress',
        questionBreakdown,
      };
    });

    rows.sort((a, b) => {
      if (b.effectiveMarks !== a.effectiveMarks) {
        return b.effectiveMarks - a.effectiveMarks;
      }
      if (b.correctCount !== a.correctCount) {
        return b.correctCount - a.correctCount;
      }
      if (a.submission.totalTimeSpentSeconds !== b.submission.totalTimeSpentSeconds) {
        return a.submission.totalTimeSpentSeconds - b.submission.totalTimeSpentSeconds;
      }
      if (b.answeredCount !== a.answeredCount) {
        return b.answeredCount - a.answeredCount;
      }
      return a.submission.studentName.localeCompare(b.submission.studentName);
    });

    return rows.map((row, idx) => ({ ...row, rank: idx + 1 }));
  }, [participants, rosterClanMap, effectiveExam, effectiveMaxMarks, servedQuestionCount]);

  const clanLeaderboard = useMemo<ClanLeaderboardEntry[]>(() => {
    const clanBuckets = new Map<
      string,
      {
        clanName: string;
        members: EnrichedParticipant[];
      }
    >();

    for (const [k, info] of rosterClanMap.rosterCountByClan.entries()) {
      clanBuckets.set(k, { clanName: info.label, members: [] });
    }

    for (const item of enrichedParticipants) {
      const key = item.clanName.trim().toLowerCase() || 'unassigned clan';
      const bucket = clanBuckets.get(key) || {
        clanName: item.clanName || 'Unassigned Clan',
        members: [],
      };
      bucket.members.push(item);
      clanBuckets.set(key, bucket);
    }

    const entries: ClanLeaderboardEntry[] = Array.from(clanBuckets.entries()).map(
      ([clanKey, bucket]) => {
        const sortedMembers = [...bucket.members].sort((a, b) => {
          if (b.effectiveMarks !== a.effectiveMarks) return b.effectiveMarks - a.effectiveMarks;
          if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
          return a.submission.totalTimeSpentSeconds - b.submission.totalTimeSpentSeconds;
        });

        const totalMarks = sortedMembers.reduce((sum, m) => sum + m.effectiveMarks, 0);
        const totalCorrectCount = sortedMembers.reduce((sum, m) => sum + m.correctCount, 0);
        const maxPossibleTotal = sortedMembers.reduce(
          (sum, m) => sum + (m.effectiveMaxMarks || effectiveMaxMarks),
          0
        );
        const avgMarks =
          sortedMembers.length > 0
            ? Math.round((totalMarks / sortedMembers.length) * 100) / 100
            : 0;
        const avgAccuracyPct =
          sortedMembers.length > 0
            ? Math.round(
                (sortedMembers.reduce((sum, m) => sum + m.pct, 0) / sortedMembers.length) * 10
              ) / 10
            : 0;
        const submittedCount = sortedMembers.filter((m) => !m.isInProgress).length;
        const rosterInfo = rosterClanMap.rosterCountByClan.get(clanKey);
        const topMember = sortedMembers[0];

        return {
          clanKey,
          clanName: bucket.clanName,
          totalMarks,
          maxPossibleTotal,
          totalCorrectCount,
          avgMarks,
          avgAccuracyPct,
          activeCount: sortedMembers.length,
          submittedCount,
          rosterCount: rosterInfo?.count || sortedMembers.length,
          topScorerName: topMember ? topMember.submission.studentName : 'No active member',
          topScorerMarks: topMember ? topMember.effectiveMarks : 0,
          members: sortedMembers,
        };
      }
    );

    entries.sort((a, b) => {
      if (b.totalMarks !== a.totalMarks) return b.totalMarks - a.totalMarks;
      if (b.totalCorrectCount !== a.totalCorrectCount)
        return b.totalCorrectCount - a.totalCorrectCount;
      if (b.avgMarks !== a.avgMarks) return b.avgMarks - a.avgMarks;
      if (b.topScorerMarks !== a.topScorerMarks) return b.topScorerMarks - a.topScorerMarks;
      if (b.activeCount !== a.activeCount) return b.activeCount - a.activeCount;
      return a.clanName.localeCompare(b.clanName);
    });

    return entries;
  }, [enrichedParticipants, rosterClanMap, effectiveMaxMarks]);

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedParticipants.filter((item) => {
      if (clanFilter !== 'all' && item.clanName.trim().toLowerCase() !== clanFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.submission.studentName.toLowerCase().includes(q) ||
        item.submission.registerNumber.toLowerCase().includes(q) ||
        (item.submission.studentEmail || '').toLowerCase().includes(q) ||
        item.clanName.toLowerCase().includes(q)
      );
    });
  }, [enrichedParticipants, clanFilter, searchQuery]);

  const inProgressCount = enrichedParticipants.filter((p) => p.isInProgress).length;
  const submittedCount = enrichedParticipants.length - inProgressCount;
  const topClan = clanLeaderboard[0] || null;
  const topIndividual = enrichedParticipants[0] || null;

  if (liveQuizzes.length === 0) {
    return (
      <div className="apple-card-static p-8 sm:p-10 text-center space-y-5">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8F0FE] text-[#0071E3]">
          <Radio className="h-6 w-6" />
        </div>
        <div className="space-y-2 max-w-xl mx-auto">
          <h2 className="font-display text-xl font-bold text-[#1D1D1F]">
            No Live Quiz Sessions Created Yet
          </h2>
          <p className="text-sm text-[#6E6E73] leading-relaxed">
            Convert any existing Exam Paper or Session Slot into a Live Quiz session to enable clan rosters, per-question Google Sheet sync, and real-time Clan &amp; Individual Leaderboards.
          </p>
        </div>

        {convertibleSources.length > 0 && (
          <div className="mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 max-w-xl pt-2">
            <select
              value={quickConvertSourceId}
              onChange={(e) => setQuickConvertSourceId(e.target.value)}
              className="min-h-[40px] flex-1 rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
            >
              {convertibleSources.map((src) => (
                <option key={src.id} value={src.id}>
                  {src.title}
                  {src.slotName ? ` · Slot: ${src.slotName}` : ''} (
                  {src.testCode || src.questions.length + ' Qs'})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                if (quickConvertSourceId) {
                  onConvertExamClick(quickConvertSourceId);
                }
              }}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-colors whitespace-nowrap"
            >
              <Radio className="h-3.5 w-3.5" />
              Convert to Live Quiz
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Live Quiz Selector & Auto-Poll Toolbar */}
      <div className="apple-card-static p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          <div className="min-w-0 flex-1 max-w-md">
            <label
              htmlFor="live-quiz-select"
              className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6E6E73] mb-1"
            >
              Active Live Quiz Session
            </label>
            <select
              id="live-quiz-select"
              value={activeQuiz?.id || ''}
              onChange={(e) => onSelectQuiz(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
            >
              {liveQuizzes.map((qz) => (
                <option key={qz.id} value={qz.id}>
                  {qz.slotName ? `${qz.title} · ${qz.slotName}` : qz.title} (
                  {qz.testCode || qz.subSheetName || 'Live'})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1 text-xs text-[#6E6E73]">
            <div className="flex items-center gap-2">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  pollMs > 0 && navigator.onLine
                    ? 'bg-[#248A3D] animate-pulse'
                    : 'bg-[#86868B]'
                }`}
              />
              <span className="font-semibold text-[#1D1D1F]">
                {pollMs > 0 ? `Live Polling (${pollMs / 1000}s)` : 'Polling Paused'}
              </span>
              {lastSyncedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">Updated {lastSyncedAt}</span>
                </>
              )}
            </div>
            {effectiveExam?.subSheetName && (
              <p className="font-mono text-[11px] text-[#1E6F31] truncate">
                Data Base Tab: {effectiveExam.subSheetName}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center rounded-xl border border-black/[0.1] bg-[#F5F5F7] p-1">
            {([1000, 2000, 5000, 0] as PollIntervalMs[]).map((ms) => {
              const active = pollMs === ms;
              return (
                <button
                  key={ms}
                  type="button"
                  onClick={() => setPollMs(ms)}
                  className={`min-h-[32px] inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-white text-[#0071E3] shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {ms === 0 ? (
                    <>
                      <Pause className="h-3 w-3" />
                      Paused
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3" />
                      {ms / 1000}s
                    </>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              if (activeQuiz) {
                loadLiveQuizSnapshot(activeQuiz, true);
                onRefreshParent?.();
              }
            }}
            disabled={!activeQuiz || isPollingNow}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:opacity-60"
          >
            {isPollingNow ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0071E3]" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5 text-[#0071E3]" />
            )}
            Refresh
          </button>

          {effectiveExam && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (effectiveExam.questions.length === 0) {
                    setSyncError('Add at least one question to simulate live participants & marks.');
                    return;
                  }
                  setSyncError(null);
                  startOrEnsureLiveSimulation(effectiveExam, true);
                  if (activeQuiz) {
                    void loadLiveQuizSnapshot(activeQuiz, true);
                  }
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/30 bg-[#E8F0FE] px-3.5 py-2 text-xs font-semibold text-[#0071E3] hover:bg-[#D7E6FD] transition-colors"
              >
                <Radio className="h-3.5 w-3.5" />
                {isSimulationActivelyTicking(effectiveExam.id)
                  ? 'Restart Live Sim'
                  : 'Simulate Live Quiz'}
              </button>
              <button
                type="button"
                onClick={() => onDownloadHtml(effectiveExam)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-[#248A3D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E7533]"
              >
                <FileCode2 className="h-3.5 w-3.5" />
                Live Quiz HTML
              </button>
              <button
                type="button"
                onClick={() => onOpenEditor(effectiveExam.id)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
              >
                <Settings2 className="h-3.5 w-3.5" />
                Configure
              </button>
              <button
                type="button"
                onClick={() => onOpenResults(effectiveExam.id)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3A3A3C]"
              >
                Full Results
              </button>
              {activeQuiz && onDeleteQuiz && (
                <button
                  type="button"
                  onClick={() => onDeleteQuiz(activeQuiz)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full border border-[#D70015]/25 bg-[#FFECEE] px-3.5 py-2 text-xs font-semibold text-[#D70015] hover:bg-[#FFD9DD] transition-colors"
                  title="Delete this Live Quiz session"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Quiz
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {syncError && (
        <div
          role="status"
          className="rounded-2xl border border-[#D70015]/20 bg-[#FFECEE] px-4 py-3 text-xs text-[#D70015]"
        >
          Data Base polling warning: {syncError}
        </div>
      )}

      {/* Single-Elevation KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="apple-card-static p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6E6E73]">
            <span>Participants</span>
            <Users className="h-4 w-4 text-[#0071E3]" />
          </div>
          <p className="font-display text-2xl font-bold tabular-nums text-[#1D1D1F]">
            {enrichedParticipants.length}
            {effectiveExam?.allowedStudents && effectiveExam.allowedStudents.length > 0 && (
              <span className="text-sm font-medium text-[#6E6E73]">
                {' '}
                / {effectiveExam.allowedStudents.length}
              </span>
            )}
          </p>
          <p className="text-xs text-[#6E6E73] tabular-nums">
            {inProgressCount} live now · {submittedCount} submitted
          </p>
        </div>

        <div className="apple-card-static p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6E6E73]">
            <span>Leading Clan</span>
            <Trophy className="h-4 w-4 text-[#B06000]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#1D1D1F] truncate">
            {topClan ? topClan.clanName : '—'}
          </p>
          <p className="text-xs text-[#6E6E73] tabular-nums">
            {topClan
              ? `${topClan.totalMarks} total pts · ${topClan.totalCorrectCount} correct · ${topClan.activeCount} active`
              : 'Waiting for candidates'}
          </p>
        </div>

        <div className="apple-card-static p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6E6E73]">
            <span>Top Individual</span>
            <Trophy className="h-4 w-4 text-[#0071E3]" />
          </div>
          <p className="font-display text-2xl font-bold text-[#1D1D1F] truncate">
            {topIndividual ? topIndividual.submission.studentName : '—'}
          </p>
          <p className="text-xs text-[#6E6E73] tabular-nums truncate">
            {topIndividual
              ? `${topIndividual.effectiveMarks} / ${topIndividual.effectiveMaxMarks} marks (${topIndividual.correctCount} correct) · ${topIndividual.clanName}`
              : 'No scores synced yet'}
          </p>
        </div>

        <div className="apple-card-static p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6E6E73]">
            <span>Quiz Format</span>
            <Clock className="h-4 w-4 text-[#248A3D]" />
          </div>
          <p className="font-display text-2xl font-bold tabular-nums text-[#1D1D1F]">
            {servedQuestionCount}
            {servedQuestionCount < bankQuestionCount ? ` / ${bankQuestionCount}` : ''} Qs
          </p>
          <p className="text-xs text-[#6E6E73] tabular-nums">
            {effectiveMaxMarks} max marks · {effectiveExam?.durationMinutes || 30} min
          </p>
        </div>
      </div>

      {/* Main Split: Clan Leaderboard (5 cols) + Individual Leaderboard (7 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Clan Leaderboard */}
        <section className="xl:col-span-5 apple-card-static overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-black/[0.06] px-6 py-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#1D1D1F]">
                Clan Leaderboard ({clanLeaderboard.length})
              </h2>
              <p className="text-xs text-[#6E6E73] mt-0.5">
                Ranked by total clan score, correct answers, average per member, and top individual mark
              </p>
            </div>
            {clanFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setClanFilter('all')}
                className="text-xs font-semibold text-[#0071E3] hover:underline"
              >
                Show All
              </button>
            )}
          </div>

          {clanLeaderboard.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-[#6E6E73]">
              No clans registered or joined yet. Once candidates open the Live Quiz HTML file, their clan standings appear here every second.
            </div>
          ) : (
            <div className="divide-y divide-black/[0.06]">
              {clanLeaderboard.map((clan, idx) => {
                const rank = idx + 1;
                const isExpanded = expandedClanKey === clan.clanKey;
                const isFiltered = clanFilter === clan.clanKey;
                return (
                  <div key={clan.clanKey} className="bg-white">
                    <div className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-[#FBFBFD] transition-colors">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedClanKey(isExpanded ? null : clan.clanKey)
                        }
                        className="flex flex-1 items-center gap-3 text-left min-w-0"
                      >
                        <span
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold tabular-nums ${
                            rank === 1
                              ? 'bg-[#FEF7E0] text-[#935000]'
                              : rank === 2
                                ? 'bg-[#E8F0FE] text-[#0071E3]'
                                : rank === 3
                                  ? 'bg-[#EBF9EE] text-[#1E6F31]'
                                  : 'bg-[#F5F5F7] text-[#6E6E73]'
                          }`}
                        >
                          #{rank}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5 text-[#6E6E73] shrink-0" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 text-[#6E6E73] shrink-0" />
                            )}
                            <span className="font-display text-sm font-bold text-[#1D1D1F] truncate">
                              {clan.clanName}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#6E6E73] tabular-nums pl-5 truncate">
                            {clan.activeCount}/{clan.rosterCount} active · {clan.totalCorrectCount} correct · Avg {clan.avgMarks} pts
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <p className="font-display text-base font-bold tabular-nums text-[#1D1D1F]">
                            {clan.totalMarks}
                            <span className="text-[11px] font-medium text-[#6E6E73]"> pts</span>
                          </p>
                          <p className="text-[11px] font-medium tabular-nums text-[#6E6E73]">
                            {clan.avgAccuracyPct}% avg
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setClanFilter(isFiltered ? 'all' : clan.clanKey)
                          }
                          className={`min-h-[32px] rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            isFiltered
                              ? 'border-[#0071E3] bg-[#0071E3] text-white'
                              : 'border-black/[0.1] bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#EBEBF0]'
                          }`}
                        >
                          {isFiltered ? 'Filtered' : 'Filter'}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-black/[0.06] bg-[#FBFBFD] px-5 py-3">
                        {clan.members.length === 0 ? (
                          <p className="text-xs text-[#6E6E73]">
                            No candidates from {clan.clanName} have joined yet ({clan.rosterCount} listed in roster).
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {clan.members.map((m) => (
                              <div
                                key={m.submission.id}
                                className="flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <span className="font-semibold text-[#1D1D1F]">
                                    {m.submission.studentName}
                                  </span>{' '}
                                  <span className="font-mono text-[11px] text-[#6E6E73]">
                                    ({m.submission.registerNumber})
                                  </span>
                                </div>
                                <div className="flex items-center gap-3 shrink-0 tabular-nums">
                                  <span
                                    className={
                                      m.isMalpractice
                                        ? 'text-[#D70015] font-semibold'
                                        : m.isInProgress
                                          ? 'text-[#0071E3] font-semibold'
                                          : 'text-[#1E6F31] font-semibold'
                                    }
                                  >
                                    {m.isMalpractice
                                      ? 'Malpractice'
                                      : m.isInProgress
                                        ? 'Live'
                                        : 'Submitted'}
                                  </span>
                                  <span className="text-[#1E6F31] font-semibold">
                                    {m.correctCount}✓
                                  </span>
                                  <span className="text-[#6E6E73]">
                                    {m.answeredCount}/{m.servedCount}
                                  </span>
                                  <span className="font-bold text-[#1D1D1F]">
                                    {m.effectiveMarks}/{m.effectiveMaxMarks}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Individual Leaderboard */}
        <section className="xl:col-span-7 apple-card-static overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-black/[0.06] px-6 py-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#1D1D1F]">
                Individual Leaderboard ({filteredParticipants.length})
              </h2>
              <p className="text-xs text-[#6E6E73] mt-0.5">
                Live candidate rankings with Google Sheet correct answers, per-question choices, and marks (click any row to inspect answers)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search student or clan..."
                  className="min-h-[36px] rounded-xl border border-black/[0.12] bg-white pl-8 pr-3 py-1.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                />
              </div>

              <select
                value={clanFilter}
                onChange={(e) => setClanFilter(e.target.value)}
                className="min-h-[36px] rounded-xl border border-black/[0.12] bg-white px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
              >
                <option value="all">All Clans ({clanLeaderboard.length})</option>
                {clanLeaderboard.map((c) => (
                  <option key={c.clanKey} value={c.clanKey}>
                    {c.clanName} ({c.activeCount})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredParticipants.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-[#6E6E73]">
              No live or submitted participants match the current filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-black/[0.06] bg-[#F5F5F7]/70 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6E6E73]">
                    <th className="px-4 py-3">Rank</th>
                    <th className="px-4 py-3">Candidate</th>
                    <th className="px-4 py-3">Clan</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Attempted</th>
                    <th className="px-4 py-3 text-right">Correct / Wrong</th>
                    <th className="px-4 py-3 text-right">Time</th>
                    <th className="px-4 py-3 text-right">Marks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06] text-xs">
                  {filteredParticipants.map((item) => {
                    const isRowExpanded = expandedStudentId === item.submission.id;
                    return (
                      <React.Fragment key={item.submission.id}>
                        <tr
                          onClick={() =>
                            setExpandedStudentId(
                              isRowExpanded ? null : item.submission.id
                            )
                          }
                          className="cursor-pointer hover:bg-[#FBFBFD] transition-colors"
                        >
                          <td className="px-4 py-3 tabular-nums font-bold">
                            <div className="flex items-center gap-1.5">
                              {isRowExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5 text-[#6E6E73]" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-[#6E6E73]" />
                              )}
                              <span
                                className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${
                                  item.rank === 1
                                    ? 'bg-[#FEF7E0] text-[#935000]'
                                    : item.rank === 2
                                      ? 'bg-[#E8F0FE] text-[#0071E3]'
                                      : item.rank === 3
                                        ? 'bg-[#EBF9EE] text-[#1E6F31]'
                                        : 'text-[#6E6E73]'
                                }`}
                              >
                                #{item.rank}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#1D1D1F]">
                              {item.submission.studentName}
                            </p>
                            <p className="font-mono text-[11px] text-[#6E6E73]">
                              {item.submission.registerNumber}
                              {item.submission.studentEmail
                                ? ` · ${item.submission.studentEmail}`
                                : ''}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#1D1D1F]">
                            {item.clanName}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {item.isMalpractice ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-[#D70015]">
                                <ShieldAlert className="h-3.5 w-3.5" />
                                Malpractice
                              </span>
                            ) : item.isInProgress ? (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0071E3]">
                                <span className="h-2 w-2 rounded-full bg-[#0071E3] animate-pulse" />
                                Live
                              </span>
                            ) : (
                              <span className="font-semibold text-[#1E6F31]">Submitted</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-[#1D1D1F] font-medium">
                            {item.answeredCount} / {item.servedCount}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 font-semibold text-[#1E6F31]">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {item.correctCount}
                            </span>
                            <span className="mx-1.5 text-[#86868B]">/</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-[#D70015]">
                              <XCircle className="h-3.5 w-3.5" />
                              {item.wrongCount}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-[#6E6E73]">
                            {formatSecondsCompact(item.submission.totalTimeSpentSeconds)}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            <span className="font-bold text-[#1D1D1F]">
                              {item.effectiveMarks} / {item.effectiveMaxMarks}
                            </span>
                            <span className="block text-[11px] text-[#6E6E73]">
                              {item.pct}%
                            </span>
                          </td>
                        </tr>

                        {isRowExpanded && (
                          <tr className="bg-[#FBFBFD]">
                            <td colSpan={8} className="px-5 py-3.5 border-t border-black/[0.04]">
                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#6E6E73]">
                                  <span>
                                    Live Google Sheet Answer Breakdown ({item.correctCount} Correct ·{' '}
                                    {item.wrongCount} Wrong ·{' '}
                                    {Math.max(0, item.servedCount - item.answeredCount)} Unanswered)
                                  </span>
                                  <span className="font-mono text-[#1D1D1F]">
                                    Total Mark: {item.effectiveMarks} / {item.effectiveMaxMarks}
                                  </span>
                                </div>
                                {item.questionBreakdown.length === 0 ? (
                                  <p className="text-xs text-[#6E6E73]">
                                    No question cells recorded in the Google Sheet yet.
                                  </p>
                                ) : (
                                  <div className="flex flex-wrap gap-2">
                                    {item.questionBreakdown.map((qChip) => (
                                      <div
                                        key={qChip.qNumber}
                                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold tabular-nums ${
                                          qChip.status === 'correct'
                                            ? 'border-[#1E6F31]/25 bg-[#EBF9EE] text-[#1E6F31]'
                                            : qChip.status === 'wrong'
                                              ? 'border-[#D70015]/25 bg-[#FFECEE] text-[#D70015]'
                                              : 'border-black/[0.08] bg-white text-[#6E6E73]'
                                        }`}
                                        title={`${qChip.qNumber}: ${qChip.rawText} (${qChip.timeSpentSeconds}s)`}
                                      >
                                        <span className="font-mono font-bold">
                                          {qChip.qNumber}:
                                        </span>
                                        <span>
                                          {qChip.status === 'correct'
                                            ? `Correct (${qChip.choiceLabel})`
                                            : qChip.status === 'wrong'
                                              ? `Wrong (${qChip.choiceLabel})`
                                              : 'Unanswered'}
                                        </span>
                                        {qChip.status === 'correct' && (
                                          <span className="text-[10px] opacity-80">
                                            +{qChip.marksAwarded}
                                          </span>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

