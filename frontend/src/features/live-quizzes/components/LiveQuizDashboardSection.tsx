import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Crown,
  Database,
  FileCode2,
  GraduationCap,
  Leaf,
  ListFilter,
  MonitorPlay,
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
  Maximize2,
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
import { hasValidStudentIdentity } from '../../../services/submissionIdentity';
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

function escapeExtendedHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildExtendedLeaderboardHtml(
  view: 'clan' | 'individual',
  quizTitle: string,
  clans: ClanLeaderboardEntry[],
  participants: EnrichedParticipant[]
): string {
  const safeTitle = escapeExtendedHtml(quizTitle || 'Live Quiz');
  const heading = view === 'clan' ? 'Clan Leaderboard' : 'Individual Leaderboard';
  const closeScript = `<script>
    (function () {
      var closeBtn = document.getElementById('lqdExtClose');
      if (closeBtn) {
        closeBtn.addEventListener('click', function () {
          if (window.opener && !window.opener.closed) {
            window.close();
          } else {
            window.location.href = window.location.pathname;
          }
        });
      }
      var search = document.getElementById('lqdExtSearch');
      var filter = document.getElementById('lqdExtFilter');
      var rows = Array.prototype.slice.call(document.querySelectorAll('[data-lqd-row]'));
      function applyFilters() {
        var q = (search && search.value || '').trim().toLowerCase();
        var clan = filter && filter.value !== 'all' ? filter.value.toLowerCase() : '';
        rows.forEach(function (row) {
          var text = (row.getAttribute('data-lqd-search') || '').toLowerCase();
          var rowClan = (row.getAttribute('data-lqd-clan') || '').toLowerCase();
          row.style.display = (!q || text.indexOf(q) !== -1) && (!clan || rowClan === clan) ? '' : 'none';
        });
      }
      if (search) { search.addEventListener('input', applyFilters); }
      if (filter) { filter.addEventListener('change', applyFilters); }
      document.addEventListener('click', function (event) {
        var trigger = event.target.closest('[data-lqd-detail-toggle]');
        if (!trigger) { return; }
        var id = trigger.getAttribute('data-lqd-detail-toggle');
        var detail = document.getElementById('lqdDetail-' + id);
        if (detail) {
          var open = detail.hidden;
          detail.hidden = !open;
          trigger.setAttribute('aria-expanded', String(open));
        }
      });
    })();
  <\/script>`;

  let content = '';
  if (view === 'clan') {
    const maxPoints = clans[0]?.totalMarks || 1;
    content = clans.length === 0
      ? '<div class="lqd-ext-empty">No clan activity yet. Rankings appear here as soon as candidates join the Live Quiz.</div>'
      : `<div class="lqd-ext-clan-grid">${clans.map((clan, idx) => {
          const rank = idx + 1;
          const pct = Math.max(6, Math.round((clan.totalMarks / maxPoints) * 100));
          const members = clan.members.length === 0
            ? '<p class="lqd-ext-muted">No candidates from this clan have joined yet (' + escapeExtendedHtml(clan.rosterCount) + ' in roster).</p>'
            : `<div class="lqd-ext-members">${clan.members.map((m) => `
                <div class="lqd-ext-member-row">
                  <span><strong>${escapeExtendedHtml(m.submission.studentName)}</strong><small>${escapeExtendedHtml(m.submission.registerNumber)}</small></span>
                  <span class="lqd-ext-tag ${m.isMalpractice ? 'is-danger' : m.isInProgress ? 'is-live' : 'is-ok'}">${m.isMalpractice ? 'Malpractice' : m.isInProgress ? 'Live' : 'Submitted'}</span>
                  <span>${escapeExtendedHtml(m.correctCount)} correct</span>
                  <span><strong>${escapeExtendedHtml(m.effectiveMarks)}/${escapeExtendedHtml(m.effectiveMaxMarks)}</strong> marks</span>
                </div>`).join('')}</div>`;
          return `<article class="lqd-ext-clan-card" data-lqd-row data-lqd-search="${escapeExtendedHtml(clan.clanName)}" data-lqd-clan="${escapeExtendedHtml(clan.clanKey)}">
            <div class="lqd-ext-clan-top">
              <span class="lqd-ext-rank lqd-ext-rank--${rank <= 3 ? rank : 'n'}">#${rank}</span>
              <div class="lqd-ext-clan-name">${escapeExtendedHtml(clan.clanName)}${rank === 1 ? ' <span>👑</span>' : ''}</div>
              <div class="lqd-ext-points">${escapeExtendedHtml(clan.totalMarks)}<small>pts</small></div>
            </div>
            <div class="lqd-ext-clan-meta">
              <span><strong>${escapeExtendedHtml(clan.totalCorrectCount)}</strong> correct answers</span>
              <span><strong>${escapeExtendedHtml(clan.activeCount)}/${escapeExtendedHtml(clan.rosterCount)}</strong> participants active</span>
              <span><strong>${escapeExtendedHtml(clan.submittedCount)}</strong> submitted</span>
              <span><strong>${escapeExtendedHtml(clan.avgMarks)}</strong> avg marks</span>
              <span><strong>${escapeExtendedHtml(clan.avgAccuracyPct)}%</strong> avg accuracy</span>
              <span>Top: <strong>${escapeExtendedHtml(clan.topScorerName)}</strong> (${escapeExtendedHtml(clan.topScorerMarks)} marks)</span>
            </div>
            <div class="lqd-ext-bar"><span style="width:${pct}%"></span></div>
            <details class="lqd-ext-details"><summary>View ${escapeExtendedHtml(clan.members.length)} clan members</summary>${members}</details>
          </article>`;
        }).join('')}</div>`;
  } else {
    content = participants.length === 0
      ? '<div class="lqd-ext-empty">No students have joined this Live Quiz yet.</div>'
      : `<div class="lqd-ext-tools">
          <label class="lqd-ext-search"><span>⌕</span><input id="lqdExtSearch" type="search" placeholder="Search student or clan" aria-label="Search students or clans"></label>
          <select id="lqdExtFilter" aria-label="Filter by clan">
            <option value="all">All Clans (${escapeExtendedHtml(participants.length)})</option>
            ${Array.from(new Set(participants.map((p) => p.clanName))).map((clanName) => `<option value="${escapeExtendedHtml(clanName.toLowerCase())}">${escapeExtendedHtml(clanName)}</option>`).join('')}
          </select>
        </div>
        <div class="lqd-ext-table-wrap"><table class="lqd-ext-table">
          <thead><tr><th>Rank</th><th>Candidate</th><th>Clan</th><th>Status</th><th>Attempted</th><th>Correct / Wrong</th><th>Time</th><th>Marks</th></tr></thead>
          <tbody>${participants.map((item, idx) => {
            const id = `lqdExtRow${idx}`;
            const search = [item.submission.studentName, item.submission.registerNumber, item.submission.studentEmail || '', item.clanName].join(' ');
            const status = item.isMalpractice
              ? '<span class="lqd-ext-tag is-danger">Malpractice</span>'
              : item.isInProgress
                ? '<span class="lqd-ext-tag is-live">Live</span>'
                : '<span class="lqd-ext-tag is-ok">Submitted</span>';
            const details = item.questionBreakdown.length === 0
              ? '<div class="lqd-ext-empty">No question cells recorded in the Google Sheet yet.</div>'
              : `<div class="lqd-ext-answers">${item.questionBreakdown.map((q) => `<span class="lqd-ext-answer is-${q.status}"><strong>${escapeExtendedHtml(q.qNumber)}</strong> ${q.status === 'correct' ? 'Correct' : q.status === 'wrong' ? 'Wrong' : 'Unanswered'}${q.status === 'correct' ? ` +${escapeExtendedHtml(q.marksAwarded)}` : ''}</span>`).join('')}</div>`;
            return `<tr data-lqd-row data-lqd-search="${escapeExtendedHtml(search)}" data-lqd-clan="${escapeExtendedHtml(item.clanName.toLowerCase())}" class="lqd-ext-row">
              <td><button type="button" class="lqd-ext-row-toggle" data-lqd-detail-toggle="${id}" aria-expanded="false">▸ #${item.rank}</button></td>
              <td><strong>${escapeExtendedHtml(item.submission.studentName)}</strong><small>${escapeExtendedHtml(item.submission.registerNumber)}${item.submission.studentEmail ? ' • ' + escapeExtendedHtml(item.submission.studentEmail) : ''}</small></td>
              <td><span class="lqd-ext-clan-pill">${escapeExtendedHtml(item.clanName)}</span></td>
              <td>${status}</td>
              <td>${escapeExtendedHtml(item.answeredCount)} / ${escapeExtendedHtml(item.servedCount)}</td>
              <td><span class="lqd-ext-correct">${escapeExtendedHtml(item.correctCount)}</span> / <span class="lqd-ext-wrong">${escapeExtendedHtml(item.wrongCount)}</span></td>
              <td>${escapeExtendedHtml(formatSecondsCompact(item.submission.totalTimeSpentSeconds))}</td>
              <td><strong>${escapeExtendedHtml(item.effectiveMarks)}/${escapeExtendedHtml(item.effectiveMaxMarks)}</strong><small>${escapeExtendedHtml(item.pct)}%</small></td>
            </tr>
            <tr id="lqdDetail-${id}" hidden><td colspan="8"><div class="lqd-ext-detail"><strong>Answer breakdown</strong><span>${escapeExtendedHtml(item.correctCount)} correct • ${escapeExtendedHtml(item.wrongCount)} wrong • ${escapeExtendedHtml(Math.max(0, item.servedCount - item.answeredCount))} unanswered</span>${details}</div></td></tr>`;
          }).join('')}</tbody>
        </table></div>`;
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeExtendedHtml(heading)} — ${safeTitle}</title>
<style>
  :root{--bg:radial-gradient(at 0% 0%,#6366f1 0%,transparent 45%),radial-gradient(at 100% 0%,#c084fc 0%,transparent 45%),radial-gradient(at 100% 100%,#f9a8d4 0%,transparent 50%),radial-gradient(at 0% 100%,#67e8f9 0%,transparent 50%),linear-gradient(135deg,#e0e7ff,#f3e8ff 50%,#fce7f3);--ink:#1e1b4b;--muted:#64748b;--primary:#6d28d9;--primary-2:#7c3aed;--green:#16a34a;--green-2:#22c55e;--danger:#e11d48;--gold:#f59e0b;--glass:rgba(255,255,255,.68);--glass-strong:rgba(255,255,255,.86);--glass-border:rgba(255,255,255,.9);--radius-xl:28px;--radius-lg:20px;--radius-md:14px;--radius-pill:999px;--shadow:0 10px 40px rgba(99,102,241,.18),0 2px 8px rgba(99,102,241,.08);}
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;padding:32px;color:var(--ink);font-family:'Plus Jakarta Sans',Inter,system-ui,-apple-system,'Segoe UI',sans-serif;background:var(--bg);background-attachment:fixed;background-size:cover}
  .lqd-ext-shell{max-width:1440px;margin:0 auto}
  .lqd-ext-head{display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap;margin-bottom:24px;padding:24px;border:1.5px solid var(--glass-border);border-radius:var(--radius-xl);background:var(--glass);backdrop-filter:blur(18px) saturate(160%);box-shadow:var(--shadow)}
  .lqd-ext-eyebrow{margin:0 0 6px;font-size:13px;font-weight:700;color:var(--primary)}
  .lqd-ext-head h1{margin:0;font-size:30px;line-height:1.15;font-weight:800;letter-spacing:-.02em}
  .lqd-ext-head p{margin:8px 0 0;font-size:13px;font-weight:500;color:var(--muted)}
  .lqd-ext-close{display:inline-flex;align-items:center;gap:8px;height:42px;padding:0 18px;border-radius:var(--radius-pill);border:1.5px solid var(--primary);background:var(--glass-strong);color:var(--primary);font:600 13px inherit;cursor:pointer;transition:all .2s ease}
  .lqd-ext-close:hover{transform:translateY(-1px);box-shadow:0 8px 24px rgba(124,58,237,.35)}
  .lqd-ext-card{padding:24px;border:1.5px solid var(--glass-border);border-radius:var(--radius-xl);background:var(--glass);backdrop-filter:blur(18px) saturate(160%);box-shadow:var(--shadow)}
  .lqd-ext-clan-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px}
  .lqd-ext-clan-card{padding:20px;border-radius:var(--radius-lg);border:1px solid rgba(245,158,11,.25);border-left:4px solid var(--gold);background:linear-gradient(135deg,#fff7e0,var(--glass-strong))}
  .lqd-ext-clan-top{display:flex;align-items:center;gap:12px}
  .lqd-ext-rank{min-width:44px;height:32px;padding:0 10px;border-radius:var(--radius-pill);display:inline-flex;align-items:center;justify-content:center;color:#fff;font-size:12px;font-weight:800;background:linear-gradient(135deg,var(--gold),#fbbf24)}
  .lqd-ext-rank--2{background:linear-gradient(135deg,#3b82f6,#2563eb)}.lqd-ext-rank--3{background:linear-gradient(135deg,#fb7185,#e11d48)}.lqd-ext-rank--n{background:var(--glass-strong);color:var(--muted);border:1px solid rgba(99,102,241,.16)}
  .lqd-ext-clan-name{flex:1;font-size:18px;font-weight:800;letter-spacing:-.02em}
  .lqd-ext-points{font-size:24px;font-weight:800;color:var(--primary)}
  .lqd-ext-points small{margin-left:3px;font-size:12px;color:var(--muted)}
  .lqd-ext-clan-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px 16px;margin:14px 0;font-size:12px;color:var(--muted)}
  .lqd-ext-clan-meta strong{color:var(--ink)}
  .lqd-ext-bar{height:7px;border-radius:var(--radius-pill);background:rgba(255,255,255,.8);overflow:hidden}
  .lqd-ext-bar span{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,var(--gold),#fbbf24)}
  .lqd-ext-details{margin-top:12px}
  .lqd-ext-details summary{cursor:pointer;font-size:12px;font-weight:700;color:var(--primary)}
  .lqd-ext-members{display:flex;flex-direction:column;gap:8px;margin-top:10px}
  .lqd-ext-member-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px;border-radius:var(--radius-md);background:var(--glass-strong)}
  .lqd-ext-member-row small{display:block;color:var(--muted)}
  .lqd-ext-tools{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:16px}
  .lqd-ext-search{position:relative;flex:1 1 280px;max-width:420px}
  .lqd-ext-search span{position:absolute;left:14px;top:50%;transform:translateY(-50%);color:var(--primary)}
  .lqd-ext-search input,.lqd-ext-tools select{width:100%;height:44px;padding:0 14px;border:1.5px solid rgba(99,102,241,.25);border-radius:var(--radius-md);background:var(--glass-strong);color:var(--ink);font:600 13px inherit}
  .lqd-ext-search input{padding-left:38px}
  .lqd-ext-tools select{flex:0 1 240px;width:auto}
  .lqd-ext-table-wrap{overflow:auto;border-radius:var(--radius-lg);border:1px solid rgba(99,102,241,.16);background:var(--glass-strong)}
  .lqd-ext-table{width:100%;min-width:900px;border-collapse:separate;border-spacing:0;font-size:13px}
  .lqd-ext-table th{padding:13px 15px;text-align:left;font-size:12.5px;font-weight:700;background:rgba(237,233,254,.6);border-bottom:1px solid rgba(99,102,241,.12);white-space:nowrap}
  .lqd-ext-table td{padding:13px 15px;border-bottom:1px solid rgba(99,102,241,.08);vertical-align:middle}
  .lqd-ext-table td small{display:block;margin-top:3px;color:var(--muted)}
  .lqd-ext-row:hover{background:rgba(237,233,254,.6)}
  .lqd-ext-row-toggle{border:none;background:none;color:var(--primary);font:700 12px inherit;cursor:pointer}
  .lqd-ext-clan-pill{display:inline-block;padding:6px 10px;border-radius:var(--radius-pill);background:rgba(237,233,254,.85);color:var(--primary);font-size:11px;font-weight:700}
  .lqd-ext-tag{display:inline-block;padding:6px 10px;border-radius:var(--radius-pill);font-size:11px;font-weight:700}
  .lqd-ext-tag.is-ok,.lqd-ext-tag.is-live{background:#dcfce7;color:#166534}.lqd-ext-tag.is-danger{background:#ffe4e6;color:var(--danger)}
  .lqd-ext-correct{font-weight:800;color:var(--green)}.lqd-ext-wrong{font-weight:800;color:var(--danger)}
  .lqd-ext-detail{padding:16px;display:flex;flex-direction:column;gap:8px}
  .lqd-ext-detail>span{font-size:12px;color:var(--muted)}
  .lqd-ext-answers{display:flex;flex-wrap:wrap;gap:8px}
  .lqd-ext-answer{padding:7px 10px;border-radius:var(--radius-md);border:1px solid rgba(99,102,241,.16);background:var(--glass-strong);font-size:12px}
  .lqd-ext-answer.is-correct{background:#dcfce7;color:#166534}.lqd-ext-answer.is-wrong{background:#ffe4e6;color:var(--danger)}
  .lqd-ext-empty{padding:28px;text-align:center;border-radius:var(--radius-lg);background:var(--glass-strong);color:var(--muted)}
  .lqd-ext-muted{color:var(--muted);font-size:13px}
  @media(max-width:700px){body{padding:16px}.lqd-ext-head,.lqd-ext-card{padding:18px}.lqd-ext-head h1{font-size:23px}.lqd-ext-tools select{flex:1 1 100%;width:100%}}
  @media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
</style>
</head>
<body>
  <main class="lqd-ext-shell">
    <header class="lqd-ext-head">
      <div><p class="lqd-ext-eyebrow">Talent-IQ Faculty Console • ${safeTitle}</p><h1>${escapeExtendedHtml(heading)}</h1><p>Expanded live view with all currently synced ranking data.</p></div>
      <button id="lqdExtClose" type="button" class="lqd-ext-close">← Back / Close</button>
    </header>
    <section class="lqd-ext-card">${content}</section>
  </main>
  ${closeScript}
</body>
</html>`;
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

        if (pullRemote && navigator.onLine) {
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

    const validParticipants = participants.filter((sub) =>
      hasValidStudentIdentity({
        name: sub.studentName,
        email: sub.studentEmail,
        id: sub.registerNumber,
      })
    );

    const rows = validParticipants.map((sub) => {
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
      <div className="lqd-root live-quiz-dashboard-theme lqd-empty-state">
        <style>{LQD_STYLES}</style>
        <div className="lqd-mesh" aria-hidden="true">
          <span className="lqd-orb lqd-orb--a" />
          <span className="lqd-orb lqd-orb--b" />
          <span className="lqd-orb lqd-orb--c" />
        </div>
        <div className="lqd-glass lqd-empty-card lqd-enter">
          <div className="lqd-empty-icon">
            <Radio size={28} />
          </div>
          <p className="lqd-eyebrow">Live Quiz Workspace</p>
          <h2 className="lqd-empty-title">No Live Quiz Sessions Created Yet</h2>
          <p className="lqd-empty-desc">
            Convert any existing Exam Paper or Session Slot into a Live Quiz session to enable clan rosters,
            per-question Google Sheet sync, and real-time Clan &amp; Individual leaderboards.
          </p>

          {convertibleSources.length > 0 && (
            <div className="lqd-empty-actions">
              <select
                value={quickConvertSourceId}
                onChange={(e) => setQuickConvertSourceId(e.target.value)}
                className="lqd-select lqd-select--full"
                aria-label="Select a paper to convert into a live quiz"
              >
                {convertibleSources.map((src) => (
                  <option key={src.id} value={src.id}>
                    {src.title}
                    {src.slotName ? ` • Slot: ${src.slotName}` : ''} ({src.testCode || src.questions.length + ' Qs'})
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
                className="lqd-btn lqd-btn--primary lqd-btn--lg"
              >
                <Radio size={16} />
                Convert to Live Quiz
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const pollLabel = pollMs > 0 ? `Live Polling (${pollMs / 1000}s)` : 'Polling Paused';
  const isLive = pollMs > 0 && navigator.onLine;

  const openExtendedLeaderboard = (view: 'clan' | 'individual') => {
    const extendedWindow = window.open('', '_blank');
    if (!extendedWindow) return;
    const quizTitle = effectiveExam?.slotName
      ? `${effectiveExam.title} • ${effectiveExam.slotName}`
      : effectiveExam?.title || activeQuiz?.title || 'Live Quiz';
    extendedWindow.document.open();
    extendedWindow.document.write(
      buildExtendedLeaderboardHtml(view, quizTitle, clanLeaderboard, enrichedParticipants)
    );
    extendedWindow.document.close();
  };

  return (
    <div className="lqd-root live-quiz-dashboard-theme">
      <style>{LQD_STYLES}</style>
      <div className="lqd-mesh" aria-hidden="true">
        <span className="lqd-orb lqd-orb--a" />
        <span className="lqd-orb lqd-orb--b" />
        <span className="lqd-orb lqd-orb--c" />
      </div>

      {/* Hero: Active Live Quiz Session */}
      <section className="lqd-glass lqd-hero lqd-enter" aria-label="Active live quiz session">
        <div className="lqd-hero-top">
          <div className="lqd-hero-left">
            <div className="lqd-eyebrow lqd-eyebrow--pill">
              <Radio size={14} />
              Active Live Quiz Session
            </div>

            <div className="lqd-title-row">
              <h2 className="lqd-hero-title">
                {activeQuiz?.slotName
                  ? `${activeQuiz.title} • ${activeQuiz.slotName}`
                  : activeQuiz?.title || 'Live Quiz'}
              </h2>
              <span className={`lqd-status-badge ${isLive ? 'is-live' : 'is-paused'}`}>
                <span className={`lqd-live-dot ${isLive ? 'is-live' : ''}`} aria-hidden="true" />
                {isLive ? 'LIVE' : 'PAUSED'}
              </span>
            </div>

            <div className="lqd-hero-meta">
              <label className="lqd-select-wrap">
                <span className="lqd-select-label">Current quiz</span>
                <select
                  id="live-quiz-select"
                  value={activeQuiz?.id || ''}
                  onChange={(e) => onSelectQuiz(e.target.value)}
                  className="lqd-select"
                >
                  {liveQuizzes.map((qz) => (
                    <option key={qz.id} value={qz.id}>
                      {qz.slotName ? `${qz.title} • ${qz.slotName}` : qz.title} ({qz.testCode || qz.subSheetName || 'Live'})
                    </option>
                  ))}
                </select>
              </label>

              <div className="lqd-meta-pills">
                <span className={`lqd-poll-status ${isLive ? 'is-live' : ''}`}>
                  <span className={`lqd-live-dot ${isLive ? 'is-live' : ''}`} aria-hidden="true" />
                  <strong>{pollLabel}</strong>
                  <span className="lqd-meta-divider" aria-hidden="true" />
                  <RefreshCw size={14} className={isPollingNow ? 'lqd-spin' : ''} />
                  <span className="lqd-updated tabular-nums">
                    {lastSyncedAt ? `Updated ${lastSyncedAt}` : 'Awaiting first sync'}
                  </span>
                </span>
                {effectiveExam?.subSheetName && (
                  <span className="lqd-db-tab" title="Database sheet/tab">
                    <Database size={14} />
                    Data Base Tab: <span className="lqd-db-name">{effectiveExam.subSheetName}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="lqd-hero-art" aria-hidden="true">
            <div className="lqd-art-glow" />
            <span className="lqd-spark lqd-spark--1">✦</span>
            <span className="lqd-spark lqd-spark--2">✧</span>
            <span className="lqd-spark lqd-spark--3">✦</span>
            <div className="lqd-laptop">
              <div className="lqd-laptop-screen">
                <div className="lqd-screen-top">
                  <span className="lqd-screen-live"><span className="lqd-live-dot is-live" />LIVE</span>
                  <span className="lqd-screen-dots"><i /><i /><i /></span>
                </div>
                <div className="lqd-screen-title">Live Quiz</div>
                <div className="lqd-screen-chart">
                  <span style={{height:'38%'}} />
                  <span style={{height:'62%'}} />
                  <span style={{height:'44%'}} />
                  <span style={{height:'82%'}} />
                  <span style={{height:'56%'}} />
                </div>
                <div className="lqd-screen-caption">Answers syncing live</div>
              </div>
              <div className="lqd-laptop-base" />
            </div>
            <div className="lqd-art-badge lqd-art-badge--a"><GraduationCap size={22} /></div>
            <div className="lqd-art-badge lqd-art-badge--b"><BookOpen size={22} /></div>
            <div className="lqd-art-badge lqd-art-badge--c"><Trophy size={22} /></div>
            <div className="lqd-art-books"><span /><span /><span /></div>
            <div className="lqd-art-plant">
              <span className="lqd-pot" />
              <Leaf size={22} />
            </div>
          </div>
        </div>

        <div className="lqd-hero-actions">
          <div className="lqd-poll-group" role="group" aria-label="Polling interval">
            {([1000, 2000, 5000, 0] as PollIntervalMs[]).map((ms) => {
              const active = pollMs === ms;
              return (
                <button
                  key={ms}
                  type="button"
                  onClick={() => setPollMs(ms)}
                  className={`lqd-pill ${active ? (ms === 0 ? 'is-paused' : 'is-active') : ''}`}
                  aria-pressed={active}
                >
                  {ms === 0 ? <Pause size={13} /> : <Play size={13} />}
                  {ms === 0 ? 'Paused' : `${ms / 1000}s`}
                </button>
              );
            })}
          </div>

          <div className="lqd-action-row">
            <button
              type="button"
              onClick={() => {
                if (activeQuiz) {
                  loadLiveQuizSnapshot(activeQuiz, true);
                  onRefreshParent?.();
                }
              }}
              disabled={!activeQuiz || isPollingNow}
              className="lqd-btn lqd-btn--ghost"
            >
              <RefreshCw size={15} className={isPollingNow ? 'lqd-spin' : ''} />
              Refresh
            </button>

            {effectiveExam && (
              <>
                <button type="button" onClick={() => onDownloadHtml(effectiveExam)} className="lqd-btn lqd-btn--html">
                  <MonitorPlay size={15} />
                  Live Quiz HTML
                </button>
                <button type="button" onClick={() => onOpenEditor(effectiveExam.id)} className="lqd-btn lqd-btn--primary">
                  <Settings2 size={15} />
                  Configure
                </button>
                <button type="button" onClick={() => onOpenResults(effectiveExam.id)} className="lqd-btn lqd-btn--primary">
                  <BarChart3 size={15} />
                  Full Results
                </button>
                {activeQuiz && onDeleteQuiz && (
                  <button
                    type="button"
                    onClick={() => onDeleteQuiz(activeQuiz)}
                    className="lqd-btn lqd-btn--danger"
                    title="Delete this Live Quiz session"
                  >
                    <Trash2 size={15} />
                    Delete Quiz
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {syncError && (
        <div role="status" className="lqd-alert lqd-enter">
          <ShieldAlert size={16} />
          <span><strong>Data sync warning:</strong> {syncError}</span>
        </div>
      )}

      {/* Statistics cards */}
      <div className="lqd-stats-grid lqd-enter">
        <article className="lqd-glass lqd-stat lqd-stat--mint" style={{animationDelay: '60ms'}}>
          <div className="lqd-stat-top">
            <div className="lqd-stat-label-wrap">
              <span className="lqd-icon-bubble lqd-icon-bubble--green"><Users size={20} /></span>
              <span className="lqd-stat-label">Participants</span>
            </div>
            <span className="lqd-stat-art lqd-stat-art--people" aria-hidden="true">👥</span>
          </div>
          <div className="lqd-stat-value">
            {enrichedParticipants.length}
            {effectiveExam?.allowedStudents && effectiveExam.allowedStudents.length > 0 && (
              <span className="lqd-stat-value-muted"> / {effectiveExam.allowedStudents.length}</span>
            )}
          </div>
          <p className="lqd-stat-sub">
            <span className="lqd-dot lqd-dot--green" />{inProgressCount} live now
            <span className="lqd-sub-sep">•</span>
            {submittedCount} submitted
          </p>
        </article>

        <article className="lqd-glass lqd-stat lqd-stat--peach" style={{animationDelay: '120ms'}}>
          <div className="lqd-stat-top">
            <div className="lqd-stat-label-wrap">
              <span className="lqd-icon-bubble lqd-icon-bubble--gold"><Trophy size={20} /></span>
              <span className="lqd-stat-label">Leading Clan</span>
            </div>
            <span className="lqd-stat-art lqd-stat-art--trophy" aria-hidden="true">🏆</span>
          </div>
          <div className="lqd-stat-value lqd-stat-value--name" title={topClan ? topClan.clanName : undefined}>
            {topClan ? topClan.clanName : '—'}
          </div>
          <p className="lqd-stat-sub">
            {topClan
              ? <><strong className="lqd-strong">{topClan.totalMarks}</strong> total pts <span className="lqd-sub-sep">•</span> {topClan.totalCorrectCount} correct <span className="lqd-sub-sep">•</span> {topClan.activeCount} active</>
              : 'Waiting for candidates'}
          </p>
        </article>

        <article className="lqd-glass lqd-stat lqd-stat--pink" style={{animationDelay: '180ms'}}>
          <div className="lqd-stat-top">
            <div className="lqd-stat-label-wrap">
              <span className="lqd-icon-bubble lqd-icon-bubble--pink"><Crown size={20} /></span>
              <span className="lqd-stat-label">Top Individual</span>
            </div>
            <span className="lqd-stat-art lqd-stat-art--crown" aria-hidden="true">👑</span>
          </div>
          <div className="lqd-stat-value lqd-stat-value--name" title={topIndividual ? topIndividual.submission.studentName : undefined}>
            {topIndividual ? topIndividual.submission.studentName : '—'}
          </div>
          <p className="lqd-stat-sub">
            {topIndividual
              ? <><strong className="lqd-strong">{topIndividual.effectiveMarks}/{topIndividual.effectiveMaxMarks}</strong> marks <span className="lqd-sub-sep">•</span> {topIndividual.correctCount} correct <span className="lqd-sub-sep">•</span> {topIndividual.clanName}</>
              : 'No scores synced yet'}
          </p>
        </article>

        <article className="lqd-glass lqd-stat lqd-stat--blue" style={{animationDelay: '240ms'}}>
          <div className="lqd-stat-top">
            <div className="lqd-stat-label-wrap">
              <span className="lqd-icon-bubble lqd-icon-bubble--blue"><Clock size={20} /></span>
              <span className="lqd-stat-label">Quiz Format</span>
            </div>
            <span className="lqd-stat-art lqd-stat-art--checklist" aria-hidden="true"><span>📋</span><span>✅</span></span>
          </div>
          <div className="lqd-stat-value">
            {servedQuestionCount}
            {servedQuestionCount < bankQuestionCount && <span className="lqd-stat-value-muted"> / {bankQuestionCount}</span>}
            <span className="lqd-stat-unit"> Qs</span>
          </div>
          <p className="lqd-stat-sub">
            <strong className="lqd-strong">{effectiveMaxMarks}</strong> max marks <span className="lqd-sub-sep">•</span> {effectiveExam?.durationMinutes || 30} min <span className="lqd-sub-sep">•</span> {servedQuestionCount} questions
          </p>
        </article>
      </div>

      {/* Leaderboards */}
      <div className="lqd-boards-grid lqd-enter" style={{animationDelay: '300ms'}}>
        {/* Clan Leaderboard */}
        <section className="lqd-glass lqd-board">
          <div className="lqd-board-head">
            <div className="lqd-board-title-wrap">
              <span className="lqd-icon-bubble lqd-icon-bubble--gold"><Trophy size={18} /></span>
              <div>
                <h3 className="lqd-board-title">Clan Leaderboard <span className="lqd-count">({clanLeaderboard.length})</span></h3>
                <p className="lqd-board-sub">
                  Ranked by total score, correct answers, and top performer
                  {clanFilter !== 'all' && (
                    <>
                      {' '}
                      <button type="button" onClick={() => setClanFilter('all')} className="lqd-link-btn lqd-link-btn--inline">Show all</button>
                    </>
                  )}
                </p>
              </div>
            </div>
            <button type="button" onClick={() => openExtendedLeaderboard('clan')} className="lqd-extend-btn" aria-label="Open Clan Leaderboard in a new tab">
              <Maximize2 size={13} />
              Extend
            </button>
          </div>

          {clanLeaderboard.length === 0 ? (
            <div className="lqd-empty-block">
              <p className="lqd-empty-block-title">No clan activity yet</p>
              <p className="lqd-empty-block-text">Once candidates open the Live Quiz, their clan standings will appear here in real time.</p>
            </div>
          ) : (
            <div className="lqd-clan-list">
              {clanLeaderboard.map((clan, idx) => {
                const rank = idx + 1;
                const isExpanded = expandedClanKey === clan.clanKey;
                const isFiltered = clanFilter === clan.clanKey;
                const maxPoints = topClan?.totalMarks || 1;
                const pct = Math.max(6, Math.round((clan.totalMarks / maxPoints) * 100));
                return (
                  <div key={clan.clanKey} className={`lqd-clan-card ${rank === 1 ? 'is-top' : ''} ${isFiltered ? 'is-filtered' : ''}`}>
                    <div className="lqd-clan-row">
                      <button
                        type="button"
                        onClick={() => setExpandedClanKey(isExpanded ? null : clan.clanKey)}
                        className="lqd-clan-main"
                        aria-expanded={isExpanded}
                        aria-label={`Toggle ${clan.clanName} members`}
                      >
                        <span className={`lqd-rank lqd-rank--${rank <= 3 ? rank : 'n'}`}>#{rank}</span>
                        <span className="lqd-clan-info">
                          <span className="lqd-clan-name">
                            {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                            <span className="lqd-clan-name-text">{clan.clanName}</span>
                            {rank === 1 && <span className="lqd-crown">👑</span>}
                          </span>
                          <span className="lqd-clan-meta">
                            {clan.activeCount}/{clan.rosterCount} active <span className="lqd-meta-dot">•</span> {clan.totalCorrectCount} correct <span className="lqd-meta-dot">•</span> Avg {clan.avgMarks}
                          </span>
                          <span className="lqd-bar-track" aria-hidden="true">
                            <span className={`lqd-bar-fill lqd-bar-fill--${rank <= 3 ? rank : 'n'}`} style={{ width: `${pct}%` }} />
                          </span>
                        </span>
                      </button>

                      <div className="lqd-clan-aside">
                        <div className="lqd-clan-score">
                          <span className="lqd-clan-points">{clan.totalMarks}<small> pts</small></span>
                          <span className="lqd-clan-acc">{clan.avgAccuracyPct}% avg</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setClanFilter(isFiltered ? 'all' : clan.clanKey)}
                          className={`lqd-filter-pill ${isFiltered ? 'is-active' : ''}`}
                          aria-pressed={isFiltered}
                        >
                          <ListFilter size={13} />
                          {isFiltered ? 'Filtered' : 'Filter'}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="lqd-clan-members">
                        {clan.members.length === 0 ? (
                          <p className="lqd-member-empty">No candidates from {clan.clanName} have joined yet ({clan.rosterCount} in roster).</p>
                        ) : (
                          clan.members.map((m) => (
                            <div key={m.submission.id} className="lqd-member-row">
                              <div className="lqd-member-id">
                                <span className="lqd-member-name">{m.submission.studentName}</span>
                                <span className="lqd-member-reg">{m.submission.registerNumber}</span>
                              </div>
                              <div className="lqd-member-stats">
                                <span className={`lqd-tag ${m.isMalpractice ? 'lqd-tag--danger' : m.isInProgress ? 'lqd-tag--live' : 'lqd-tag--ok'}`}>
                                  {m.isMalpractice ? 'Malpractice' : m.isInProgress ? 'Live' : 'Submitted'}
                                </span>
                                <span className="lqd-member-correct">{m.correctCount} correct</span>
                                <span className="lqd-member-marks">{m.effectiveMarks}/{m.effectiveMaxMarks}</span>
                              </div>
                            </div>
                          ))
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
        <section className="lqd-glass lqd-board">
          <div className="lqd-board-head">
            <div className="lqd-board-title-wrap">
              <span className="lqd-icon-bubble lqd-icon-bubble--violet"><Users size={18} /></span>
              <div>
                <h3 className="lqd-board-title">Individual Leaderboard <span className="lqd-count">({filteredParticipants.length})</span></h3>
                <p className="lqd-board-sub">Live ranking with per-question answers, marks, and time ? click a row to inspect</p>
              </div>
            </div>
            <button type="button" onClick={() => openExtendedLeaderboard('individual')} className="lqd-extend-btn" aria-label="Open Individual Leaderboard in a new tab">
              <Maximize2 size={13} />
              Extend
            </button>
          </div>

          <div className="lqd-board-controls">
            <label className="lqd-search">
              <Search size={15} className="lqd-search-icon" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student or clan"
                className="lqd-search-input"
                aria-label="Search students or clans"
              />
            </label>
            <select
              value={clanFilter}
              onChange={(e) => setClanFilter(e.target.value)}
              className="lqd-select lqd-select--filter"
              aria-label="Filter by clan"
            >
              <option value="all">All Clans ({clanLeaderboard.length})</option>
              {clanLeaderboard.map((c) => (
                <option key={c.clanKey} value={c.clanKey}>
                  {c.clanName} ({c.activeCount})
                </option>
              ))}
            </select>
          </div>

          {filteredParticipants.length === 0 ? (
            <div className="lqd-empty-block">
              <p className="lqd-empty-block-title">No matching participants</p>
              <p className="lqd-empty-block-text">No live or submitted participants match the current search or clan filter.</p>
            </div>
          ) : (
            <div className="lqd-table-wrap">
              <table className="lqd-table">
                <thead>
                  <tr>
                    <th className="lqd-th lqd-th--rank">Rank</th>
                    <th className="lqd-th">Candidate</th>
                    <th className="lqd-th">Clan</th>
                    <th className="lqd-th">Status</th>
                    <th className="lqd-th lqd-th--num">Attempted</th>
                    <th className="lqd-th lqd-th--num">Correct / Wrong</th>
                    <th className="lqd-th lqd-th--num">Time</th>
                    <th className="lqd-th lqd-th--num">Marks</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredParticipants.map((item) => {
                    const isRowExpanded = expandedStudentId === item.submission.id;
                    return (
                      <React.Fragment key={item.submission.id}>
                        <tr
                          onClick={() => setExpandedStudentId(isRowExpanded ? null : item.submission.id)}
                          className={`lqd-tr ${isRowExpanded ? 'is-expanded' : ''}`}
                        >
                          <td className="lqd-td">
                            <div className="lqd-rank-cell">
                              <span className="lqd-expand-caret">{isRowExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</span>
                              <span className={`lqd-rank lqd-rank--${item.rank <= 3 ? item.rank : 'n'}`}>#{item.rank}</span>
                            </div>
                          </td>
                          <td className="lqd-td">
                            <div className="lqd-candidate">
                              <span className="lqd-candidate-name">{item.submission.studentName}</span>
                              <span className="lqd-candidate-meta">
                                {item.submission.registerNumber}
                                {item.submission.studentEmail ? ` • ${item.submission.studentEmail}` : ''}
                              </span>
                            </div>
                          </td>
                          <td className="lqd-td"><span className="lqd-clan-pill">{item.clanName}</span></td>
                          <td className="lqd-td">
                            {item.isMalpractice ? (
                              <span className="lqd-tag lqd-tag--danger"><ShieldAlert size={12} /> Malpractice</span>
                            ) : item.isInProgress ? (
                              <span className="lqd-tag lqd-tag--live"><span className="lqd-live-dot is-live" /> Live</span>
                            ) : (
                              <span className="lqd-tag lqd-tag--ok"><CheckCircle2 size={12} /> Submitted</span>
                            )}
                          </td>
                          <td className="lqd-td lqd-td--num">
                            <span className="lqd-num-muted">{item.answeredCount}</span>
                            <span className="lqd-num-dim"> / {item.servedCount}</span>
                          </td>
                          <td className="lqd-td lqd-td--num">
                            <span className="lqd-num-ok"><CheckCircle2 size={13} /> {item.correctCount}</span>
                            <span className="lqd-num-sep">/</span>
                            <span className="lqd-num-bad"><XCircle size={13} /> {item.wrongCount}</span>
                          </td>
                          <td className="lqd-td lqd-td--num tabular-nums">{formatSecondsCompact(item.submission.totalTimeSpentSeconds)}</td>
                          <td className="lqd-td lqd-td--num">
                            <div className="lqd-marks">
                              <span className="lqd-marks-main">{item.effectiveMarks}<span className="lqd-marks-dim"> / {item.effectiveMaxMarks}</span></span>
                              <span className="lqd-marks-pct">{item.pct}%</span>
                            </div>
                          </td>
                        </tr>

                        {isRowExpanded && (
                          <tr className="lqd-detail-row">
                            <td colSpan={8} className="lqd-detail-cell">
                              <div className="lqd-detail">
                                <div className="lqd-detail-head">
                                  <span className="lqd-detail-title">
                                    Answer breakdown
                                    <span className="lqd-detail-meta">
                                      {item.correctCount} correct • {item.wrongCount} wrong • {Math.max(0, item.servedCount - item.answeredCount)} unanswered
                                    </span>
                                  </span>
                                  <span className="lqd-detail-score">Total: <strong>{item.effectiveMarks} / {item.effectiveMaxMarks}</strong></span>
                                </div>
                                {item.questionBreakdown.length === 0 ? (
                                  <div className="lqd-empty-block lqd-empty-block--sm">No question cells recorded in the Google Sheet yet.</div>
                                ) : (
                                  <div className="lqd-answer-grid">
                                    {item.questionBreakdown.map((qChip) => (
                                      <div
                                        key={qChip.qNumber}
                                        className={`lqd-answer-chip lqd-answer-chip--${qChip.status}`}
                                        title={`${qChip.qNumber}: ${qChip.rawText} (${qChip.timeSpentSeconds}s)`}
                                      >
                                        <span className="lqd-answer-q">{qChip.qNumber}</span>
                                        <span className="lqd-answer-v">
                                          {qChip.status === 'correct'
                                            ? `Correct (${qChip.choiceLabel})`
                                            : qChip.status === 'wrong'
                                              ? `Wrong (${qChip.choiceLabel})`
                                              : 'Unanswered'}
                                        </span>
                                        {qChip.status === 'correct' && <span className="lqd-answer-mark">+{qChip.marksAwarded}</span>}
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



const LQD_STYLES = `
/* Tokens are declared only on the Live Quiz Dashboard wrapper. */
.lqd-root.live-quiz-dashboard-theme{
  --bg-gradient:
    radial-gradient(at 0% 0%, #6366f1 0%, transparent 45%),
    radial-gradient(at 100% 0%, #c084fc 0%, transparent 45%),
    radial-gradient(at 100% 100%, #f9a8d4 0%, transparent 50%),
    radial-gradient(at 0% 100%, #67e8f9 0%, transparent 50%),
    linear-gradient(135deg, #e0e7ff, #f3e8ff 50%, #fce7f3);
  --ink:#1e1b4b;
  --muted:#64748b;
  --primary:#6d28d9;
  --primary-2:#7c3aed;
  --blue:#2563eb;
  --blue-2:#3b82f6;
  --green:#16a34a;
  --green-2:#22c55e;
  --danger-bg:#ffe4e6;
  --danger-text:#e11d48;
  --gold:#f59e0b;
  --glass:rgba(255,255,255,0.62);
  --glass-strong:rgba(255,255,255,0.8);
  --glass-border:rgba(255,255,255,0.9);
  --radius-xl:28px;
  --radius-lg:20px;
  --radius-md:14px;
  --radius-pill:999px;
  --shadow-card:0 10px 40px rgba(99,102,241,0.18), 0 2px 8px rgba(99,102,241,0.08);
  --shadow-glow-primary:0 8px 24px rgba(124,58,237,0.45);
  --shadow-glow-blue:0 8px 24px rgba(37,99,235,0.45);
  --focus-ring:#a78bfa;
  --hairline:rgba(99,102,241,0.16);
  --logo-violet:#6d28d9;
  --logo-pink:#c084fc;
  --poll-bg:rgba(255,255,255,0.7);
  --paused-bg:#f5f3ff;
  --paused-text:#64748b;
  --gold-soft:#fff7e0;
  --lavender:#ede9fe;
  --success-soft:#dcfce7;
  --success-border:#bbf7d0;
  --success-ink:#166534;
  --violet-soft:#ede9fe;
  --pink-strong:#db2777;
  --white-plain:#ffffff;
  position:relative;
  isolation:isolate;
  min-height:100vh;
  padding:28px;
  margin:-8px;
  overflow:hidden;
  border-radius:32px;
  color:var(--ink);
  font-family:'Plus Jakarta Sans','Inter',system-ui,-apple-system,'Segoe UI',sans-serif;
  font-size:14px;
  font-weight:500;
  background:var(--bg-gradient);
  background-attachment:fixed;
  background-size:cover;
}
.lqd-root.live-quiz-dashboard-theme *,
.lqd-root.live-quiz-dashboard-theme *::before,
.lqd-root.live-quiz-dashboard-theme *::after{box-sizing:border-box;}
.lqd-root.live-quiz-dashboard-theme ::selection{background:var(--lavender);color:var(--ink);}
.lqd-root.live-quiz-dashboard-theme .lqd-mesh{position:absolute;inset:0;z-index:0;pointer-events:none;overflow:hidden;}
.lqd-root.live-quiz-dashboard-theme .lqd-orb{position:absolute;border-radius:var(--radius-pill);filter:blur(90px);opacity:0.5;pointer-events:none;}
.lqd-root.live-quiz-dashboard-theme .lqd-orb--a{width:340px;height:340px;top:4%;left:-90px;background:#818cf8;}
.lqd-root.live-quiz-dashboard-theme .lqd-orb--b{width:360px;height:360px;top:8%;right:4%;background:#e879f9;}
.lqd-root.live-quiz-dashboard-theme .lqd-orb--c{width:320px;height:320px;bottom:2%;right:18%;background:#67e8f9;}
.lqd-root.live-quiz-dashboard-theme > *:not(.lqd-mesh):not(style){position:relative;z-index:1;}

.lqd-root.live-quiz-dashboard-theme .lqd-glass{
  background:var(--glass);
  backdrop-filter:blur(18px) saturate(160%);
  -webkit-backdrop-filter:blur(18px) saturate(160%);
  border:1.5px solid var(--glass-border);
  border-radius:var(--radius-xl);
  box-shadow:var(--shadow-card),inset 0 1px 0 var(--glass-border);
}

@keyframes lqd-rise{from{opacity:0;transform:translateY(12px);}to{opacity:1;transform:translateY(0);}}
@keyframes lqd-pulse{0%{box-shadow:0 0 0 0 rgba(34,197,94,0.65);}70%{box-shadow:0 0 0 8px rgba(34,197,94,0);}100%{box-shadow:0 0 0 0 rgba(34,197,94,0);}}
@keyframes lqd-spin{to{transform:rotate(360deg);}}
.lqd-root.live-quiz-dashboard-theme .lqd-enter{animation:lqd-rise .4s ease both;}
.lqd-root.live-quiz-dashboard-theme .lqd-spin{animation:lqd-spin .9s linear infinite;}

/* Shared visual elements */
.lqd-root.live-quiz-dashboard-theme .lqd-icon-bubble{
  width:36px;height:36px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;
  flex:0 0 auto;color:var(--white-plain);box-shadow:0 7px 16px rgba(99,102,241,0.20);
}
.lqd-root.live-quiz-dashboard-theme .lqd-icon-bubble svg{width:20px;height:20px;}
.lqd-root.live-quiz-dashboard-theme .lqd-icon-bubble--green{background:linear-gradient(135deg,var(--green-2),var(--green));}
.lqd-root.live-quiz-dashboard-theme .lqd-icon-bubble--gold{background:linear-gradient(135deg,var(--gold),#ea580c);}
.lqd-root.live-quiz-dashboard-theme .lqd-icon-bubble--pink{background:linear-gradient(135deg,var(--pink-strong),#f472b6);}
.lqd-root.live-quiz-dashboard-theme .lqd-icon-bubble--blue{background:linear-gradient(135deg,var(--blue-2),var(--blue));box-shadow:var(--shadow-glow-blue);}
.lqd-root.live-quiz-dashboard-theme .lqd-icon-bubble--violet{background:linear-gradient(135deg,var(--primary-2),var(--primary));box-shadow:var(--shadow-glow-primary);}
.lqd-root.live-quiz-dashboard-theme .lqd-live-dot{width:8px;height:8px;border-radius:var(--radius-pill);background:#94a3b8;flex:0 0 auto;display:inline-block;}
.lqd-root.live-quiz-dashboard-theme .lqd-live-dot.is-live{background:var(--green-2);box-shadow:0 0 0 4px rgba(34,197,94,0.16);animation:lqd-pulse 1.8s infinite;}
.lqd-root.live-quiz-dashboard-theme :is(button,select,input):focus-visible{outline:2px solid var(--focus-ring);outline-offset:3px;box-shadow:0 0 0 4px rgba(167,139,250,0.20);}
.lqd-root.live-quiz-dashboard-theme :is(.lqd-clan-list,.lqd-table-wrap){scrollbar-width:thin;scrollbar-color:var(--focus-ring) transparent;}
.lqd-root.live-quiz-dashboard-theme :is(.lqd-clan-list,.lqd-table-wrap)::-webkit-scrollbar{width:7px;height:7px;}
.lqd-root.live-quiz-dashboard-theme :is(.lqd-clan-list,.lqd-table-wrap)::-webkit-scrollbar-track{background:transparent;}
.lqd-root.live-quiz-dashboard-theme :is(.lqd-clan-list,.lqd-table-wrap)::-webkit-scrollbar-thumb{background:var(--focus-ring);border-radius:var(--radius-pill);}

/* Hero */
.lqd-root.live-quiz-dashboard-theme .lqd-hero{
  position:relative;padding:24px;margin-bottom:20px;border-radius:var(--radius-xl);overflow:hidden;
}
.lqd-root.live-quiz-dashboard-theme .lqd-hero::before{
  content:'';position:absolute;inset:0;padding:1.5px;border-radius:inherit;pointer-events:none;
  background:linear-gradient(120deg,var(--logo-violet),var(--blue-2),var(--logo-pink));
  -webkit-mask:linear-gradient(var(--white-plain) 0 0) content-box,linear-gradient(var(--white-plain) 0 0);
  -webkit-mask-composite:xor;mask-composite:exclude;
}
.lqd-root.live-quiz-dashboard-theme .lqd-hero-top{display:flex;gap:24px;align-items:flex-start;justify-content:space-between;}
.lqd-root.live-quiz-dashboard-theme .lqd-hero-left{flex:1 1 520px;min-width:0;}
.lqd-root.live-quiz-dashboard-theme .lqd-eyebrow{
  display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:700;
  letter-spacing:0.01em;color:var(--white-plain);
}
.lqd-root.live-quiz-dashboard-theme .lqd-eyebrow--pill{
  padding:9px 16px;border-radius:var(--radius-pill);
  background:linear-gradient(135deg,var(--primary),#8b5cf6);
  box-shadow:var(--shadow-glow-primary);margin-bottom:14px;
}
.lqd-root.live-quiz-dashboard-theme .lqd-title-row{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:16px;}
.lqd-root.live-quiz-dashboard-theme .lqd-hero-title{
  margin:0;font-size:30px;line-height:1.15;font-weight:800;letter-spacing:-0.02em;color:var(--ink);
}
.lqd-root.live-quiz-dashboard-theme .lqd-status-badge{
  display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:var(--radius-pill);
  font-size:11px;font-weight:800;letter-spacing:0.08em;border:1px solid transparent;
}
.lqd-root.live-quiz-dashboard-theme .lqd-status-badge.is-live{color:var(--success-ink);background:var(--success-soft);border-color:var(--success-border);}
.lqd-root.live-quiz-dashboard-theme .lqd-status-badge.is-paused{color:#92400e;background:var(--gold-soft);border-color:rgba(245,158,11,0.25);}
.lqd-root.live-quiz-dashboard-theme .lqd-hero-meta{display:flex;flex-wrap:wrap;gap:14px 20px;align-items:flex-end;}
.lqd-root.live-quiz-dashboard-theme .lqd-select-wrap{display:flex;flex-direction:column;gap:6px;min-width:260px;flex:1 1 420px;max-width:420px;}
.lqd-root.live-quiz-dashboard-theme .lqd-select-label{font-size:11px;font-weight:700;color:var(--muted);letter-spacing:0.04em;text-transform:uppercase;}
.lqd-root.live-quiz-dashboard-theme .lqd-select{
  appearance:none;-webkit-appearance:none;width:100%;min-height:46px;padding:10px 42px 10px 16px;
  font:inherit;font-size:14px;font-weight:600;color:var(--ink);
  background-color:var(--glass-strong);
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236d28d9' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E");
  background-repeat:no-repeat;background-position:right 14px center;
  border:1.5px solid rgba(99,102,241,0.25);border-radius:var(--radius-md);
  box-shadow:inset 0 1px 0 var(--glass-border);transition:all .2s ease;cursor:pointer;
}
.lqd-root.live-quiz-dashboard-theme .lqd-select:hover{border-color:var(--focus-ring);}
.lqd-root.live-quiz-dashboard-theme .lqd-select--full{max-width:100%;}
.lqd-root.live-quiz-dashboard-theme .lqd-select--filter{min-width:180px;width:auto;flex:0 0 auto;}
.lqd-root.live-quiz-dashboard-theme .lqd-meta-pills{display:flex;flex-direction:column;gap:6px;min-width:260px;flex:1 1 300px;}
.lqd-root.live-quiz-dashboard-theme .lqd-poll-status{
  display:inline-flex;align-items:center;gap:8px;min-height:34px;padding:0 10px;
  border-radius:var(--radius-pill);background:var(--poll-bg);border:1px solid var(--glass-border);
  font-size:13px;font-weight:600;color:var(--muted);
}
.lqd-root.live-quiz-dashboard-theme .lqd-poll-status strong{color:var(--ink);font-weight:700;}
.lqd-root.live-quiz-dashboard-theme .lqd-poll-status.is-live svg{color:var(--primary);}
.lqd-root.live-quiz-dashboard-theme .lqd-meta-divider{width:1px;height:16px;background:var(--hairline);margin:0 4px;}
.lqd-root.live-quiz-dashboard-theme .lqd-updated{font-weight:500;}
.lqd-root.live-quiz-dashboard-theme .lqd-db-tab{
  display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:500;
  color:var(--muted);padding-left:4px;min-width:0;
}
.lqd-root.live-quiz-dashboard-theme .lqd-db-tab svg{color:var(--primary);flex:0 0 auto;}
.lqd-root.live-quiz-dashboard-theme .lqd-db-name{color:var(--ink);font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}

/* Hero illustration */
.lqd-root.live-quiz-dashboard-theme .lqd-hero-art{
  flex:0 0 260px;width:260px;height:190px;position:relative;display:flex;align-items:flex-end;justify-content:center;
  opacity:0.94;
}
.lqd-root.live-quiz-dashboard-theme .lqd-art-glow{
  position:absolute;width:230px;height:160px;top:6px;left:14px;border-radius:50%;
  background:radial-gradient(ellipse at center,rgba(196,181,253,0.8),rgba(251,207,232,0.4) 45%,transparent 72%);
  filter:blur(10px);
}
.lqd-root.live-quiz-dashboard-theme .lqd-laptop{position:relative;width:220px;z-index:2;filter:drop-shadow(0 14px 16px rgba(30,27,75,0.16));}
.lqd-root.live-quiz-dashboard-theme .lqd-laptop-screen{
  background:linear-gradient(180deg,var(--white-plain),#f5f3ff);border:3px solid #312e81;
  border-radius:var(--radius-md) var(--radius-md) 4px 4px;padding:12px 14px 10px;
  transform:perspective(700px) rotateX(4deg);
}
.lqd-root.live-quiz-dashboard-theme .lqd-laptop-base{
  height:14px;margin:0 -10px;background:linear-gradient(180deg,#94a3b8,#64748b);
  border-radius:2px 2px 10px 10px;
}
.lqd-root.live-quiz-dashboard-theme .lqd-screen-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;}
.lqd-root.live-quiz-dashboard-theme .lqd-screen-live{
  display:inline-flex;align-items:center;gap:5px;font-size:9px;font-weight:800;letter-spacing:0.08em;
  color:var(--white-plain);background:#ef4444;padding:4px 8px;border-radius:var(--radius-pill);
}
.lqd-root.live-quiz-dashboard-theme .lqd-screen-live .lqd-live-dot{width:6px;height:6px;background:var(--white-plain);box-shadow:none;animation:none;}
.lqd-root.live-quiz-dashboard-theme .lqd-screen-dots{display:flex;gap:4px;}
.lqd-root.live-quiz-dashboard-theme .lqd-screen-dots i{width:6px;height:6px;border-radius:50%;background:#ddd6fe;display:block;}
.lqd-root.live-quiz-dashboard-theme .lqd-screen-title{font-size:14px;font-weight:800;letter-spacing:-0.02em;color:var(--ink);margin-bottom:4px;}
.lqd-root.live-quiz-dashboard-theme .lqd-screen-chart{display:flex;align-items:flex-end;gap:8px;height:52px;padding:4px 4px 0;}
.lqd-root.live-quiz-dashboard-theme .lqd-screen-chart span{flex:1;border-radius:6px 6px 2px 2px;background:linear-gradient(180deg,#a78bfa,var(--primary));min-height:8px;}
.lqd-root.live-quiz-dashboard-theme .lqd-screen-chart span:nth-child(2){background:linear-gradient(180deg,#f9a8d4,#ec4899);}
.lqd-root.live-quiz-dashboard-theme .lqd-screen-chart span:nth-child(4){background:linear-gradient(180deg,#86efac,var(--green-2));}
.lqd-root.live-quiz-dashboard-theme .lqd-screen-caption{margin-top:5px;font-size:9px;font-weight:700;color:var(--primary);text-align:center;}
.lqd-root.live-quiz-dashboard-theme .lqd-art-badge{
  position:absolute;width:42px;height:42px;border-radius:var(--radius-md);z-index:3;
  background:var(--white);border:1.5px solid var(--glass-border);
  box-shadow:var(--shadow-card);display:flex;align-items:center;justify-content:center;
  color:var(--primary);
}
.lqd-root.live-quiz-dashboard-theme .lqd-art-badge--a{top:8px;right:4px;transform:rotate(8deg);}
.lqd-root.live-quiz-dashboard-theme .lqd-art-badge--b{bottom:18px;left:0;transform:rotate(-8deg);color:var(--green);}
.lqd-root.live-quiz-dashboard-theme .lqd-art-badge--c{top:2px;left:22px;transform:rotate(-6deg);color:var(--gold);}
.lqd-root.live-quiz-dashboard-theme .lqd-art-books{position:absolute;right:4px;bottom:12px;z-index:3;display:flex;flex-direction:column;gap:3px;transform:rotate(-6deg);}
.lqd-root.live-quiz-dashboard-theme .lqd-art-books span{display:block;width:42px;height:10px;border-radius:4px;box-shadow:0 3px 5px rgba(30,27,75,0.12);}
.lqd-root.live-quiz-dashboard-theme .lqd-art-books span:nth-child(1){background:var(--primary-2);}
.lqd-root.live-quiz-dashboard-theme .lqd-art-books span:nth-child(2){background:var(--blue-2);}
.lqd-root.live-quiz-dashboard-theme .lqd-art-books span:nth-child(3){background:var(--green-2);}
.lqd-root.live-quiz-dashboard-theme .lqd-art-plant{position:absolute;left:8px;bottom:14px;z-index:3;display:flex;flex-direction:column;align-items:center;color:var(--green);}
.lqd-root.live-quiz-dashboard-theme .lqd-pot{order:2;width:26px;height:18px;border-radius:3px 3px 10px 10px;background:linear-gradient(135deg,#fb923c,#ea580c);}
.lqd-root.live-quiz-dashboard-theme .lqd-spark{position:absolute;z-index:3;color:var(--gold);font-size:18px;}
.lqd-root.live-quiz-dashboard-theme .lqd-spark--1{top:0;left:44px;color:var(--logo-pink);font-size:22px;}
.lqd-root.live-quiz-dashboard-theme .lqd-spark--2{top:42px;right:38px;font-size:14px;}
.lqd-root.live-quiz-dashboard-theme .lqd-spark--3{top:74px;left:6px;color:var(--focus-ring);font-size:16px;}

/* Hero controls */
.lqd-root.live-quiz-dashboard-theme .lqd-hero-actions{
  margin-top:20px;padding-top:16px;border-top:1px solid var(--hairline);
  display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;
}
.lqd-root.live-quiz-dashboard-theme .lqd-poll-group{
  display:inline-flex;flex-wrap:wrap;gap:6px;padding:5px;background:var(--poll-bg);
  border:1px solid var(--hairline);border-radius:var(--radius-lg);box-shadow:inset 0 1px 0 var(--glass-border);
}
.lqd-root.live-quiz-dashboard-theme .lqd-pill{
  display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 16px;
  border-radius:12px;border:1px solid var(--hairline);background:var(--glass-strong);
  color:var(--muted);font:inherit;font-size:13.5px;font-weight:600;cursor:pointer;
  transition:all .2s ease;white-space:nowrap;
}
.lqd-root.live-quiz-dashboard-theme .lqd-pill svg{width:18px;height:18px;}
.lqd-root.live-quiz-dashboard-theme .lqd-pill:hover{color:var(--primary);transform:translateY(-1px);box-shadow:var(--shadow-card);}
.lqd-root.live-quiz-dashboard-theme .lqd-pill:active{transform:scale(.98);}
.lqd-root.live-quiz-dashboard-theme .lqd-pill.is-active{
  background:var(--violet-soft);border-color:var(--primary-2);color:var(--primary);
  box-shadow:0 5px 14px rgba(124,58,237,0.18);
}
.lqd-root.live-quiz-dashboard-theme .lqd-pill.is-paused{background:var(--paused-bg);color:var(--paused-text);border-color:var(--hairline);}
.lqd-root.live-quiz-dashboard-theme .lqd-action-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;}
.lqd-root.live-quiz-dashboard-theme .lqd-btn{
  display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 16px;
  border-radius:var(--radius-md);border:1px solid transparent;font:inherit;
  font-size:13.5px;font-weight:600;cursor:pointer;transition:all .2s ease;white-space:nowrap;
}
.lqd-root.live-quiz-dashboard-theme .lqd-btn svg{width:18px;height:18px;}
.lqd-root.live-quiz-dashboard-theme .lqd-btn:hover{transform:translateY(-1px);box-shadow:var(--shadow-card);filter:brightness(1.04);}
.lqd-root.live-quiz-dashboard-theme .lqd-btn:active{transform:scale(.98);}
.lqd-root.live-quiz-dashboard-theme .lqd-btn:disabled{opacity:.6;cursor:not-allowed;transform:none;}
.lqd-root.live-quiz-dashboard-theme .lqd-btn--ghost{
  background:var(--glass-strong);color:var(--ink);border-color:var(--glass-border);
}
.lqd-root.live-quiz-dashboard-theme .lqd-btn--ghost:hover{border-color:var(--focus-ring);color:var(--primary);}
.lqd-root.live-quiz-dashboard-theme .lqd-btn--html{
  background:linear-gradient(135deg,var(--green),var(--green-2));color:var(--white-plain);
  box-shadow:0 8px 22px rgba(34,197,94,0.35);
}
.lqd-root.live-quiz-dashboard-theme .lqd-btn--primary{
  background:linear-gradient(135deg,var(--primary),var(--primary-2));color:var(--white-plain);
  box-shadow:var(--shadow-glow-primary);
}
.lqd-root.live-quiz-dashboard-theme .lqd-btn--danger{
  background:var(--danger-bg);color:var(--danger-text);border-color:rgba(225,29,72,0.2);
}
.lqd-root.live-quiz-dashboard-theme .lqd-btn--danger:hover{box-shadow:0 8px 20px rgba(225,29,72,0.16);}
.lqd-root.live-quiz-dashboard-theme .lqd-btn--lg{height:46px;padding:0 22px;font-size:14px;}

/* Sync warning */
.lqd-root.live-quiz-dashboard-theme .lqd-alert{
  display:flex;align-items:flex-start;gap:12px;margin:0 0 20px;padding:14px 18px;
  border-radius:var(--radius-lg);background:var(--white);border:1px solid rgba(245,158,11,.3);
  color:#92400e;font-size:13px;font-weight:500;line-height:1.5;box-shadow:var(--shadow-card);
}
.lqd-root.live-quiz-dashboard-theme .lqd-alert svg{flex:0 0 auto;margin-top:1px;color:var(--gold);}

/* Statistics */
.lqd-root.live-quiz-dashboard-theme .lqd-stats-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-bottom:20px;}
.lqd-root.live-quiz-dashboard-theme .lqd-stat{
  position:relative;min-width:0;padding:20px;display:flex;flex-direction:column;overflow:hidden;
  border-radius:var(--radius-xl);transition:transform .2s ease,box-shadow .2s ease;animation:lqd-rise .4s ease both;
}
.lqd-root.live-quiz-dashboard-theme .lqd-stat:hover{transform:translateY(-1px);box-shadow:var(--shadow-card),0 14px 30px rgba(99,102,241,0.18);}
.lqd-root.live-quiz-dashboard-theme .lqd-stat--mint{background:linear-gradient(135deg,#d1fae5,#ecfdf5);}
.lqd-root.live-quiz-dashboard-theme .lqd-stat--peach{background:linear-gradient(135deg,#fef3c7,#ffedd5);}
.lqd-root.live-quiz-dashboard-theme .lqd-stat--pink{background:linear-gradient(135deg,#fce7f3,#ffe4e6);}
.lqd-root.live-quiz-dashboard-theme .lqd-stat--blue{background:linear-gradient(135deg,#dbeafe,#e0f2fe);}
.lqd-root.live-quiz-dashboard-theme .lqd-stat-top{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:12px;}
.lqd-root.live-quiz-dashboard-theme .lqd-stat-label-wrap{display:flex;align-items:center;gap:10px;min-width:0;}
.lqd-root.live-quiz-dashboard-theme .lqd-stat-label{font-size:13px;font-weight:700;color:var(--ink);letter-spacing:-0.01em;}
.lqd-root.live-quiz-dashboard-theme .lqd-stat-art{
  position:absolute;right:10px;top:12px;width:90px;height:90px;display:flex;align-items:center;justify-content:center;
  font-size:52px;line-height:1;opacity:.28;pointer-events:none;filter:drop-shadow(0 8px 12px rgba(30,27,75,.12));
}
.lqd-root.live-quiz-dashboard-theme .lqd-stat-art--trophy,.lqd-root.live-quiz-dashboard-theme .lqd-stat-art--crown{font-size:56px;}
.lqd-root.live-quiz-dashboard-theme .lqd-stat-art--checklist{position:absolute;right:12px;top:14px;font-size:40px;}
.lqd-root.live-quiz-dashboard-theme .lqd-stat-art--checklist span:last-child{position:absolute;right:0;bottom:6px;font-size:28px;}
.lqd-root.live-quiz-dashboard-theme .lqd-stat-value{
  font-size:36px;line-height:1.05;font-weight:800;color:var(--ink);letter-spacing:-0.02em;
  margin-bottom:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.lqd-root.live-quiz-dashboard-theme .lqd-stat-value--name{font-size:26px;line-height:1.2;}
.lqd-root.live-quiz-dashboard-theme .lqd-stat-value-muted{font-size:.55em;font-weight:700;color:var(--muted);margin-left:2px;}
.lqd-root.live-quiz-dashboard-theme .lqd-stat-unit{font-size:.45em;font-weight:700;color:var(--muted);margin-left:4px;}
.lqd-root.live-quiz-dashboard-theme .lqd-stat-sub{margin:0;font-size:13px;font-weight:500;line-height:1.55;color:var(--muted);}
.lqd-root.live-quiz-dashboard-theme .lqd-strong{color:var(--ink);font-weight:800;}
.lqd-root.live-quiz-dashboard-theme .lqd-dot{width:8px;height:8px;border-radius:50%;display:inline-block;margin-right:6px;vertical-align:middle;position:relative;top:-1px;}
.lqd-root.live-quiz-dashboard-theme .lqd-dot--green{background:var(--green-2);box-shadow:0 0 0 3px rgba(34,197,94,.15);}
.lqd-root.live-quiz-dashboard-theme .lqd-sub-sep{margin:0 6px;color:rgba(100,116,139,.5);}

/* Leaderboards */
.lqd-root.live-quiz-dashboard-theme .lqd-boards-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;align-items:stretch;}
.lqd-root.live-quiz-dashboard-theme .lqd-board{padding:22px;min-width:0;min-height:520px;display:flex;flex-direction:column;align-self:stretch;height:100%;}
.lqd-root.live-quiz-dashboard-theme .lqd-board-head{
  display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:16px;
  padding-bottom:14px;border-bottom:1px solid var(--hairline);
}
.lqd-root.live-quiz-dashboard-theme .lqd-board-title-wrap{display:flex;align-items:flex-start;gap:12px;min-width:0;flex:1 1 auto;}
.lqd-root.live-quiz-dashboard-theme .lqd-board-title{margin:0;font-size:22px;line-height:1.2;font-weight:800;letter-spacing:-0.02em;color:var(--ink);}
.lqd-root.live-quiz-dashboard-theme .lqd-count{color:var(--primary);font-weight:700;}
.lqd-root.live-quiz-dashboard-theme .lqd-board-sub{margin:6px 0 0;font-size:13px;font-weight:500;line-height:1.5;color:var(--muted);}
.lqd-root.live-quiz-dashboard-theme .lqd-board-head-aside{display:flex;flex-direction:column;align-items:flex-end;gap:6px;}
.lqd-root.live-quiz-dashboard-theme .lqd-podium{position:relative;display:flex;align-items:flex-end;gap:3px;width:66px;height:42px;}
.lqd-root.live-quiz-dashboard-theme .lqd-podium i{display:block;width:18px;border-radius:5px 5px 0 0;box-shadow:inset 0 1px 0 var(--glass-border);}
.lqd-root.live-quiz-dashboard-theme .lqd-podium-1{height:34px;background:linear-gradient(180deg,var(--gold),#fbbf24);}
.lqd-root.live-quiz-dashboard-theme .lqd-podium-2{height:24px;background:linear-gradient(180deg,#a5b4fc,var(--blue-2));}
.lqd-root.live-quiz-dashboard-theme .lqd-podium-3{height:18px;background:linear-gradient(180deg,#fda4af,#fb7185);}
.lqd-root.live-quiz-dashboard-theme .lqd-podium b{position:absolute;top:-8px;left:24px;font-size:18px;}
.lqd-root.live-quiz-dashboard-theme .lqd-podium em{position:absolute;top:-2px;right:-4px;font-style:normal;color:var(--gold);font-size:12px;}
.lqd-root.live-quiz-dashboard-theme .lqd-board-spark{color:var(--gold);font-size:18px;}
.lqd-root.live-quiz-dashboard-theme .lqd-extend-btn{
  display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;
  border-radius:var(--radius-pill);border:1px solid var(--primary);
  background:var(--glass-strong);color:var(--primary);font:inherit;
  font-size:12px;font-weight:700;line-height:1;cursor:pointer;transition:all .2s ease;white-space:nowrap;
  flex:0 0 auto;align-self:flex-start;
}
.lqd-root.live-quiz-dashboard-theme .lqd-extend-btn svg{width:13px;height:13px;flex:0 0 auto;}
.lqd-root.live-quiz-dashboard-theme .lqd-extend-btn:hover{
  transform:translateY(-1px);box-shadow:0 7px 18px rgba(124,58,237,.32);background:var(--violet-soft);
}
.lqd-root.live-quiz-dashboard-theme .lqd-extend-btn:active{transform:scale(.98);}
.lqd-root.live-quiz-dashboard-theme .lqd-link-btn{
  background:none;border:none;padding:6px 0;font:inherit;font-size:13px;font-weight:600;
  color:var(--primary);cursor:pointer;text-decoration:underline;text-underline-offset:3px;
}
.lqd-root.live-quiz-dashboard-theme .lqd-link-btn:hover{color:var(--primary-2);}
.lqd-root.live-quiz-dashboard-theme .lqd-link-btn--inline{padding:0;margin-left:4px;vertical-align:baseline;}
.lqd-root.live-quiz-dashboard-theme .lqd-board-controls{
  display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 14px;
}

/* Clan leaderboard rows */
.lqd-root.live-quiz-dashboard-theme .lqd-clan-list{display:flex;flex-direction:column;gap:10px;overflow:auto;padding-right:2px;}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-card{
  border-radius:var(--radius-lg);background:var(--gold-soft);border:1px solid rgba(245,158,11,.18);
  border-left:4px solid var(--gold);transition:all .2s ease;overflow:hidden;
}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-card:hover{background:var(--white);box-shadow:var(--shadow-card);}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-card.is-filtered{border-color:var(--primary-2);box-shadow:0 0 0 3px rgba(124,58,237,.12);}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-row{display:flex;align-items:stretch;gap:12px;padding:12px 12px 12px 10px;}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-main{display:flex;align-items:flex-start;gap:10px;min-width:0;flex:1 1 auto;background:none;border:none;padding:0;margin:0;text-align:left;font:inherit;color:inherit;cursor:pointer;}
.lqd-root.live-quiz-dashboard-theme .lqd-rank{
  min-width:44px;height:32px;padding:0 10px;border-radius:var(--radius-pill);display:inline-flex;
  align-items:center;justify-content:center;font-size:12px;font-weight:800;letter-spacing:.02em;
  flex:0 0 auto;border:1px solid transparent;
}
.lqd-root.live-quiz-dashboard-theme .lqd-rank--1{background:linear-gradient(135deg,var(--gold),#fbbf24);color:var(--white-plain);}
.lqd-root.live-quiz-dashboard-theme .lqd-rank--2{background:linear-gradient(135deg,var(--blue-2),var(--blue));color:var(--white-plain);}
.lqd-root.live-quiz-dashboard-theme .lqd-rank--3{background:linear-gradient(135deg,#fb7185,var(--danger-text));color:var(--white-plain);}
.lqd-root.live-quiz-dashboard-theme .lqd-rank--n{background:var(--white);color:var(--muted);border-color:var(--hairline);}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-info{min-width:0;flex:1;display:flex;flex-direction:column;gap:5px;padding-top:2px;}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-name{display:flex;align-items:center;gap:8px;font-size:17px;font-weight:700;color:var(--ink);line-height:1.3;}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-name svg{color:var(--primary);flex:0 0 auto;}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-name-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.lqd-root.live-quiz-dashboard-theme .lqd-crown{font-size:17px;line-height:1;flex:0 0 auto;}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-meta{font-size:12px;color:var(--muted);line-height:1.45;font-weight:500;}
.lqd-root.live-quiz-dashboard-theme .lqd-meta-dot{margin:0 5px;color:var(--focus-ring);}
.lqd-root.live-quiz-dashboard-theme .lqd-bar-track{display:block;height:6px;background:var(--white);border-radius:var(--radius-pill);overflow:hidden;margin-top:3px;max-width:100%;}
.lqd-root.live-quiz-dashboard-theme .lqd-bar-fill{display:block;height:100%;border-radius:var(--radius-pill);min-width:6px;transition:width .35s ease;background:linear-gradient(90deg,var(--gold),#fbbf24);}
.lqd-root.live-quiz-dashboard-theme .lqd-bar-fill--2{background:linear-gradient(90deg,var(--blue),var(--blue-2));}
.lqd-root.live-quiz-dashboard-theme .lqd-bar-fill--3{background:linear-gradient(90deg,var(--danger-text),#fb7185);}
.lqd-root.live-quiz-dashboard-theme .lqd-bar-fill--n{background:linear-gradient(90deg,var(--primary),var(--focus-ring));}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-aside{display:flex;flex-direction:column;align-items:flex-end;justify-content:space-between;gap:8px;flex:0 0 auto;padding-left:6px;}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-score{text-align:right;}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-points{display:block;font-size:22px;line-height:1;font-weight:800;letter-spacing:-.02em;color:var(--primary);}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-points small{font-size:12px;font-weight:600;color:var(--muted);margin-left:2px;}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-acc{display:block;margin-top:5px;font-size:11px;font-weight:600;color:var(--muted);}
.lqd-root.live-quiz-dashboard-theme .lqd-filter-pill{
  display:inline-flex;align-items:center;gap:5px;padding:6px 12px;border-radius:var(--radius-pill);
  border:1px solid var(--primary);background:var(--white);color:var(--primary);
  font:inherit;font-size:11px;font-weight:700;cursor:pointer;transition:all .2s ease;white-space:nowrap;
}
.lqd-root.live-quiz-dashboard-theme .lqd-filter-pill:hover{background:var(--violet-soft);transform:translateY(-1px);}
.lqd-root.live-quiz-dashboard-theme .lqd-filter-pill:active{transform:scale(.98);}
.lqd-root.live-quiz-dashboard-theme .lqd-filter-pill.is-active{background:var(--primary-2);color:var(--white-plain);}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-members{padding:0 12px 12px 66px;display:flex;flex-direction:column;gap:8px;}
.lqd-root.live-quiz-dashboard-theme .lqd-member-row{
  display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;
  border-radius:var(--radius-md);background:var(--glass-strong);border:1px solid var(--glass-border);flex-wrap:wrap;
}
.lqd-root.live-quiz-dashboard-theme .lqd-member-id{display:flex;align-items:baseline;gap:8px;min-width:0;flex-wrap:wrap;}
.lqd-root.live-quiz-dashboard-theme .lqd-member-name{font-size:13px;font-weight:700;color:var(--ink);}
.lqd-root.live-quiz-dashboard-theme .lqd-member-reg{font-size:12px;color:var(--muted);}
.lqd-root.live-quiz-dashboard-theme .lqd-member-stats{display:flex;align-items:center;gap:10px 14px;flex-wrap:wrap;font-size:12px;font-weight:600;color:var(--muted);}
.lqd-root.live-quiz-dashboard-theme .lqd-member-correct{color:var(--green);font-weight:700;}
.lqd-root.live-quiz-dashboard-theme .lqd-member-marks{color:var(--ink);font-weight:800;}
.lqd-root.live-quiz-dashboard-theme .lqd-member-empty{margin:0;padding:10px 0 4px;font-size:13px;color:var(--muted);}

/* Status pills */
.lqd-root.live-quiz-dashboard-theme .lqd-tag{
  display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:var(--radius-pill);
  font-size:11px;font-weight:700;letter-spacing:.01em;white-space:nowrap;border:1px solid transparent;
}
.lqd-root.live-quiz-dashboard-theme .lqd-tag--live,.lqd-root.live-quiz-dashboard-theme .lqd-tag--ok{
  color:var(--success-ink);background:var(--success-soft);border-color:var(--success-border);
}
.lqd-root.live-quiz-dashboard-theme .lqd-tag--ok svg,.lqd-root.live-quiz-dashboard-theme .lqd-tag--live svg{color:var(--green);}
.lqd-root.live-quiz-dashboard-theme .lqd-tag--danger{color:var(--danger-text);background:var(--danger-bg);border-color:rgba(225,29,72,.2);}

/* Search and filters */
.lqd-root.live-quiz-dashboard-theme .lqd-search{position:relative;display:flex;align-items:center;min-width:220px;flex:1 1 240px;max-width:340px;}
.lqd-root.live-quiz-dashboard-theme .lqd-search-icon{position:absolute;left:14px;color:var(--primary);pointer-events:none;}
.lqd-root.live-quiz-dashboard-theme .lqd-search-input{
  width:100%;min-height:42px;padding:10px 14px 10px 40px;border-radius:var(--radius-md);
  border:1.5px solid rgba(99,102,241,.25);background:var(--glass-strong);
  font:inherit;font-size:13px;font-weight:500;color:var(--ink);
  box-shadow:inset 0 1px 0 var(--glass-border);transition:all .2s ease;
}
.lqd-root.live-quiz-dashboard-theme .lqd-search-input::placeholder{color:var(--muted);}
.lqd-root.live-quiz-dashboard-theme .lqd-search-input:hover{border-color:var(--focus-ring);}

/* Individual table */
.lqd-root.live-quiz-dashboard-theme .lqd-table-wrap{
  overflow:auto;border-radius:var(--radius-lg);border:1px solid var(--hairline);background:var(--glass-strong);
  max-width:100%;width:100%;
}
.lqd-root.live-quiz-dashboard-theme .lqd-table{width:100%;border-collapse:separate;border-spacing:0;min-width:860px;font-size:13px;}
.lqd-root.live-quiz-dashboard-theme .lqd-th{
  padding:14px 16px;text-align:left;font-size:12.5px;font-weight:600;letter-spacing:0;
  color:var(--ink);background:rgba(237,233,254,.6);border-bottom:1px solid var(--hairline);
  position:sticky;top:0;z-index:1;white-space:nowrap;
}
.lqd-root.live-quiz-dashboard-theme .lqd-th:first-child{border-radius:var(--radius-md) 0 0 0;}
.lqd-root.live-quiz-dashboard-theme .lqd-th:last-child{border-radius:0 var(--radius-md) 0 0;}
.lqd-root.live-quiz-dashboard-theme .lqd-th--rank{width:110px;}
.lqd-root.live-quiz-dashboard-theme .lqd-th--num,.lqd-root.live-quiz-dashboard-theme .lqd-td--num{text-align:right;white-space:nowrap;}
.lqd-root.live-quiz-dashboard-theme .lqd-td{padding:14px 16px;vertical-align:middle;border-bottom:1px solid rgba(99,102,241,.08);color:var(--ink);font-weight:500;}
.lqd-root.live-quiz-dashboard-theme .lqd-tr{cursor:pointer;transition:background-color .2s ease;}
.lqd-root.live-quiz-dashboard-theme .lqd-tr:hover{background:var(--violet-soft);}
.lqd-root.live-quiz-dashboard-theme .lqd-tr.is-expanded{background:rgba(237,233,254,.7);}
.lqd-root.live-quiz-dashboard-theme .lqd-rank-cell{display:flex;align-items:center;gap:8px;}
.lqd-root.live-quiz-dashboard-theme .lqd-expand-caret{width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;color:var(--primary);flex:0 0 auto;}
.lqd-root.live-quiz-dashboard-theme .lqd-candidate{display:flex;flex-direction:column;gap:3px;min-width:0;}
.lqd-root.live-quiz-dashboard-theme .lqd-candidate-name{font-size:14px;font-weight:700;color:var(--ink);line-height:1.3;}
.lqd-root.live-quiz-dashboard-theme .lqd-candidate-meta{font-size:12px;color:var(--muted);line-height:1.4;word-break:break-word;}
.lqd-root.live-quiz-dashboard-theme .lqd-clan-pill{
  display:inline-flex;align-items:center;padding:6px 10px;border-radius:var(--radius-pill);
  background:var(--violet-soft);color:var(--primary);font-size:11px;font-weight:700;
  border:1px solid var(--hairline);white-space:nowrap;max-width:180px;overflow:hidden;text-overflow:ellipsis;
}
.lqd-root.live-quiz-dashboard-theme .lqd-num-muted{font-weight:700;color:var(--ink);}
.lqd-root.live-quiz-dashboard-theme .lqd-num-dim{color:var(--muted);font-weight:600;}
.lqd-root.live-quiz-dashboard-theme .lqd-num-ok{display:inline-flex;align-items:center;gap:5px;color:var(--green);font-weight:700;}
.lqd-root.live-quiz-dashboard-theme .lqd-num-bad{display:inline-flex;align-items:center;gap:5px;color:var(--danger-text);font-weight:700;}
.lqd-root.live-quiz-dashboard-theme .lqd-num-sep{margin:0 8px;color:var(--muted);}
.lqd-root.live-quiz-dashboard-theme .lqd-marks{display:flex;flex-direction:column;align-items:flex-end;gap:2px;}
.lqd-root.live-quiz-dashboard-theme .lqd-marks-main{font-size:14px;font-weight:800;color:var(--ink);}
.lqd-root.live-quiz-dashboard-theme .lqd-marks-dim{font-weight:600;color:var(--muted);font-size:12px;}
.lqd-root.live-quiz-dashboard-theme .lqd-marks-pct{font-size:11px;font-weight:700;color:var(--primary);}

/* Answer inspection */
.lqd-root.live-quiz-dashboard-theme .lqd-detail-row{background:var(--violet-soft);}
.lqd-root.live-quiz-dashboard-theme .lqd-detail-cell{padding:0 !important;border-bottom:1px solid var(--hairline);}
.lqd-root.live-quiz-dashboard-theme .lqd-detail{padding:18px 20px 20px 52px;}
.lqd-root.live-quiz-dashboard-theme .lqd-detail-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:14px;}
.lqd-root.live-quiz-dashboard-theme .lqd-detail-title{font-size:13px;font-weight:800;color:var(--ink);display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.lqd-root.live-quiz-dashboard-theme .lqd-detail-meta{font-size:12px;font-weight:500;color:var(--muted);}
.lqd-root.live-quiz-dashboard-theme .lqd-detail-score{font-size:13px;color:var(--muted);font-weight:600;}
.lqd-root.live-quiz-dashboard-theme .lqd-detail-score strong{color:var(--primary);font-weight:800;}
.lqd-root.live-quiz-dashboard-theme .lqd-answer-grid{display:flex;flex-wrap:wrap;gap:8px;}
.lqd-root.live-quiz-dashboard-theme .lqd-answer-chip{
  display:inline-flex;align-items:center;gap:8px;padding:8px 12px;border-radius:12px;
  font-size:12px;font-weight:600;border:1px solid var(--hairline);background:var(--white);color:var(--muted);
}
.lqd-root.live-quiz-dashboard-theme .lqd-answer-q{font-weight:800;color:var(--ink);}
.lqd-root.live-quiz-dashboard-theme .lqd-answer-chip--correct{background:var(--success-soft);border-color:var(--success-border);color:var(--success-ink);}
.lqd-root.live-quiz-dashboard-theme .lqd-answer-chip--wrong{background:var(--danger-bg);border-color:rgba(225,29,72,.2);color:var(--danger-text);}
.lqd-root.live-quiz-dashboard-theme .lqd-answer-chip--pending{background:var(--gold-soft);border-color:rgba(245,158,11,.3);color:#92400e;}
.lqd-root.live-quiz-dashboard-theme .lqd-answer-mark{margin-left:2px;padding:2px 7px;border-radius:var(--radius-pill);background:var(--success-soft);color:var(--green);font-size:10px;font-weight:800;}

/* Empty states */
.lqd-root.live-quiz-dashboard-theme .lqd-empty-state{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:40px 24px;}
.lqd-root.live-quiz-dashboard-theme .lqd-empty-card{max-width:720px;width:100%;margin:0 auto;padding:40px 32px;border-radius:var(--radius-xl);text-align:center;}
.lqd-root.live-quiz-dashboard-theme .lqd-empty-icon{
  width:72px;height:72px;margin:0 auto 18px;border-radius:22px;display:flex;align-items:center;justify-content:center;
  background:linear-gradient(135deg,var(--primary),var(--primary-2));color:var(--white-plain);box-shadow:var(--shadow-glow-primary);
}
.lqd-root.live-quiz-dashboard-theme .lqd-empty-title{margin:8px 0 12px;font-size:30px;line-height:1.2;font-weight:800;letter-spacing:-.02em;color:var(--ink);}
.lqd-root.live-quiz-dashboard-theme .lqd-empty-desc{margin:0 auto;max-width:560px;font-size:13px;font-weight:500;line-height:1.7;color:var(--muted);}
.lqd-root.live-quiz-dashboard-theme .lqd-empty-actions{margin:26px auto 0;display:flex;flex-direction:column;gap:14px;max-width:520px;text-align:left;}
.lqd-root.live-quiz-dashboard-theme .lqd-empty-block{padding:28px 20px;border-radius:var(--radius-lg);background:var(--glass-strong);border:1.5px dashed var(--glass-border);text-align:center;}
.lqd-root.live-quiz-dashboard-theme .lqd-empty-block--sm{padding:18px;text-align:left;}
.lqd-root.live-quiz-dashboard-theme .lqd-empty-block-title{margin:0;font-size:16px;font-weight:800;color:var(--ink);}
.lqd-root.live-quiz-dashboard-theme .lqd-empty-block-text{margin:8px 0 0;font-size:13px;font-weight:500;line-height:1.6;color:var(--muted);}

/* Responsive */
@media (max-width:1100px){
  .lqd-root.live-quiz-dashboard-theme .lqd-stats-grid{grid-template-columns:repeat(2,minmax(0,1fr));}
  .lqd-root.live-quiz-dashboard-theme .lqd-boards-grid{grid-template-columns:1fr;}
  .lqd-root.live-quiz-dashboard-theme .lqd-hero-top{gap:16px;}
  .lqd-root.live-quiz-dashboard-theme .lqd-hero-art{flex-basis:230px;width:230px;}
}
@media (max-width:900px){
  .lqd-root.live-quiz-dashboard-theme .lqd-hero-top{flex-direction:column;}
  .lqd-root.live-quiz-dashboard-theme .lqd-hero-art{width:100%;flex:0 0 auto;height:180px;justify-content:flex-start;}
  .lqd-root.live-quiz-dashboard-theme .lqd-laptop{margin-left:20px;}
  .lqd-root.live-quiz-dashboard-theme .lqd-hero-title{font-size:27px;}
}
@media (max-width:700px){
  .lqd-root.live-quiz-dashboard-theme{padding:18px;margin:-4px;border-radius:24px;}
  .lqd-root.live-quiz-dashboard-theme .lqd-hero{padding:20px;border-radius:24px;}
  .lqd-root.live-quiz-dashboard-theme .lqd-hero-art{display:none;}
  .lqd-root.live-quiz-dashboard-theme .lqd-select-wrap,.lqd-root.live-quiz-dashboard-theme .lqd-meta-pills{min-width:0;width:100%;flex:1 1 100%;max-width:none;}
  .lqd-root.live-quiz-dashboard-theme .lqd-stats-grid{grid-template-columns:1fr;gap:14px;}
  .lqd-root.live-quiz-dashboard-theme .lqd-board{padding:18px;border-radius:24px;min-height:0;}
  .lqd-root.live-quiz-dashboard-theme .lqd-board-head{align-items:flex-start;}
  .lqd-root.live-quiz-dashboard-theme .lqd-board-controls{width:100%;}
  .lqd-root.live-quiz-dashboard-theme .lqd-search{max-width:none;width:100%;flex:1 1 100%;}
  .lqd-root.live-quiz-dashboard-theme .lqd-select--filter{width:100%;}
  .lqd-root.live-quiz-dashboard-theme .lqd-hero-actions{flex-direction:column;align-items:stretch;}
  .lqd-root.live-quiz-dashboard-theme .lqd-action-row{width:100%;}
  .lqd-root.live-quiz-dashboard-theme .lqd-poll-group{width:100%;justify-content:space-between;}
  .lqd-root.live-quiz-dashboard-theme .lqd-pill{flex:1 1 auto;justify-content:center;}
  .lqd-root.live-quiz-dashboard-theme .lqd-clan-row{flex-direction:column;align-items:stretch;}
  .lqd-root.live-quiz-dashboard-theme .lqd-clan-aside{flex-direction:row;align-items:center;justify-content:space-between;padding-left:54px;}
  .lqd-root.live-quiz-dashboard-theme .lqd-clan-members{padding-left:12px;}
  .lqd-root.live-quiz-dashboard-theme .lqd-table-wrap{overflow-x:auto;}
  .lqd-root.live-quiz-dashboard-theme .lqd-detail{padding:16px;}
  .lqd-root.live-quiz-dashboard-theme .lqd-empty-title{font-size:24px;}
  .lqd-root.live-quiz-dashboard-theme .lqd-stat-art{opacity:.22;}
}
@media (max-width:420px){
  .lqd-root.live-quiz-dashboard-theme .lqd-action-row .lqd-btn{flex:1 1 100%;justify-content:center;}
  .lqd-root.live-quiz-dashboard-theme .lqd-clan-aside{padding-left:0;}
  .lqd-root.live-quiz-dashboard-theme .lqd-poll-status{width:100%;flex-wrap:wrap;}
}
@media (prefers-reduced-motion:reduce){
  .lqd-root.live-quiz-dashboard-theme *,
  .lqd-root.live-quiz-dashboard-theme *::before,
  .lqd-root.live-quiz-dashboard-theme *::after{
    animation-duration:.01ms !important;animation-iteration-count:1 !important;
    transition-duration:.01ms !important;scroll-behavior:auto !important;
  }
}
`;
