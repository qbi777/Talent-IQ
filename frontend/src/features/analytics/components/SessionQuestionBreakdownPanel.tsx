import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  HelpCircle,
  ListChecks,
  MinusCircle,
  Search,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  QuestionStudentEntry,
  SessionQuestionBreakdownItem,
} from '../engines/studentIntelligenceEngine';

type StudentBucketFilter = 'all' | 'correct' | 'wrong' | 'skipped' | 'pending';
type QuestionSortOrder = 'order' | 'wrong_desc' | 'skipped_desc' | 'time_desc' | 'acc_asc';

interface SessionQuestionBreakdownPanelProps {
  items: SessionQuestionBreakdownItem[];
  evaluatedSubmissionCount: number;
  summaryOnlySubmissionCount?: number;
  title?: string;
  subtitle?: string;
  actionLabel?: string;
  onInspectStudent?: (student: QuestionStudentEntry) => void;
  buildStudentNewTabUrl?: (student: QuestionStudentEntry) => string;
}

function formatTimeCompact(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s <= 0) return '—';
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins === 0) return `${rem}s`;
  return `${mins}m ${String(rem).padStart(2, '0')}s`;
}

export const SessionQuestionBreakdownPanel: React.FC<SessionQuestionBreakdownPanelProps> = ({
  items,
  evaluatedSubmissionCount,
  summaryOnlySubmissionCount = 0,
  title = 'Question-Wise Performance, Timing & Student Responses',
  subtitle,
  actionLabel = 'Inspect',
  onInspectStudent,
  buildStudentNewTabUrl,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<QuestionSortOrder>('order');
  const [expandedQuestionId, setExpandedQuestionId] = useState<string | null>(null);
  const [activeBucketByQuestion, setActiveBucketByQuestion] = useState<
    Record<string, StudentBucketFilter>
  >({});
  const [activeStudentChoiceKey, setActiveStudentChoiceKey] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (!q) return true;
      return (
        `q${item.qNum}`.includes(q) ||
        item.prompt.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.typeLabel.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortOrder === 'wrong_desc') {
        return b.wrongCount - a.wrongCount || a.qNum - b.qNum;
      }
      if (sortOrder === 'skipped_desc') {
        return b.skippedCount - a.skippedCount || a.qNum - b.qNum;
      }
      if (sortOrder === 'time_desc') {
        return b.avgTimeSec - a.avgTimeSec || a.qNum - b.qNum;
      }
      if (sortOrder === 'acc_asc') {
        return a.accuracyPct - b.accuracyPct || a.qNum - b.qNum;
      }
      return a.qNum - b.qNum;
    });
  }, [items, searchQuery, sortOrder]);

  const toggleQuestionDrawer = (questionId: string, preferredBucket?: StudentBucketFilter) => {
    if (expandedQuestionId === questionId) {
      if (preferredBucket && activeBucketByQuestion[questionId] !== preferredBucket) {
        setActiveBucketByQuestion((prev) => ({ ...prev, [questionId]: preferredBucket }));
        return;
      }
      setExpandedQuestionId(null);
      return;
    }
    setExpandedQuestionId(questionId);
    setActiveBucketByQuestion((prev) => ({
      ...prev,
      [questionId]: preferredBucket || prev[questionId] || 'all',
    }));
  };

  const renderStudentRowCard = (
    stu: QuestionStudentEntry,
    tone: 'correct' | 'wrong' | 'skipped' | 'pending'
  ) => {
    const toneRing =
      tone === 'correct'
        ? 'border-[#34A853]/25 bg-[#E6F4EA]/40'
        : tone === 'wrong'
          ? 'border-[#EA4335]/25 bg-[#FCE8E6]/40'
          : tone === 'pending'
            ? 'border-[#FBBC05]/40 bg-[#FEF7E0]/50'
            : 'border-black/[0.08] bg-[#F8FAFC]';

    const marksColor =
      tone === 'correct'
        ? 'text-[#137333]'
        : tone === 'wrong'
          ? stu.status === 'partial'
            ? 'text-[#B06000]'
            : 'text-[#C5221F]'
          : 'text-[#64748B]';

    const rowChoiceId = `${stu.submissionId}-${stu.studentKey}-${tone}`;
    const isChoiceOpen = Boolean(buildStudentNewTabUrl) && activeStudentChoiceKey === rowChoiceId;

    return (
      <div
        key={rowChoiceId}
        className={`flex flex-col gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${toneRing}`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {onInspectStudent ? (
                <button
                  type="button"
                  onClick={() => {
                    if (buildStudentNewTabUrl) {
                      setActiveStudentChoiceKey((prev) =>
                        prev === rowChoiceId ? null : rowChoiceId
                      );
                    } else {
                      onInspectStudent(stu);
                    }
                  }}
                  title={
                    buildStudentNewTabUrl
                      ? `Choose Switch or Open in New Tab for ${stu.name}`
                      : `${actionLabel} ${stu.name}`
                  }
                  className="inline-flex items-center gap-1 font-semibold text-[#1967D2] hover:underline text-left truncate max-w-[190px] cursor-pointer"
                >
                  <span className="truncate">{stu.name}</span>
                  <ArrowUpRight className="h-3 w-3 shrink-0" />
                </button>
              ) : (
                <span className="font-semibold text-[#0F172A] truncate max-w-[190px]">
                  {stu.name}
                </span>
              )}
              {stu.status === 'partial' && (
                <span className="rounded bg-[#FEF7E0] border border-[#FBBC05]/45 px-1.5 py-0.5 text-[9.5px] font-bold text-[#B06000]">
                  Partial
                </span>
              )}
            </div>
            <p className="font-mono text-[10.5px] text-[#64748B] truncate">
              {stu.registerNumber}
            </p>
            {tone !== 'skipped' && stu.answerSummary && (
              <p className="text-[10.5px] text-[#475569] line-clamp-1" title={stu.answerSummary}>
                Ans: {stu.answerSummary}
              </p>
            )}
          </div>

          <div className="text-right shrink-0 space-y-0.5 font-mono">
            <p className={`text-[11px] font-bold tabular-nums ${marksColor}`}>
              {stu.marksAwarded}/{stu.maxMarks}
            </p>
            <p className="text-[10px] text-[#64748B] tabular-nums inline-flex items-center gap-0.5 justify-end">
              <Clock className="h-2.5 w-2.5" />
              {formatTimeCompact(stu.timeSec)}
            </p>
          </div>
        </div>

        {isChoiceOpen && buildStudentNewTabUrl && onInspectStudent && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-black/[0.06] pt-2">
            <button
              type="button"
              onClick={() => {
                setActiveStudentChoiceKey(null);
                onInspectStudent(stu);
              }}
              className="inline-flex items-center gap-1 rounded-full bg-[#1967D2] px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-[#1557B0] transition-colors cursor-pointer"
            >
              <ArrowUpRight className="h-3 w-3 shrink-0" />
              Switch Here
            </button>
            <a
              href={buildStudentNewTabUrl(stu)}
              target="_blank"
              rel="noopener"
              onClick={() => setActiveStudentChoiceKey(null)}
              className="inline-flex items-center gap-1 rounded-full border border-[#34A853]/35 bg-[#E6F4EA] px-2.5 py-1 text-[10.5px] font-semibold text-[#137333] hover:bg-[#CEEAD6] transition-colors"
            >
              <ExternalLink className="h-3 w-3 shrink-0" />
              New Tab
            </a>
            <button
              type="button"
              aria-label="Close student actions"
              onClick={() => setActiveStudentChoiceKey(null)}
              className="ml-auto rounded-full p-1 text-[#64748B] hover:bg-black/[0.06] hover:text-[#0F172A] cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="apple-card-static overflow-hidden">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-black/[0.06] px-5 py-4">
        <div className="flex items-start gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#1967D2] shrink-0 mt-0.5">
            <ListChecks className="h-4 w-4" />
          </div>
          <div>
            <h4 className="font-display text-base font-bold text-[#0F172A]">
              {title} ({filteredItems.length})
            </h4>
            <p className="text-xs text-[#64748B]">
              {subtitle ||
                `Average solve time, skipped vs. wrong vs. correct counts across ${evaluatedSubmissionCount} evaluated submission(s) — click any count pill to view students`}
            </p>
            {summaryOnlySubmissionCount > 0 && (
              <p className="mt-1 text-[11px] text-[#B06000]">
                Note: {summaryOnlySubmissionCount} submission(s) synced with total score only (no
                per-question response columns recorded).
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search className="h-3.5 w-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Q#, topic or prompt…"
              className="w-full rounded-xl border border-black/[0.1] bg-white pl-8 pr-3 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4285F4] focus:outline-none"
            />
          </div>

          <select
            aria-label="Sort questions"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as QuestionSortOrder)}
            className="rounded-xl border border-black/[0.1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#4285F4] focus:outline-none"
          >
            <option value="order">Sort: Paper Order (Q1–Qn)</option>
            <option value="wrong_desc">Sort: Most Wrong Answers</option>
            <option value="skipped_desc">Sort: Most Skipped</option>
            <option value="time_desc">Sort: Highest Avg Time</option>
            <option value="acc_asc">Sort: Lowest Accuracy First</option>
          </select>
        </div>
      </div>

      {/* Body */}
      {filteredItems.length === 0 ? (
        <div className="px-6 py-12 text-center text-xs text-[#64748B] space-y-1.5">
          <HelpCircle className="h-6 w-6 mx-auto text-[#94A3B8]" />
          <p className="font-medium text-[#0F172A]">No question breakdown records available</p>
          <p>
            Per-question timing and student lists appear once the paper questions or response
            columns are recorded in submissions.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-black/[0.08] bg-[#F8FAFC] text-[#64748B] font-semibold">
                <th className="py-3 pl-5 pr-3">Question &amp; Topic</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Avg Time Spent</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Avg Marks</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Accuracy</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Correct</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Wrong</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Skipped</th>
                <th className="py-3 pl-2 pr-5 text-right whitespace-nowrap">Student Lists</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06]">
              {filteredItems.map((item) => {
                const isExpanded = expandedQuestionId === item.questionId;
                const activeBucket: StudentBucketFilter =
                  activeBucketByQuestion[item.questionId] || 'all';
                const accTone =
                  item.accuracyPct >= 75
                    ? 'text-[#137333]'
                    : item.accuracyPct >= 45
                      ? 'text-[#B06000]'
                      : 'text-[#C5221F]';
                const accBarColor =
                  item.accuracyPct >= 75
                    ? 'bg-[#34A853]'
                    : item.accuracyPct >= 45
                      ? 'bg-[#FBBC05]'
                      : 'bg-[#EA4335]';

                return (
                  <React.Fragment key={item.questionId}>
                    <tr
                      className={`transition-colors ${
                        isExpanded ? 'bg-[#E8F0FE]/35' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <td className="py-3.5 pl-5 pr-3 max-w-md">
                        <div className="flex items-start gap-2.5">
                          <span className="inline-flex h-6 min-w-[2.1rem] items-center justify-center rounded-lg bg-[#E8F0FE] px-1.5 font-mono text-[11px] font-bold text-[#1967D2] shrink-0">
                            Q{item.qNum}
                          </span>
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-xs font-medium text-[#0F172A] line-clamp-2">
                              {item.prompt}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-[#64748B]">
                              <span>{item.typeLabel}</span>
                              <span>·</span>
                              <span className="font-mono">{item.maxMarks} max marks</span>
                              {item.pendingCount > 0 && (
                                <>
                                  <span>·</span>
                                  <span className="text-[#B06000] font-semibold">
                                    {item.pendingCount} pending review
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#F1F5F9] px-2 py-1 text-[11px] font-semibold text-[#0F172A]">
                          <Clock className="h-3 w-3 text-[#4285F4]" />
                          {formatTimeCompact(item.avgTimeSec)}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-right font-mono font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                        {item.avgMarks} / {item.maxMarks}
                      </td>

                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end gap-1">
                          <span className={`font-mono font-bold tabular-nums ${accTone}`}>
                            {item.accuracyPct}%
                          </span>
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-black/[0.07]">
                            <div
                              className={`h-full rounded-full ${accBarColor}`}
                              style={{ width: `${Math.min(100, Math.max(0, item.accuracyPct))}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleQuestionDrawer(item.questionId, 'correct')}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums transition-colors ${
                            isExpanded && activeBucket === 'correct'
                              ? 'border-[#34A853] bg-[#34A853] text-white'
                              : 'border-[#34A853]/30 bg-[#E6F4EA] text-[#137333] hover:bg-[#CEEAD6]'
                          }`}
                          title="View students who gave the correct answer"
                        >
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          {item.correctCount}
                        </button>
                      </td>

                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleQuestionDrawer(item.questionId, 'wrong')}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums transition-colors ${
                            isExpanded && activeBucket === 'wrong'
                              ? 'border-[#EA4335] bg-[#EA4335] text-white'
                              : 'border-[#EA4335]/30 bg-[#FCE8E6] text-[#C5221F] hover:bg-[#FAD2CF]'
                          }`}
                          title="View students who gave wrong answers"
                        >
                          <XCircle className="h-3 w-3 shrink-0" />
                          {item.wrongCount}
                        </button>
                      </td>

                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleQuestionDrawer(item.questionId, 'skipped')}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums transition-colors ${
                            isExpanded && activeBucket === 'skipped'
                              ? 'border-[#475569] bg-[#475569] text-white'
                              : 'border-black/[0.12] bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                          }`}
                          title="View students who skipped this question"
                        >
                          <MinusCircle className="h-3 w-3 shrink-0" />
                          {item.skippedCount}
                        </button>
                      </td>

                      <td className="py-3.5 pl-2 pr-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleQuestionDrawer(item.questionId, 'all')}
                          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                            isExpanded
                              ? 'border-[#4285F4] bg-[#4285F4] text-white'
                              : 'border-[#4285F4]/30 bg-[#E8F0FE] text-[#1967D2] hover:bg-[#D2E3FC]'
                          }`}
                        >
                          <Users className="h-3 w-3 shrink-0" />
                          {isExpanded ? 'Hide Lists' : 'View Who'}
                          {isExpanded ? (
                            <ChevronUp className="h-3 w-3 shrink-0" />
                          ) : (
                            <ChevronDown className="h-3 w-3 shrink-0" />
                          )}
                        </button>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-[#F8FAFC]/80">
                        <td colSpan={8} className="px-5 py-4">
                          <div className="rounded-2xl border border-black/[0.08] bg-white p-4 space-y-4 shadow-sm">
                            {/* Drawer Header + Bucket Tabs */}
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-black/[0.06] pb-3">
                              <div className="space-y-0.5 min-w-0">
                                <p className="font-mono text-[11px] font-bold text-[#1967D2]">
                                  Q{item.qNum} Student Response Audit · {item.typeLabel} · Avg Time{' '}
                                  {formatTimeCompact(item.avgTimeSec)}
                                </p>
                                <p className="text-xs font-medium text-[#0F172A]">
                                  {item.prompt}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveBucketByQuestion((prev) => ({
                                      ...prev,
                                      [item.questionId]: 'all',
                                    }))
                                  }
                                  className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                    activeBucket === 'all'
                                      ? 'bg-[#1967D2] text-white'
                                      : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                                  }`}
                                >
                                  All Groups ({item.evaluatedSubmissions})
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveBucketByQuestion((prev) => ({
                                      ...prev,
                                      [item.questionId]: 'correct',
                                    }))
                                  }
                                  className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                    activeBucket === 'correct'
                                      ? 'bg-[#34A853] text-white'
                                      : 'bg-[#E6F4EA] text-[#137333] hover:bg-[#CEEAD6]'
                                  }`}
                                >
                                  Correct ({item.correctCount})
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveBucketByQuestion((prev) => ({
                                      ...prev,
                                      [item.questionId]: 'wrong',
                                    }))
                                  }
                                  className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                    activeBucket === 'wrong'
                                      ? 'bg-[#EA4335] text-white'
                                      : 'bg-[#FCE8E6] text-[#C5221F] hover:bg-[#FAD2CF]'
                                  }`}
                                >
                                  Wrong ({item.wrongCount})
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveBucketByQuestion((prev) => ({
                                      ...prev,
                                      [item.questionId]: 'skipped',
                                    }))
                                  }
                                  className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                    activeBucket === 'skipped'
                                      ? 'bg-[#475569] text-white'
                                      : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                                  }`}
                                >
                                  Skipped ({item.skippedCount})
                                </button>
                                {item.pendingCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActiveBucketByQuestion((prev) => ({
                                        ...prev,
                                        [item.questionId]: 'pending',
                                      }))
                                    }
                                    className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                      activeBucket === 'pending'
                                        ? 'bg-[#F29900] text-white'
                                        : 'bg-[#FEF7E0] text-[#B06000] hover:bg-[#FEEFC3]'
                                    }`}
                                  >
                                    Pending ({item.pendingCount})
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Student Lists Content */}
                            {activeBucket === 'all' ? (
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                {/* Correct Column */}
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between border-b border-[#34A853]/25 pb-1.5">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#137333]">
                                      <CheckCircle2 className="h-3.5 w-3.5 text-[#34A853]" />
                                      Correct Answers ({item.correctCount})
                                    </span>
                                  </div>
                                  {item.correctStudents.length === 0 ? (
                                    <p className="py-4 text-center text-[11px] text-[#64748B]">
                                      No students answered correctly.
                                    </p>
                                  ) : (
                                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                      {item.correctStudents.map((stu) =>
                                        renderStudentRowCard(stu, 'correct')
                                      )}
                                    </div>
                                  )}
                                </div>

                                {/* Wrong Column */}
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between border-b border-[#EA4335]/25 pb-1.5">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C5221F]">
                                      <XCircle className="h-3.5 w-3.5 text-[#EA4335]" />
                                      Wrong Answers ({item.wrongCount})
                                      {item.partialCount > 0 && (
                                        <span className="font-normal text-[10.5px] text-[#B06000]">
                                          ({item.partialCount} partial)
                                        </span>
                                      )}
                                    </span>
                                  </div>
                                  {item.wrongStudents.length === 0 ? (
                                    <p className="py-4 text-center text-[11px] text-[#64748B]">
                                      No wrong answers recorded.
                                    </p>
                                  ) : (
                                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                      {item.wrongStudents.map((stu) =>
                                        renderStudentRowCard(stu, 'wrong')
                                      )}
                                    </div>
                                  )}
                                </div>

                                {/* Skipped Column */}
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between border-b border-black/[0.1] pb-1.5">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#475569]">
                                      <MinusCircle className="h-3.5 w-3.5 text-[#64748B]" />
                                      Skipped ({item.skippedCount})
                                    </span>
                                  </div>
                                  {item.skippedStudents.length === 0 ? (
                                    <p className="py-4 text-center text-[11px] text-[#64748B]">
                                      No students skipped this question.
                                    </p>
                                  ) : (
                                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                      {item.skippedStudents.map((stu) =>
                                        renderStudentRowCard(stu, 'skipped')
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            ) : (
                              (() => {
                                const list =
                                  activeBucket === 'correct'
                                    ? item.correctStudents
                                    : activeBucket === 'wrong'
                                      ? item.wrongStudents
                                      : activeBucket === 'pending'
                                        ? item.pendingStudents
                                        : item.skippedStudents;
                                const bucketTitle =
                                  activeBucket === 'correct'
                                    ? `Students Who Answered Correctly (${list.length})`
                                    : activeBucket === 'wrong'
                                      ? `Students Who Gave Wrong Answers (${list.length})`
                                      : activeBucket === 'pending'
                                        ? `Students Awaiting Manual Review (${list.length})`
                                        : `Students Who Skipped Q${item.qNum} (${list.length})`;

                                return (
                                  <div className="space-y-2.5">
                                    <p className="text-xs font-bold text-[#0F172A]">{bucketTitle}</p>
                                    {list.length === 0 ? (
                                      <p className="py-5 text-center text-xs text-[#64748B]">
                                        No students fall in this response category for Q{item.qNum}.
                                      </p>
                                    ) : (
                                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
                                        {list.map((stu) =>
                                          renderStudentRowCard(stu, activeBucket)
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })()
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
    </div>
  );
};
