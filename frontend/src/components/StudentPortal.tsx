import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Loader2,
  Maximize2,
  X,
} from 'lucide-react';
import { publicApi } from '../services/api';
import type { PublicExam, PublicQuestion, Submission } from '../types';
import { ConfirmModal } from './ConfirmModal';

interface StudentPortalProps {
  slug: string;
  onBackHome?: () => void;
}

interface LocalAnswerState {
  selectedOptionIds: string[];
  textAnswer: string;
  timeSpentSeconds: number;
  flagged: boolean;
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({ slug, onBackHome }) => {
  const [exam, setExam] = useState<PublicExam | null>(null);
  const [isLoadingExam, setIsLoadingExam] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [studentName, setStudentName] = useState('');
  const [registerNumber, setRegisterNumber] = useState('');
  const [startError, setStartError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);

  const [submission, setSubmission] = useState<Submission | null>(null);
  const [answers, setAnswers] = useState<Record<string, LocalAnswerState>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);

  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);
  const [coverImgFailed, setCoverImgFailed] = useState(false);

  const [submittedReceipt, setSubmittedReceipt] = useState<{
    id: string;
    studentName: string;
    registerNumber: string;
    startedAt: string;
    submittedAt: string;
    totalTimeSpentSeconds: number;
    totalMarksObtained: number | null;
    maxMarks: number;
    percentage: number | null;
    passed: boolean | null;
    answeredCount: number;
    evaluationStatus: string;
    showResultToStudent: boolean;
  } | null>(null);

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const submissionRef = useRef(submission);
  submissionRef.current = submission;
  const currentIdxRef = useRef(currentIdx);
  currentIdxRef.current = currentIdx;
  const hasAutoSubmittedRef = useRef(false);

  const sessionStorageKey = `talent_iq_attempt_${slug}`;

  useEffect(() => {
    let active = true;
    const load = async () => {
      setIsLoadingExam(true);
      setLoadError(null);
      try {
        const { exam: fetched } = await publicApi.getExamBySlug(slug);
        if (!active) return;
        setExam(fetched);

        // Attempt to resume existing session from sessionStorage if present
        const savedSubId = sessionStorage.getItem(sessionStorageKey);
        if (savedSubId && fetched.status === 'open') {
          try {
            const res = await publicApi.getSubmission(savedSubId);
            const sub = res.submission as unknown as Submission & { answeredCount?: number };
            if (sub && sub.status === 'in_progress') {
              const initAns: Record<string, LocalAnswerState> = {};
              for (const q of fetched.questions) {
                const prev = sub.answers?.[q.id];
                initAns[q.id] = {
                  selectedOptionIds: prev?.selectedOptionIds || [],
                  textAnswer: prev?.textAnswer || '',
                  timeSpentSeconds: prev?.timeSpentSeconds || 0,
                  flagged: prev?.flagged || false,
                };
              }
              const elapsed = Math.floor(
                (Date.now() - new Date(sub.startedAt).getTime()) / 1000
              );
              const left = Math.max(0, fetched.durationMinutes * 60 - elapsed);
              setSubmission(sub);
              setAnswers(initAns);
              setRemainingSeconds(left);
            }
          } catch {
            sessionStorage.removeItem(sessionStorageKey);
          }
        }
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load examination.');
      } finally {
        if (active) setIsLoadingExam(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [slug, sessionStorageKey]);

  const flushAutosave = useCallback(async (overrideAnswers?: Record<string, LocalAnswerState>) => {
    const sub = submissionRef.current;
    if (!sub || sub.status === 'submitted') return;
    setSaveState('saving');
    try {
      await publicApi.autosave(sub.id, overrideAnswers || answersRef.current);
      setSaveState('saved');
      setLastSavedTime(new Date().toLocaleTimeString());
    } catch {
      setSaveState('idle');
    }
  }, []);

  const executeFinalSubmit = useCallback(async () => {
    const sub = submissionRef.current;
    if (!sub || isSubmitting) return;
    setIsSubmitting(true);
    setShowSubmitModal(false);
    try {
      const res = await publicApi.submitExam(sub.id, answersRef.current);
      sessionStorage.removeItem(sessionStorageKey);
      setSubmission(null);
      setSubmittedReceipt({
        ...res.submission,
        showResultToStudent: res.showResultToStudent,
      });
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Failed to submit examination.');
    } finally {
      setIsSubmitting(false);
    }
  }, [isSubmitting, sessionStorageKey]);

  // Countdown timer & per-question time tracker (1-second tick)
  useEffect(() => {
    if (!submission || !exam || submittedReceipt) return;

    const interval = window.setInterval(() => {
      const elapsed = Math.floor(
        (Date.now() - new Date(submission.startedAt).getTime()) / 1000
      );
      const left = Math.max(0, exam.durationMinutes * 60 - elapsed);
      setRemainingSeconds(left);

      const activeQ = exam.questions[currentIdxRef.current];
      if (activeQ) {
        setAnswers((prev) => {
          const cur = prev[activeQ.id] || {
            selectedOptionIds: [],
            textAnswer: '',
            timeSpentSeconds: 0,
            flagged: false,
          };
          return {
            ...prev,
            [activeQ.id]: {
              ...cur,
              timeSpentSeconds: cur.timeSpentSeconds + 1,
            },
          };
        });
      }

      if (left <= 0 && !hasAutoSubmittedRef.current) {
        hasAutoSubmittedRef.current = true;
        executeFinalSubmit();
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [submission, exam, submittedReceipt, executeFinalSubmit]);

  // Periodic background auto-save every 10 seconds
  useEffect(() => {
    if (!submission || submittedReceipt) return;
    const autosaveTimer = window.setInterval(() => {
      flushAutosave();
    }, 10000);
    return () => window.clearInterval(autosaveTimer);
  }, [submission, submittedReceipt, flushAutosave]);

  const handleStartExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exam) return;
    if (!studentName.trim() || !registerNumber.trim()) {
      setStartError('Please enter both your Full Name and Register Number.');
      return;
    }

    setIsStarting(true);
    setStartError(null);
    try {
      const { submission: sub } = await publicApi.startExam(
        exam.slug,
        studentName.trim(),
        registerNumber.trim()
      );
      sessionStorage.setItem(sessionStorageKey, sub.id);
      const initAns: Record<string, LocalAnswerState> = {};
      for (const q of exam.questions) {
        const prev = sub.answers?.[q.id];
        initAns[q.id] = {
          selectedOptionIds: prev?.selectedOptionIds || [],
          textAnswer: prev?.textAnswer || '',
          timeSpentSeconds: prev?.timeSpentSeconds || 0,
          flagged: prev?.flagged || false,
        };
      }
      const elapsed = Math.floor((Date.now() - new Date(sub.startedAt).getTime()) / 1000);
      setRemainingSeconds(Math.max(0, exam.durationMinutes * 60 - elapsed));
      setAnswers(initAns);
      setSubmission(sub);
      setCurrentIdx(0);
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Unable to start examination.');
    } finally {
      setIsStarting(false);
    }
  };

  const navigateToQuestion = (nextIdx: number) => {
    if (!exam || nextIdx < 0 || nextIdx >= exam.questions.length) return;
    setCurrentIdx(nextIdx);
    flushAutosave();
  };

  const updateCurrentAnswer = (
    question: PublicQuestion,
    updater: (prev: LocalAnswerState) => LocalAnswerState
  ) => {
    setAnswers((prev) => {
      const cur = prev[question.id] || {
        selectedOptionIds: [],
        textAnswer: '',
        timeSpentSeconds: 0,
        flagged: false,
      };
      const updated = { ...prev, [question.id]: updater(cur) };
      return updated;
    });
  };

  const handleOptionSelect = (question: PublicQuestion, optionId: string) => {
    updateCurrentAnswer(question, (cur) => {
      if (question.type === 'single_choice' || question.type === 'true_false') {
        return { ...cur, selectedOptionIds: [optionId] };
      }
      const exists = cur.selectedOptionIds.includes(optionId);
      const next = exists
        ? cur.selectedOptionIds.filter((id) => id !== optionId)
        : [...cur.selectedOptionIds, optionId];
      return { ...cur, selectedOptionIds: next };
    });
  };

  if (isLoadingExam) {
    return (
      <div className="min-h-screen flex items-center justify-center gap-3 text-sm text-[#6E6E73]">
        <Loader2 className="h-5 w-5 animate-spin text-[#0071E3]" />
        Loading examination...
      </div>
    );
  }

  if (loadError || !exam) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="apple-card-static w-full max-w-md p-8 text-center shadow-[0_8px_30px_rgba(0,0,0,0.05)] space-y-4">
          <AlertCircle className="h-10 w-10 text-[#D70015] mx-auto" />
          <h1 className="font-display text-xl font-bold text-[#1D1D1F]">Examination Unavailable</h1>
          <p className="text-sm text-[#6E6E73]">{loadError || 'This examination link is invalid.'}</p>
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="apple-btn-secondary inline-flex items-center justify-center px-5 py-2 text-xs"
            >
              Return to Home
            </button>
          )}
        </div>
      </div>
    );
  }

  // Closed or Draft State
  if (exam.status !== 'open' && !submission && !submittedReceipt) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="apple-card-static w-full max-w-lg p-8 text-center shadow-[0_8px_30px_rgba(0,0,0,0.05)] space-y-4">
          <p className="text-xs font-semibold text-[#86868B]">Talent-IQ Student Portal</p>
          <h1 className="font-display text-2xl font-bold text-[#1D1D1F]">{exam.title}</h1>
          <p className="text-sm text-[#6E6E73]">
            {exam.status === 'closed'
              ? 'This examination is currently closed and no longer accepting student responses.'
              : 'This examination has not been opened yet. Please check back with your instructor.'}
          </p>
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="apple-btn-secondary inline-flex items-center justify-center px-5 py-2 text-xs"
            >
              Return to Home
            </button>
          )}
        </div>
      </div>
    );
  }

  // Post-Submission Confirmation Receipt
  if (submittedReceipt) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="apple-card-static w-full max-w-xl p-8 shadow-[0_12px_40px_rgba(0,0,0,0.06)] space-y-6">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EBF9EE] text-[#248A3D]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#248A3D]">Submission Recorded</p>
              <h1 className="font-display text-2xl font-bold text-[#1D1D1F] mt-0.5">
                {exam.title}
              </h1>
              <p className="text-sm text-[#6E6E73] mt-1">
                Your answers have been recorded securely. You may now close this window.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 rounded-2xl bg-[#F5F5F7] p-5 text-xs">
            <div>
              <p className="text-[#86868B]">Candidate Name</p>
              <p className="mt-1 font-semibold text-[#1D1D1F]">{submittedReceipt.studentName}</p>
            </div>
            <div>
              <p className="text-[#86868B]">Register Number</p>
              <p className="mt-1 font-mono font-semibold text-[#1D1D1F]">
                {submittedReceipt.registerNumber}
              </p>
            </div>
            <div>
              <p className="text-[#86868B]">Submitted At</p>
              <p className="mt-1 font-mono text-[#1D1D1F] tabular-nums">
                {new Date(submittedReceipt.submittedAt).toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-[#86868B]">Questions Answered</p>
              <p className="mt-1 font-mono font-semibold text-[#1D1D1F] tabular-nums">
                {submittedReceipt.answeredCount} / {exam.questions.length}
              </p>
            </div>
          </div>

          {submittedReceipt.showResultToStudent && submittedReceipt.totalMarksObtained !== null && (
            <div className="rounded-2xl bg-[#F5F5F7] p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-[#86868B]">
                  {submittedReceipt.evaluationStatus === 'pending_manual'
                    ? 'Provisional Objective Score (Descriptive items pending manual review)'
                    : 'Final Score'}
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-[#1D1D1F] tabular-nums">
                  {submittedReceipt.totalMarksObtained} / {submittedReceipt.maxMarks}{' '}
                  <span className="text-base font-medium text-[#6E6E73]">
                    ({submittedReceipt.percentage}%)
                  </span>
                </p>
              </div>
              {submittedReceipt.evaluationStatus !== 'pending_manual' && (
                <span
                  className={`text-sm font-semibold ${
                    submittedReceipt.passed ? 'text-[#248A3D]' : 'text-[#6E6E73]'
                  }`}
                >
                  {submittedReceipt.passed ? 'Passed' : 'Completed'}
                </span>
              )}
            </div>
          )}

          {onBackHome && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onBackHome}
                className="rounded-full border border-black/[0.12] bg-white px-5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
              >
                Return to Home
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Gate 2: Student Registration (No Login Required)
  if (!submission) {
    return (
      <div className="min-h-screen text-[#1D1D1F] flex flex-col">
        <header className="apple-glass sticky top-0 z-30 border-x-0 border-t-0">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
            {onBackHome ? (
              <button
                type="button"
                onClick={onBackHome}
                className="font-display text-lg font-bold text-[#1D1D1F] hover:text-[#0071E3] transition-colors"
              >
                Talent-IQ
              </button>
            ) : (
              <span className="font-display text-lg font-bold text-[#1D1D1F]">Talent-IQ</span>
            )}
            <span className="text-xs font-medium text-[#6E6E73]">
              Candidate Portal · No Sign-In Required
            </span>
          </div>
        </header>

        <main className="flex-1 flex items-center">
          <div className="mx-auto w-full max-w-6xl px-6 py-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="apple-card-static lg:col-span-7 p-8 sm:p-10 shadow-[0_4px_24px_rgba(0,0,0,0.04)] space-y-6">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#0071E3]">{exam.subject}</p>
                  <h1 className="font-display text-3xl font-bold tracking-[-0.025em] text-[#1D1D1F]">
                    {exam.title}
                  </h1>
                  {exam.description && (
                    <p className="text-sm leading-relaxed text-[#6E6E73]">{exam.description}</p>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-4 border-y border-black/[0.08] py-4 text-xs">
                  <div>
                    <p className="text-[#86868B]">Duration</p>
                    <p className="mt-1 font-mono text-base font-semibold text-[#1D1D1F] tabular-nums">
                      {exam.durationMinutes} min
                    </p>
                  </div>
                  <div>
                    <p className="text-[#86868B]">Questions</p>
                    <p className="mt-1 font-mono text-base font-semibold text-[#1D1D1F] tabular-nums">
                      {exam.questions.length}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#86868B]">Maximum Marks</p>
                    <p className="mt-1 font-mono text-base font-semibold text-[#1D1D1F] tabular-nums">
                      {exam.totalMarks}
                    </p>
                  </div>
                </div>

                {exam.instructions && (
                  <div className="space-y-1.5">
                    <h2 className="text-xs font-semibold text-[#1D1D1F]">Instructions</h2>
                    <p className="text-sm leading-relaxed text-[#6E6E73] whitespace-pre-wrap">
                      {exam.instructions}
                    </p>
                  </div>
                )}

                <form onSubmit={handleStartExam} className="space-y-4 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={studentName}
                        onChange={(e) => setStudentName(e.target.value)}
                        placeholder="Enter your full name"
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                        Register Number
                      </label>
                      <input
                        type="text"
                        required
                        value={registerNumber}
                        onChange={(e) => setRegisterNumber(e.target.value)}
                        placeholder="e.g., REG2026-041"
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 font-mono text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                      />
                    </div>
                  </div>

                  {startError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#D70015]/20 bg-[#FFECEE] px-4 py-3 text-sm text-[#D70015]"
                    >
                      {startError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isStarting}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#0071E3] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0077ED] transition-all active:scale-[0.985] disabled:opacity-60"
                  >
                    {isStarting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Start Examination
                  </button>
                </form>
              </div>

              <div className="lg:col-span-5">
                <div className="h-full min-h-[280px] overflow-hidden rounded-3xl border border-black/[0.06] bg-white shadow-[0_8px_30px_rgba(0,0,0,0.05)]">
                  {!coverImgFailed ? (
                    <img
                      src="/src/assets/images/hero_student_portal_1794910116709.jpg"
                      alt="Examination desk and drafting tools"
                      referrerPolicy="no-referrer"
                      onError={() => setCoverImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center p-8 text-center text-sm text-[#86868B]">
                      Talent-IQ Candidate Assessment Workspace
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Gate 3: Active Examination Workspace
  const currentQuestion = exam.questions[currentIdx];
  const currentAnswer = currentQuestion
    ? answers[currentQuestion.id] || {
        selectedOptionIds: [],
        textAnswer: '',
        timeSpentSeconds: 0,
        flagged: false,
      }
    : null;

  const answeredCount = exam.questions.filter((q) => {
    const a = answers[q.id];
    if (!a) return false;
    return a.selectedOptionIds.length > 0 || Boolean(a.textAnswer?.trim());
  }).length;

  const isLowTime = remainingSeconds <= 300;
  const isCriticalTime = remainingSeconds <= 60;

  return (
    <div className="min-h-screen text-[#1D1D1F] flex flex-col">
      {/* Translucent Focused Exam Header */}
      <header className="apple-glass sticky top-0 z-30 border-x-0 border-t-0">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3.5">
          <div className="min-w-0">
            <h1 className="font-display text-base font-bold text-[#1D1D1F] truncate">
              {exam.title}
            </h1>
            <p className="text-xs text-[#6E6E73] truncate">
              {submission.studentName} ·{' '}
              <span className="font-mono">{submission.registerNumber}</span>
            </p>
          </div>

          <div className="flex items-center gap-3.5 shrink-0">
            <span className="hidden sm:inline text-xs text-[#86868B]">
              {saveState === 'saving'
                ? 'Saving...'
                : lastSavedTime
                  ? `Saved ${lastSavedTime}`
                  : 'Auto-save active'}
            </span>

            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-xs font-semibold tabular-nums ${
                isCriticalTime
                  ? 'border-[#D70015]/30 bg-[#FFECEE] text-[#D70015]'
                  : isLowTime
                    ? 'border-[#B25000]/30 bg-[#FFF4E5] text-[#B25000]'
                    : 'border-black/[0.08] bg-[#F5F5F7] text-[#1D1D1F]'
              }`}
              aria-live="polite"
            >
              <Clock className="h-3.5 w-3.5" />
              {formatTimer(remainingSeconds)}
            </div>

            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              disabled={isSubmitting}
              className="apple-btn-primary px-4 py-1.5 text-xs whitespace-nowrap shrink-0"
            >
              Submit Exam
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Split */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">
        {currentQuestion && currentAnswer && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Active Question Card */}
            <div className="apple-card-static lg:col-span-8 p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] pb-4">
                <div className="flex items-center gap-2 text-xs text-[#6E6E73]">
                  <span className="font-mono font-semibold text-[#1D1D1F] tabular-nums">
                    Question {currentIdx + 1} of {exam.questions.length}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{currentQuestion.type.replace('_', ' ')}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">+{currentQuestion.marks} marks</span>
                  {currentQuestion.negativeMarks > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums text-[#D70015]">
                        -{currentQuestion.negativeMarks} negative
                      </span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    updateCurrentAnswer(currentQuestion, (cur) => ({
                      ...cur,
                      flagged: !cur.flagged,
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    currentAnswer.flagged
                      ? 'border-[#B25000]/30 bg-[#FFF4E5] text-[#B25000]'
                      : 'border-black/[0.1] bg-white text-[#6E6E73] hover:bg-[#F5F5F7]'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {currentAnswer.flagged ? 'Flagged' : 'Flag for Review'}
                </button>
              </div>

              <div className="space-y-4">
                <p className="text-base sm:text-lg font-medium leading-relaxed text-[#1D1D1F] whitespace-pre-wrap">
                  {currentQuestion.prompt}
                </p>

                {currentQuestion.imageUrl && (
                  <div className="relative inline-block rounded-2xl bg-[#F5F5F7] p-3">
                    <img
                      src={currentQuestion.imageUrl}
                      alt={currentQuestion.imageName || `Question ${currentIdx + 1} figure`}
                      className="max-h-72 rounded-xl object-contain bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setZoomedImageUrl(currentQuestion.imageUrl!)}
                      className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0071E3] hover:underline"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      Enlarge Image
                    </button>
                  </div>
                )}
              </div>

              {/* Answer Input Area */}
              {currentQuestion.type === 'single_choice' ||
              currentQuestion.type === 'multiple_choice' ||
              currentQuestion.type === 'true_false' ? (
                <div className="space-y-2.5 pt-2">
                  {currentQuestion.type === 'multiple_choice' && (
                    <p className="text-xs text-[#6E6E73]">Select all options that apply.</p>
                  )}
                  {currentQuestion.options.map((opt, oIdx) => {
                    const checked = currentAnswer.selectedOptionIds.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleOptionSelect(currentQuestion, opt.id)}
                        className={`flex w-full items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition-all ${
                          checked
                            ? 'border-[#0071E3] bg-[#0071E3]/[0.05] text-[#1D1D1F]'
                            : 'border-black/[0.08] bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]'
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center border text-xs font-semibold ${
                            currentQuestion.type === 'multiple_choice' ? 'rounded-md' : 'rounded-full'
                          } ${
                            checked
                              ? 'border-[#0071E3] bg-[#0071E3] text-white'
                              : 'border-black/20 bg-white text-[#6E6E73]'
                          }`}
                        >
                          {checked ? '✓' : String.fromCharCode(65 + oIdx)}
                        </span>
                        <span className="text-sm leading-snug">{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
              ) : currentQuestion.type === 'short_answer' ? (
                <div className="pt-2 space-y-2">
                  <label className="block text-xs font-semibold text-[#1D1D1F]">
                    Your Short Answer
                  </label>
                  <input
                    type="text"
                    value={currentAnswer.textAnswer}
                    onChange={(e) =>
                      updateCurrentAnswer(currentQuestion, (cur) => ({
                        ...cur,
                        textAnswer: e.target.value,
                      }))
                    }
                    placeholder="Type your concise answer here..."
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-4 py-3 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                  />
                </div>
              ) : (
                <div className="pt-2 space-y-2">
                  <label className="block text-xs font-semibold text-[#1D1D1F]">
                    Your Descriptive Response
                  </label>
                  <textarea
                    rows={7}
                    value={currentAnswer.textAnswer}
                    onChange={(e) =>
                      updateCurrentAnswer(currentQuestion, (cur) => ({
                        ...cur,
                        textAnswer: e.target.value,
                      }))
                    }
                    placeholder="Write your complete explanation or solution..."
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-4 py-3 text-sm leading-relaxed text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                  />
                  <p className="text-xs text-[#86868B] tabular-nums">
                    {currentAnswer.textAnswer.trim()
                      ? `${currentAnswer.textAnswer.trim().split(/\s+/).length} words`
                      : '0 words'}
                  </p>
                </div>
              )}

              {/* Bottom Navigation Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] pt-5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentIdx === 0}
                    onClick={() => navigateToQuestion(currentIdx - 1)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentAnswer(currentQuestion, (cur) => ({
                        ...cur,
                        selectedOptionIds: [],
                        textAnswer: '',
                      }))
                    }
                    className="rounded-full px-3.5 py-2 text-xs font-medium text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
                  >
                    Clear Response
                  </button>
                </div>

                {currentIdx < exam.questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => navigateToQuestion(currentIdx + 1)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-5 py-2 text-xs font-semibold text-white hover:bg-[#3A3A3C] transition-colors"
                  >
                    Next Question
                    <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowSubmitModal(true)}
                    className="rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-all active:scale-[0.985]"
                  >
                    Review &amp; Submit
                  </button>
                )}
              </div>
            </div>

            {/* Question Palette Navigator */}
            <aside className="apple-card-static lg:col-span-4 p-6 space-y-5">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#1D1D1F]">
                  Question Navigator
                </h2>
                <p className="text-xs text-[#86868B] mt-0.5 tabular-nums">
                  {answeredCount} of {exam.questions.length} answered
                </p>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {exam.questions.map((q, idx) => {
                  const ans = answers[q.id];
                  const isAnswered =
                    ans && (ans.selectedOptionIds.length > 0 || Boolean(ans.textAnswer?.trim()));
                  const isFlagged = Boolean(ans?.flagged);
                  const isCurrent = idx === currentIdx;

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => navigateToQuestion(idx)}
                      className={`relative flex h-10 items-center justify-center rounded-xl border font-mono text-xs font-semibold tabular-nums transition-all ${
                        isCurrent
                          ? 'border-[#0071E3] ring-4 ring-[#0071E3]/15 bg-[#0071E3]/10 text-[#0071E3]'
                          : isAnswered
                            ? 'border-[#248A3D]/30 bg-[#EBF9EE] text-[#248A3D]'
                            : 'border-black/[0.08] bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#EBEBF0]'
                      }`}
                    >
                      {idx + 1}
                      {isFlagged && (
                        <span
                          className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#B25000]"
                          title="Flagged for review"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2 border-t border-black/[0.06] pt-4 text-xs text-[#6E6E73]">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded border border-[#248A3D]/30 bg-[#EBF9EE]" />
                  <span>Answered</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded border border-black/[0.08] bg-[#F5F5F7]" />
                  <span>Not yet answered</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#B25000] ml-0.5 mr-0.5" />
                  <span>Flagged for review</span>
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>

      {/* Image Lightbox */}
      {zoomedImageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-6"
          onClick={() => setZoomedImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setZoomedImageUrl(null)}
            className="absolute right-6 top-6 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25 transition-colors"
            aria-label="Close enlarged image"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={zoomedImageUrl}
            alt="Enlarged question diagram"
            className="max-h-[85vh] max-w-[90vw] rounded-2xl bg-white object-contain p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      <ConfirmModal
        isOpen={showSubmitModal}
        title="Submit Examination?"
        description="Once submitted, you cannot change your answers or re-enter this examination."
        details={[
          `Questions answered: ${answeredCount} of ${exam.questions.length}`,
          `Remaining time: ${formatTimer(remainingSeconds)}`,
        ]}
        confirmLabel="Submit Final Answers"
        isLoading={isSubmitting}
        onConfirm={executeFinalSubmit}
        onCancel={() => setShowSubmitModal(false)}
      />
    </div>
  );
};
