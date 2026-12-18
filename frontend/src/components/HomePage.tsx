import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Database,
  FileCode2,
  FileDown,
  FileSpreadsheet,
  GitBranch,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Redo2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  Users,
} from 'lucide-react';
import { publicApi, type PublicOverview } from '../services/api';
import { HeaderSettingsControl } from '../shared/components/layout/HeaderSettingsControl';
import { LensShowcaseSection } from './LensShowcaseSection';
import {
  commitPdfHistory,
  createPdfHistoryState,
  redoPdfHistory,
  undoPdfHistory,
  type PdfHistoryState,
} from '../features/analytics/exporters/pdfSectionCatalog';

interface HomePageProps {
  isAdminSignedIn: boolean;
  adminEmail?: string | null;
  onOpenAdmin: () => void;
  onOpenExamSlug: (slug: string, hash?: string) => void;
}

type FormatKey =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'short_answer'
  | 'descriptive'
  | 'image_based';

interface FormatExample {
  key: FormatKey;
  label: string;
  evaluation: string;
  marksRule: string;
  prompt: string;
  details: string[];
  keySummary: string;
}

const QUESTION_FORMATS: FormatExample[] = [
  {
    key: 'single_choice',
    label: 'Single Choice',
    evaluation: 'Auto-Evaluated',
    marksRule: '+2 marks · -0.5 negative',
    prompt: 'Which scheduling algorithm assigns fixed time slices to every ready process in cyclic order?',
    details: [
      'A. First-Come, First-Served (FCFS)',
      'B. Round Robin Scheduling',
      'C. Shortest Job Next (SJN)',
      'D. Priority Preemptive',
    ],
    keySummary: 'Correct answer: B · Automatic scoring with optional negative marking and explanation.',
  },
  {
    key: 'multiple_choice',
    label: 'Multiple Choice',
    evaluation: 'Auto-Evaluated',
    marksRule: '+4 marks · -1 negative',
    prompt: 'Select all HTTP methods that are defined as idempotent under RFC 9110.',
    details: ['A. GET', 'B. POST', 'C. PUT', 'D. DELETE'],
    keySummary: 'Correct answers: A, C, D · Requires exact match of all selected options.',
  },
  {
    key: 'true_false',
    label: 'True / False',
    evaluation: 'Auto-Evaluated',
    marksRule: '+1 mark · 0 negative',
    prompt: 'A B-Tree keeps all leaf nodes at the exact same depth to guarantee logarithmic lookup time.',
    details: ['True', 'False'],
    keySummary: 'Correct answer: True · Instant objective evaluation on submission.',
  },
  {
    key: 'short_answer',
    label: 'Short Answer',
    evaluation: 'Manual Review + Rubric',
    marksRule: '3 marks max · Keyword guide',
    prompt: 'State the primary difference between optimistic locking and pessimistic locking in database transactions.',
    details: [
      'Candidate response field: concise 1–3 sentence technical answer auto-saved while typing.',
    ],
    keySummary: 'Reference key & rubric displayed to the Super Admin inside the Results Evaluator.',
  },
  {
    key: 'descriptive',
    label: 'Descriptive',
    evaluation: 'Manual Review + Notes',
    marksRule: '10 marks max · Custom score',
    prompt: 'Design a fault-tolerant message queue architecture and explain how dead-letter queues prevent message loss.',
    details: [
      'Candidate response field: multi-line essay workspace with live word count and per-question time tracking.',
    ],
    keySummary: 'Super Admin assigns partial or full marks with evaluator notes and exports Excel or CSV reports.',
  },
  {
    key: 'image_based',
    label: 'Image-Based',
    evaluation: 'Objective or Descriptive',
    marksRule: 'Self-contained embedded diagram',
    prompt: 'Examine the attached circuit or system diagram and identify the bottleneck stage.',
    details: [
      'Question diagram compressed and embedded directly inside the static exam bundle.',
    ],
    keySummary: 'Diagrams work 100% statically inside the browser with zero external server or storage billing.',
  },
];

export const HomePage: React.FC<HomePageProps> = ({
  isAdminSignedIn,
  adminEmail,
  onOpenAdmin,
  onOpenExamSlug: _onOpenExamSlug,
}) => {
  void _onOpenExamSlug;
  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [activeTab, setActiveTab] = useState<'formats' | 'student'>('formats');
  const [selectedFormat, setSelectedFormat] = useState<FormatKey>('single_choice');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [studentImgFailed, setStudentImgFailed] = useState(false);
  const [previewPdfHistory, setPreviewPdfHistory] = useState<PdfHistoryState>(() =>
    createPdfHistoryState(['preview-toppers'])
  );

  const previewPdfItems: { id: string; title: string }[] = [
    { id: 'preview-kpis', title: 'Executive KPI Summary' },
    { id: 'preview-grade-3d', title: '3D Grade Distribution Chart' },
    { id: 'preview-trend', title: 'Score Velocity Trend Chart' },
    { id: 'preview-heatmap', title: 'Subject × Session Heatmap' },
    { id: 'preview-toppers', title: 'Overall Toppers Leaderboard' },
  ];

  const isPreviewExcluded = (id: string) => previewPdfHistory.present.includes(id);

  const removePreviewElement = (id: string) => {
    setPreviewPdfHistory((h) =>
      h.present.includes(id) ? h : commitPdfHistory(h, [...h.present, id])
    );
  };

  const removePreviewChartSection = () => {
    setPreviewPdfHistory((h) => {
      const next = new Set(h.present);
      next.add('preview-grade-3d');
      next.add('preview-trend');
      return commitPdfHistory(h, Array.from(next));
    });
  };

  const restorePreviewElement = (id: string) => {
    setPreviewPdfHistory((h) =>
      commitPdfHistory(
        h,
        h.present.filter((item) => item !== id)
      )
    );
  };

  const showPreviewKpis = !isPreviewExcluded('preview-kpis');
  const showPreviewGrade3d = !isPreviewExcluded('preview-grade-3d');
  const showPreviewTrend = !isPreviewExcluded('preview-trend');
  const showPreviewCharts = showPreviewGrade3d || showPreviewTrend;
  const showPreviewHeatmap = !isPreviewExcluded('preview-heatmap');
  const showPreviewToppers = !isPreviewExcluded('preview-toppers');
  const previewIncludedCount = previewPdfItems.filter((item) => !isPreviewExcluded(item.id)).length;

  useEffect(() => {
    let active = true;
    publicApi
      .getOverview()
      .then((data) => {
        if (active) setOverview(data);
      })
      .catch(() => {
        if (active) {
          setOverview({
            openExams: [],
            stats: { totalExams: 0, openExamCount: 0, totalSubmissions: 0 },
          });
        }
      })
      .finally(() => {
        if (active) setLoadingOverview(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeFormatObj =
    QUESTION_FORMATS.find((f) => f.key === selectedFormat) || QUESTION_FORMATS[0];

  return (
    <div className="min-h-screen text-[#1d1d1f] flex flex-col">
      {/* Apple Frosted Glass Top Bar */}
      <header className="apple-glass sticky top-0 z-30 border-x-0 border-t-0">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-lg font-bold tracking-tight text-[#1d1d1f] whitespace-nowrap shrink-0"
          >
            Talent-IQ
          </a>

          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-[#6E6E73]">
            <a href="#workflow" className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
            <a href="#lens" className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0">
              LENS
            </a>
            <a
              href="#experience"
              onClick={() => setActiveTab('formats')}
              className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0"
            >
              Formats
            </a>
            <a
              href="#standalone-exports"
              className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0"
            >
              Exports
            </a>
            <a
              href="#new-feature"
              className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0"
            >
              New Features
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <HeaderSettingsControl />
            <button
              type="button"
              onClick={onOpenAdmin}
              className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs whitespace-nowrap shrink-0"
            >
              {isAdminSignedIn ? 'Open Dashboard' : 'Faculty Login'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="mx-auto max-w-7xl px-6 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
            <div className="lg:col-span-6 apple-card-static p-8 sm:p-10 flex flex-col justify-between space-y-9">
              <div className="space-y-5">
                <p className="text-sm font-semibold text-[#0071e3]">
                  100% Static Examination Studio &amp; Roster Verification
                </p>
                <h1
                  className="font-display font-bold text-[#1d1d1f] leading-[1.06]"
                  style={{
                    fontSize: 'clamp(2.2rem, 3.8vw, 3.35rem)',
                    textWrap: 'balance',
                  }}
                >
                  Create, publish, and evaluate exams with zero cloud billing.
                </h1>
                <p className="text-base leading-relaxed text-[#6E6E73]">
                  100% static browser-native Super Admin studio to author multi-format question
                  papers, import authorized student rosters via Excel or CSV, generate encrypted
                  offline HTML exams, and export CSV &amp; 2-tab Excel result workbooks.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="apple-btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm shadow-[0_2px_10px_rgba(0,113,227,0.22)]"
                  >
                    {isAdminSignedIn ? 'Open Examination Studio' : 'Faculty & Admin Sign In'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <a
                    href="#experience"
                    onClick={() => setActiveTab('student')}
                    className="apple-btn-secondary inline-flex items-center gap-2 px-6 py-3 text-sm"
                  >
                    Attend an Exam
                  </a>
                </div>

                {isAdminSignedIn && adminEmail && (
                  <p className="text-xs text-[#86868B]">
                    Signed in as <span className="font-medium text-[#1d1d1f]">{adminEmail}</span>
                  </p>
                )}
              </div>

              {/* Live Quantitative Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 border-t border-black/[0.08] pt-6">
                <div>
                  <p className="text-xs font-medium text-[#86868B]">Open Sessions</p>
                  <p className="mt-1 font-display text-3xl font-bold text-[#1d1d1f] tabular-nums">
                    {loadingOverview ? '—' : overview?.stats.openExamCount ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#86868B]">Exam Sessions</p>
                  <p className="mt-1 font-display text-3xl font-bold text-[#1d1d1f] tabular-nums">
                    {loadingOverview
                      ? '—'
                      : overview?.stats.totalSessions ?? overview?.stats.openExamCount ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#86868B]">Exam Papers</p>
                  <p className="mt-1 font-display text-3xl font-bold text-[#1d1d1f] tabular-nums">
                    {loadingOverview
                      ? '—'
                      : overview?.stats.totalPapers ?? overview?.stats.totalExams ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#86868B]">Submitted Attempts</p>
                  <p className="mt-1 font-display text-3xl font-bold text-[#1d1d1f] tabular-nums">
                    {loadingOverview ? '—' : overview?.stats.totalSubmissions ?? 0}
                  </p>
                </div>
              </div>
            </div>

            {/* Right Hero Media Showcase */}
            <div className="lg:col-span-6">
              <div className="apple-card-static relative h-full min-h-[380px] overflow-hidden shadow-[0_16px_44px_rgba(15,23,42,0.08)]">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_admin_studio_1794910116903.jpg"
                    alt="Talent-IQ examination workspace and standalone studio"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F5F5F7] to-[#E8E8ED] p-8 text-center">
                    <ShieldCheck className="h-12 w-12 text-[#0071e3] mb-3" />
                    <p className="font-display text-lg font-semibold text-[#1d1d1f]">
                      Talent-IQ Static Studio
                    </p>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-7 text-white">
                  <p className="text-xs font-medium text-white/80">
                    100% Static Browser Pipeline
                  </p>
                  <p className="mt-1 text-sm font-semibold tracking-tight">
                    Author paper · Verify student roster · Export encrypted HTML · Export Excel &amp; CSV
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Stage Workflow Bento */}
        <section id="workflow" className="mx-auto max-w-7xl px-6 py-20 lg:py-24">
          <div className="max-w-2xl space-y-2.5 mb-12">
            <p className="text-sm font-semibold text-[#0071e3]">Platform Workflow</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#1d1d1f]">
              Four quiet steps from authoring to results.
            </h2>
            <p className="text-base leading-relaxed text-[#6E6E73]">
              No Firebase, no external AI APIs, and no backend compute costs. Everything executes
              directly inside the browser on any static web host.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="apple-card p-7 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[#0071e3]">01</span>
                <Layers className="h-4.5 w-4.5 text-[#86868B]" />
              </div>
              <h3 className="font-display text-lg font-semibold text-[#1d1d1f]">
                Multi-Format Authoring
              </h3>
              <p className="text-xs leading-relaxed text-[#6E6E73]">
                Build single-choice, multiple-choice, true/false, short, descriptive, and image-based
                questions with marks, negative marks, rubrics, and explanations.
              </p>
            </div>

            <div className="apple-card p-7 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[#0071e3]">02</span>
                <FileDown className="h-4.5 w-4.5 text-[#86868B]" />
              </div>
              <h3 className="font-display text-lg font-semibold text-[#1d1d1f]">
                Authorized Student Roster
              </h3>
              <p className="text-xs leading-relaxed text-[#6E6E73]">
                Add candidates manually or drop an Excel or CSV file so only students matching Name,
                Register Number, Email, and Phone Number can enter.
              </p>
            </div>

            <div className="apple-card p-7 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[#0071e3]">03</span>
                <FileCode2 className="h-4.5 w-4.5 text-[#86868B]" />
              </div>
              <h3 className="font-display text-lg font-semibold text-[#1d1d1f]">
                Offline Encrypted HTML
              </h3>
              <p className="text-xs leading-relaxed text-[#6E6E73]">
                Download a self-contained offline HTML exam with Base64 question diagrams, live
                timer, and 10-second browser crash recovery.
              </p>
            </div>

            <div className="apple-card p-7 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[#0071e3]">04</span>
                <FileSpreadsheet className="h-4.5 w-4.5 text-[#86868B]" />
              </div>
              <h3 className="font-display text-lg font-semibold text-[#1d1d1f]">
                Evaluate &amp; Export XLSX
              </h3>
              <p className="text-xs leading-relaxed text-[#6E6E73]">
                Objective items grade automatically; import remote receipts, review descriptive
                answers, and download CSV or 2-tab Excel workbooks.
              </p>
            </div>
          </div>
        </section>

        {/* Talent IQ LENS — 3D Apple Keynote Product Showcase */}
        <LensShowcaseSection />

        {/* Interactive Workspace Preview & Live Student Access */}
        <section id="experience" className="py-16 lg:py-22">
          <div className="mx-auto max-w-7xl px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
              <div>
                <p className="text-sm font-semibold text-[#0071e3]">Interactive Preview</p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#1d1d1f] mt-1">
                  Inspect question formats or enter an open exam.
                </h2>
              </div>

              {/* Apple Segmented Control */}
              <div className="apple-segmented-container inline-flex self-start">
                <button
                  type="button"
                  onClick={() => setActiveTab('formats')}
                  className={`rounded-full px-4 py-1.5 text-xs transition-all whitespace-nowrap ${
                    activeTab === 'formats'
                      ? 'apple-segmented-item-active'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F] font-medium'
                  }`}
                >
                  Question Formats
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('student')}
                  className={`rounded-full px-4 py-1.5 text-xs transition-all whitespace-nowrap ${
                    activeTab === 'student'
                      ? 'apple-segmented-item-active'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F] font-medium'
                  }`}
                >
                  Student Exam Access ({overview?.examSessions?.length ?? overview?.stats.openExamCount ?? 0})
                </button>
              </div>
            </div>

            {activeTab === 'formats' ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-4 space-y-2">
                  {QUESTION_FORMATS.map((fmt) => {
                    const isActive = fmt.key === selectedFormat;
                    return (
                      <button
                        key={fmt.key}
                        type="button"
                        onClick={() => setSelectedFormat(fmt.key)}
                        className={`w-full rounded-2xl border px-4 py-3.5 text-left transition-all ${
                          isActive
                            ? 'border-[#0071e3] bg-white shadow-[0_2px_12px_rgba(0,113,227,0.1)]'
                            : 'border-black/[0.05] bg-white/75 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#1d1d1f]">{fmt.label}</span>
                          <span className="text-[11px] font-mono text-[#6E6E73]">
                            {fmt.evaluation}
                          </span>
                        </div>
                        <p className="text-xs text-[#86868B] mt-1">{fmt.marksRule}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="lg:col-span-8 apple-card-static p-7 sm:p-9 flex flex-col justify-between space-y-6">
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-4">
                      <span className="text-xs font-semibold text-[#0071e3]">
                        {activeFormatObj.label} · {activeFormatObj.evaluation}
                      </span>
                      <span className="font-mono text-xs text-[#6E6E73]">
                        {activeFormatObj.marksRule}
                      </span>
                    </div>

                    <p className="font-display text-xl font-semibold text-[#1d1d1f] leading-snug">
                      {activeFormatObj.prompt}
                    </p>

                    <div className="space-y-2.5">
                      {activeFormatObj.details.map((item) => (
                        <div
                          key={item}
                          className="rounded-xl bg-[#F5F5F7]/85 px-4 py-3.5 text-sm text-[#1d1d1f] flex items-center gap-3"
                        >
                          {activeFormatObj.key === 'image_based' && (
                            <ImageIcon className="h-4 w-4 text-[#0071e3] shrink-0" />
                          )}
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#EBF9EE]/80 px-4 py-3.5 flex items-start gap-2.5 text-xs text-[#1E6F31]">
                    <CheckCircle2 className="h-4 w-4 text-[#248A3D] shrink-0 mt-0.5" />
                    <span>{activeFormatObj.keySummary}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Restricted Exam Link Notice */}
                <div className="lg:col-span-5 apple-card-static p-7 space-y-5">
                  <div className="flex items-center gap-2.5 text-[#B25000]">
                    <Lock className="h-5 w-5 shrink-0" />
                    <span className="text-xs font-semibold uppercase tracking-wide">
                      Access Policy
                    </span>
                  </div>
                  <div className="space-y-2">
                    <h3 className="font-display text-xl font-semibold text-[#1d1d1f]">
                      Examination Link Access Restricted
                    </h3>
                    <p className="text-xs leading-relaxed text-[#6E6E73]">
                      Portable student examination links are currently restricted. Candidates must
                      open the encrypted offline examination HTML file (<code className="font-mono text-[#1d1d1f]">index.html</code>) distributed by their faculty in Microsoft Edge or Google Chrome during the scheduled exam window.
                    </p>
                  </div>

                  <div className="rounded-xl border border-black/[0.08] bg-[#F5F5F7]/80 p-4 space-y-2 text-xs text-[#6E6E73]">
                    <p className="font-semibold text-[#1d1d1f]">How to attend an exam:</p>
                    <p>1. Open the encrypted <code className="font-mono text-[#1d1d1f]">.html</code> file sent by your faculty.</p>
                    <p>2. Verify your Student ID, Email, Name, and Phone Number.</p>
                    <p>3. Complete the test and wait for Google DataBase sync confirmation.</p>
                  </div>
                </div>

                {/* Exam Sessions & Exam Papers Directory (Metadata Only) */}
                <div className="lg:col-span-7 space-y-5">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <GitBranch className="h-4 w-4 text-[#0071e3]" />
                        <h3 className="font-display text-lg font-semibold text-[#1d1d1f]">
                          Exam Sessions (Active Slots &amp; Scheduled Tests)
                        </h3>
                      </div>
                      <span className="text-xs text-[#86868B] tabular-nums">
                        {(overview?.examSessions ?? overview?.openExams ?? []).length} session(s)
                      </span>
                    </div>

                    {loadingOverview ? (
                      <div className="apple-card-static p-8 flex items-center justify-center gap-2 text-xs text-[#6E6E73]">
                        <Loader2 className="h-4 w-4 animate-spin text-[#0071e3]" />
                        Checking scheduled examination sessions...
                      </div>
                    ) : overview && (overview.examSessions ?? overview.openExams).length > 0 ? (
                      <div className="space-y-3">
                        {(overview.examSessions ?? overview.openExams).map((ex) => (
                          <div
                            key={ex.id}
                            className="apple-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-semibold text-[#0071e3]">{ex.subject}</span>
                                {ex.sessionMode === 'live_quiz' ? (
                                  <span className="rounded-full bg-[#FFECEE] px-2.5 py-0.5 text-[11px] font-semibold text-[#D70015]">
                                    Live Quiz{ex.slotName ? ` · ${ex.slotName}` : ' · 1s Sync'}
                                  </span>
                                ) : ex.paperRole === 'slot' ? (
                                  <span className="rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#1967D2]">
                                    Session Slot · {ex.slotName || 'Batch'}
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D1D1F]">
                                    Direct Session
                                  </span>
                                )}
                              </div>
                              <h4 className="font-display text-base font-bold text-[#1d1d1f]">
                                {ex.title}
                              </h4>
                              <p className="text-xs text-[#6E6E73] tabular-nums">
                                {ex.questionCount} questions · {ex.totalMarks} marks · {ex.durationMinutes} min · Code:{' '}
                                <span className="font-mono text-[#1d1d1f]">{ex.testCode || ex.slug}</span>
                                {ex.examDate && (
                                  <>
                                    {' '}·{' '}
                                    <span className="inline-flex items-center gap-1">
                                      <CalendarClock className="h-3 w-3 inline" />
                                      {ex.examDate}
                                      {ex.scheduleWindow ? ` (${ex.scheduleWindow})` : ''}
                                    </span>
                                  </>
                                )}
                              </p>
                            </div>
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#248A3D]/25 bg-[#EBF9EE] px-3.5 py-1.5 text-xs font-semibold text-[#1E6F31] shrink-0">
                              <FileCode2 className="h-3.5 w-3.5" />
                              Offline HTML File Required
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="apple-card-static p-8 text-center space-y-2">
                        <FileCode2 className="h-6 w-6 text-[#86868B] mx-auto" />
                        <p className="text-sm font-semibold text-[#1d1d1f]">
                          No open exam sessions published yet
                        </p>
                        <p className="text-xs text-[#6E6E73] max-w-md mx-auto">
                          Create an Exam Paper in Faculty Studio, add session Slots for your batches, and distribute each slot&apos;s Encrypted Offline Exam (.html) file.
                        </p>
                      </div>
                    )}
                  </div>

                  {overview && (overview.examPapers?.length ?? 0) > 0 && (
                    <div className="space-y-2.5 pt-2 border-t border-black/[0.06]">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Layers className="h-4 w-4 text-[#6E6E73]" />
                          <h3 className="font-display text-sm font-semibold text-[#1d1d1f]">
                            Exam Papers (Master Blueprints)
                          </h3>
                        </div>
                        <span className="text-xs text-[#86868B] tabular-nums">
                          {overview.examPapers?.length ?? 0} paper(s)
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {(overview.examPapers ?? []).map((paper) => (
                          <div
                            key={paper.id}
                            className="apple-card-static px-4 py-3 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold text-[#0071e3] truncate">
                                {paper.subject} · {paper.testCode || paper.slug}
                              </p>
                              <p className="text-xs font-bold text-[#1d1d1f] truncate">
                                {paper.title}
                              </p>
                            </div>
                            <span className="text-[11px] font-mono text-[#6E6E73] shrink-0 tabular-nums">
                              {paper.questionCount} Qs · {paper.totalMarks}m
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Standalone Storage & Candidate Portal Split */}
        <section id="standalone-exports" className="mx-auto max-w-7xl px-6 py-16 lg:py-22">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
            <div className="lg:col-span-5">
              <div className="apple-card-static relative h-full min-h-[380px] overflow-hidden shadow-[0_14px_40px_rgba(15,23,42,0.08)]">
                {!studentImgFailed ? (
                  <img
                    src="/src/assets/images/hero_student_portal_1794910116709.jpg"
                    alt="Focused candidate desk inside the Talent-IQ student exam interface"
                    referrerPolicy="no-referrer"
                    onError={() => setStudentImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-[#F5F5F7] p-8 text-center">
                    <FileCode2 className="h-10 w-10 text-[#0071e3] mb-2" />
                    <p className="font-display text-base font-semibold text-[#1d1d1f]">
                      Offline Encrypted Student Runner
                    </p>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-6 text-white">
                  <p className="text-xs font-medium text-white/80">
                    Roster-Verified Student Testing
                  </p>
                  <p className="mt-1 text-sm font-semibold tracking-tight">
                    Open the faculty-distributed offline HTML file, verify your roster details, and attend without an account.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 apple-card-static p-8 sm:p-10 flex flex-col justify-between space-y-7">
              <div className="space-y-3">
                <p className="text-sm font-semibold text-[#0071e3]">
                  Zero Backend &amp; Portable Exports
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#1d1d1f]">
                  Zero cloud billing with instant paper &amp; workbook exports.
                </h2>
                <p className="text-base leading-relaxed text-[#6E6E73]">
                  Every examination, candidate roster, and submission runs cleanly as static browser
                  assets—with zero Firebase, zero paid APIs, and zero server compute costs. Export
                  printable HTML papers, JSON backups, CSV files, and 2-tab Excel (.xlsx) workbooks
                  anytime.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-black/[0.08] pt-6 text-xs">
                <div className="space-y-1">
                  <p className="font-semibold text-sm text-[#1d1d1f]">Authorized Roster Matching</p>
                  <p className="leading-relaxed text-[#6E6E73]">
                    Import candidates via Excel or CSV and verify Full Name, Register Number, Email,
                    and Phone Number before exam entry.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-sm text-[#1d1d1f]">Auto-Save &amp; Time Tracking</p>
                  <p className="leading-relaxed text-[#6E6E73]">
                    Answers save automatically while switching questions, alongside exact seconds spent
                    per question.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-sm text-[#1d1d1f]">2-Tab Excel Workbooks</p>
                  <p className="leading-relaxed text-[#6E6E73]">
                    Exports Summary Results and Question Analytics tabs complete with timings, marks,
                    and percentages.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-sm text-[#1d1d1f]">Remote Receipt Import</p>
                  <p className="leading-relaxed text-[#6E6E73]">
                    Import downloaded student submission receipts (.json) to grade and merge attempts
                    from any device.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* New Features & Latest UI Updates (Placed at the end of the Home page) */}
        <section id="new-feature" className="mx-auto max-w-7xl px-6 pt-6 pb-20 lg:pb-24 space-y-8">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-sm font-semibold text-[#0071e3]">What&apos;s New in Talent-IQ</p>
            <h2
              className="font-display text-3xl sm:text-4xl font-bold text-[#1d1d1f]"
              style={{ textWrap: 'balance' }}
            >
              New Features &amp; UI Updates
            </h2>
            <p className="text-base leading-relaxed text-[#6E6E73]">
              Every recent workflow upgrade and interface refinement—from interactive in-preview PDF editing and Paper vs. Exam separation to Google-colored KPI cards and festive city night scenery.
            </p>
          </div>

          {/* Highlight Feature 1: Interactive Live Export PDF Customizer */}
          <div className="apple-card-static p-8 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#0071e3]">
                  01 · Analytics Dashboard · Interactive Export PDF Preview
                </p>
                <h3
                  className="font-display text-2xl sm:text-3xl font-bold text-[#1d1d1f]"
                  style={{ textWrap: 'balance' }}
                >
                  Exact A4 PDF Preview with In-Sheet Block Removal
                </h3>
                <p className="text-sm leading-relaxed text-[#6E6E73]">
                  Under <span className="font-semibold text-[#1d1d1f]">Export PDF</span>, preview the exact white A4 document complete with KPI strips, 3D charts, heatmaps, and tables. Click <span className="font-semibold text-[#1d1d1f]">Remove</span> directly inside the sheet preview, or step backward and forward with <span className="font-semibold text-[#1d1d1f]">Undo</span> and <span className="font-semibold text-[#1d1d1f]">Redo</span>.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-4 border-t border-black/[0.08] pt-5 text-xs">
                <div className="space-y-1">
                  <p className="font-semibold text-[#1d1d1f]">In-Preview Removal (PDF Only)</p>
                  <p className="text-[#6E6E73] leading-relaxed">
                    Remove KPI strips, tables, or single chart cards inside the rendered PDF preview—your live dashboard stays untouched.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-[#1d1d1f]">Removed Portion Tray &amp; History</p>
                  <p className="text-[#6E6E73] leading-relaxed">
                    Restore omitted blocks in one click from the tray below or step cleanly with Undo / Redo.
                  </p>
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="apple-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs whitespace-nowrap shrink-0"
                >
                  {isAdminSignedIn ? 'Open Export PDF Preview' : 'Sign In to Try in Studio'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Interactive Miniature A4 PDF Sheet Preview */}
            <div className="lg:col-span-7 rounded-2xl border border-black/[0.08] bg-[#E8EDF4]/70 p-4 sm:p-5 space-y-3.5">
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#1d1d1f]">
                    Exact A4 PDF Preview — Click Remove on Any Block
                  </p>
                  <p className="text-[11px] text-[#6E6E73] tabular-nums">
                    {previewIncludedCount} of {previewPdfItems.length} blocks active ·{' '}
                    {previewPdfHistory.present.length} removed (PDF only)
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={previewPdfHistory.past.length === 0}
                    onClick={() => setPreviewPdfHistory((h) => undoPdfHistory(h))}
                    className="inline-flex items-center gap-1 rounded-lg border border-black/[0.1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1d1d1f] hover:bg-[#F5F5F7] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                  >
                    <Undo2 className="h-3.5 w-3.5 text-[#0071e3]" />
                    Undo
                  </button>
                  <button
                    type="button"
                    disabled={previewPdfHistory.future.length === 0}
                    onClick={() => setPreviewPdfHistory((h) => redoPdfHistory(h))}
                    className="inline-flex items-center gap-1 rounded-lg border border-black/[0.1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1d1d1f] hover:bg-[#F5F5F7] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                  >
                    <Redo2 className="h-3.5 w-3.5 text-[#0071e3]" />
                    Redo
                  </button>
                  <button
                    type="button"
                    disabled={previewPdfHistory.present.length === 0}
                    onClick={() => setPreviewPdfHistory((h) => commitPdfHistory(h, []))}
                    className="inline-flex items-center gap-1 rounded-lg border border-black/[0.1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0071e3] hover:bg-[#F5F5F7] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore All
                  </button>
                </div>
              </div>

              {/* Authentic White A4 PDF Paper Surface */}
              <div
                className="pdf-paper-root rounded-lg shadow-[0_12px_30px_rgba(15,23,42,0.12)] overflow-hidden"
                style={{
                  backgroundColor: '#FFFFFF',
                  color: '#0F172A',
                  border: '1px solid #D5DDE7',
                }}
              >
                <div className="grid grid-cols-4 h-[4px]">
                  <div style={{ backgroundColor: '#4285F4' }} />
                  <div style={{ backgroundColor: '#EA4335' }} />
                  <div style={{ backgroundColor: '#FBBC05' }} />
                  <div style={{ backgroundColor: '#34A853' }} />
                </div>

                <div className="px-4 pt-3.5 pb-2.5 space-y-2.5">
                  <div
                    className="pdf-paper-surface rounded-md px-3.5 py-2.5 flex items-center justify-between gap-3"
                    style={{
                      backgroundColor: '#F8FAFC',
                      border: '1px solid #DCE2EA',
                    }}
                  >
                    <div className="min-w-0">
                      <p
                        className="text-[9px] font-bold tracking-[0.07em] uppercase"
                        style={{ color: '#4285F4' }}
                      >
                        TALENT-IQ · ACADEMIC INTELLIGENCE REPORT
                      </p>
                      <p
                        className="text-xs sm:text-sm font-bold truncate mt-0.5"
                        style={{ color: '#0F172A' }}
                      >
                        OVERALL COHORT SUMMARY
                      </p>
                    </div>
                    <span
                      className="text-[9px] font-mono tabular-nums shrink-0"
                      style={{ color: '#64748B' }}
                    >
                      A4 · Vector PDF
                    </span>
                  </div>

                  {!showPreviewKpis &&
                    !showPreviewCharts &&
                    !showPreviewHeatmap &&
                    !showPreviewToppers && (
                      <div
                        className="rounded-md border border-dashed px-4 py-8 text-center space-y-2.5"
                        style={{ borderColor: '#CBD5E1', backgroundColor: '#F8FAFC' }}
                      >
                        <p className="text-xs font-bold" style={{ color: '#0F172A' }}>
                          All preview blocks have been removed from the PDF
                        </p>
                        <p className="text-[11px]" style={{ color: '#64748B' }}>
                          Click Undo or Restore All to bring sections back onto the page.
                        </p>
                      </div>
                    )}

                  {showPreviewKpis && (
                    <div
                      className="rounded-md p-2.5 space-y-2 transition-colors"
                      style={{ border: '1px solid #E2E8F0', backgroundColor: '#FFFFFF' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[9px] font-bold tracking-[0.06em] uppercase"
                          style={{ color: '#475569' }}
                        >
                          Executive KPI Summary
                        </span>
                        <button
                          type="button"
                          onClick={() => removePreviewElement('preview-kpis')}
                          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 hover:opacity-85"
                          style={{
                            backgroundColor: '#FCE8E6',
                            color: '#C5221F',
                            border: '1px solid rgba(197,34,31,0.2)',
                          }}
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                          Remove
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { label: 'Average Score', val: '84.2%', accent: '#4285F4' },
                          { label: 'Pass Rate', val: '91.5%', accent: '#34A853' },
                          { label: 'Evaluated', val: '128', accent: '#FBBC05' },
                        ].map((kpi) => (
                          <div
                            key={kpi.label}
                            className="pdf-paper-surface rounded px-2.5 py-2 relative overflow-hidden"
                            style={{
                              backgroundColor: '#F8FAFC',
                              border: '1px solid #DCE2EA',
                            }}
                          >
                            <div
                              className="h-[2px] w-6 rounded-full mb-1"
                              style={{ backgroundColor: kpi.accent }}
                            />
                            <p className="text-[9px]" style={{ color: '#64748B' }}>
                              {kpi.label}
                            </p>
                            <p
                              className="text-xs font-bold tabular-nums mt-0.5"
                              style={{ color: '#0F172A' }}
                            >
                              {kpi.val}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {showPreviewCharts && (
                    <div
                      className="rounded-md p-2.5 space-y-2"
                      style={{ border: '1px solid #E2E8F0', backgroundColor: '#FFFFFF' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[9px] font-bold tracking-[0.06em] uppercase"
                          style={{ color: '#475569' }}
                        >
                          Visual Analytics Suite
                        </span>
                        <button
                          type="button"
                          onClick={removePreviewChartSection}
                          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 hover:opacity-85"
                          style={{
                            backgroundColor: '#FCE8E6',
                            color: '#C5221F',
                            border: '1px solid rgba(197,34,31,0.2)',
                          }}
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                          Remove section
                        </button>
                      </div>

                      <div
                        className={`grid gap-2 ${
                          showPreviewGrade3d && showPreviewTrend ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                        }`}
                      >
                        {showPreviewGrade3d && (
                          <div
                            className="pdf-paper-card rounded p-2.5 space-y-1.5"
                            style={{ backgroundColor: '#FFFFFF', border: '1px solid #DCE2EA' }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold" style={{ color: '#0F172A' }}>
                                3D Grade Distribution
                              </span>
                              <button
                                type="button"
                                onClick={() => removePreviewElement('preview-grade-3d')}
                                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-semibold whitespace-nowrap shrink-0 hover:opacity-85"
                                style={{
                                  backgroundColor: '#FCE8E6',
                                  color: '#C5221F',
                                }}
                              >
                                <Trash2 className="h-2.5 w-2.5" />
                                Remove
                              </button>
                            </div>
                            <svg
                              viewBox="0 0 180 56"
                              className="w-full h-12"
                              aria-label="Grade distribution mini chart"
                            >
                              <line x1="8" y1="48" x2="172" y2="48" stroke="#E2E8F0" strokeWidth="1" />
                              <rect x="18" y="14" width="22" height="34" rx="2" fill="#34A853" />
                              <rect x="52" y="8" width="22" height="40" rx="2" fill="#4285F4" />
                              <rect x="86" y="22" width="22" height="26" rx="2" fill="#FBBC05" />
                              <rect x="120" y="34" width="22" height="14" rx="2" fill="#F97316" />
                              <rect x="154" y="40" width="14" height="8" rx="2" fill="#EA4335" />
                            </svg>
                          </div>
                        )}

                        {showPreviewTrend && (
                          <div
                            className="pdf-paper-card rounded p-2.5 space-y-1.5"
                            style={{ backgroundColor: '#FFFFFF', border: '1px solid #DCE2EA' }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold" style={{ color: '#0F172A' }}>
                                Score Velocity Trend
                              </span>
                              <button
                                type="button"
                                onClick={() => removePreviewElement('preview-trend')}
                                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-semibold whitespace-nowrap shrink-0 hover:opacity-85"
                                style={{
                                  backgroundColor: '#FCE8E6',
                                  color: '#C5221F',
                                }}
                              >
                                <Trash2 className="h-2.5 w-2.5" />
                                Remove
                              </button>
                            </div>
                            <svg
                              viewBox="0 0 180 56"
                              className="w-full h-12"
                              aria-label="Score trend mini chart"
                            >
                              <line x1="8" y1="48" x2="172" y2="48" stroke="#E2E8F0" strokeWidth="1" />
                              <path
                                d="M12,40 L48,32 L84,35 L120,18 L156,12 L168,14 L168,48 L12,48 Z"
                                fill="rgba(66,133,244,0.14)"
                              />
                              <polyline
                                fill="none"
                                stroke="#4285F4"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                points="12,40 48,32 84,35 120,18 156,12 168,14"
                              />
                              <circle cx="120" cy="18" r="2.8" fill="#4285F4" />
                              <circle cx="156" cy="12" r="2.8" fill="#34A853" />
                            </svg>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {showPreviewHeatmap && (
                    <div
                      className="rounded-md p-2.5 space-y-1.5"
                      style={{ border: '1px solid #E2E8F0', backgroundColor: '#FFFFFF' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[9px] font-bold tracking-[0.06em] uppercase"
                          style={{ color: '#475569' }}
                        >
                          Subject × Session Heatmap Matrix
                        </span>
                        <button
                          type="button"
                          onClick={() => removePreviewElement('preview-heatmap')}
                          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap shrink-0 hover:opacity-85"
                          style={{
                            backgroundColor: '#FCE8E6',
                            color: '#C5221F',
                            border: '1px solid rgba(197,34,31,0.2)',
                          }}
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                          Remove
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-1 text-[9px] tabular-nums">
                        <div className="font-semibold px-1.5 py-1" style={{ color: '#64748B' }}>
                          Subject
                        </div>
                        <div className="font-semibold text-center py-1" style={{ color: '#64748B' }}>
                          Slot A
                        </div>
                        <div className="font-semibold text-center py-1" style={{ color: '#64748B' }}>
                          Slot B
                        </div>
                        <div className="font-semibold text-center py-1" style={{ color: '#64748B' }}>
                          Slot C
                        </div>

                        <div className="font-semibold px-1.5 py-1 truncate" style={{ color: '#0F172A' }}>
                          Algorithms
                        </div>
                        <div
                          className="rounded text-center py-1 font-bold"
                          style={{ backgroundColor: '#E6F4EA', color: '#137333' }}
                        >
                          88%
                        </div>
                        <div
                          className="rounded text-center py-1 font-bold"
                          style={{ backgroundColor: '#E8F0FE', color: '#1967D2' }}
                        >
                          79%
                        </div>
                        <div
                          className="rounded text-center py-1 font-bold"
                          style={{ backgroundColor: '#E6F4EA', color: '#137333' }}
                        >
                          92%
                        </div>

                        <div className="font-semibold px-1.5 py-1 truncate" style={{ color: '#0F172A' }}>
                          DBMS
                        </div>
                        <div
                          className="rounded text-center py-1 font-bold"
                          style={{ backgroundColor: '#FEF7E0', color: '#B06000' }}
                        >
                          68%
                        </div>
                        <div
                          className="rounded text-center py-1 font-bold"
                          style={{ backgroundColor: '#E8F0FE', color: '#1967D2' }}
                        >
                          81%
                        </div>
                        <div
                          className="rounded text-center py-1 font-bold"
                          style={{ backgroundColor: '#E6F4EA', color: '#137333' }}
                        >
                          85%
                        </div>
                      </div>
                    </div>
                  )}

                  {showPreviewToppers && (
                    <div
                      className="rounded-md p-2.5 space-y-1.5"
                      style={{ border: '1px solid #E2E8F0', backgroundColor: '#FFFFFF' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[9px] font-bold tracking-[0.06em] uppercase"
                          style={{ color: '#475569' }}
                        >
                          Overall Toppers Leaderboard
                        </span>
                        <button
                          type="button"
                          onClick={() => removePreviewElement('preview-toppers')}
                          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap shrink-0 hover:opacity-85"
                          style={{
                            backgroundColor: '#FCE8E6',
                            color: '#C5221F',
                            border: '1px solid rgba(197,34,31,0.2)',
                          }}
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                          Remove
                        </button>
                      </div>
                      <table className="w-full text-[10px] border-collapse tabular-nums">
                        <thead>
                          <tr style={{ backgroundColor: '#4285F4', color: '#FFFFFF' }}>
                            <th className="text-left px-2 py-1 font-bold">Rank</th>
                            <th className="text-left px-2 py-1 font-bold">Candidate</th>
                            <th className="text-right px-2 py-1 font-bold">Score</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[
                            { rank: '#1', name: 'Ananya S.', score: '96.4%' },
                            { rank: '#2', name: 'Karthik R.', score: '93.8%' },
                          ].map((row, idx) => (
                            <tr
                              key={row.rank}
                              style={{
                                backgroundColor: idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF',
                                borderBottom: '1px solid #E2E8F0',
                              }}
                            >
                              <td className="px-2 py-1 font-bold" style={{ color: '#0F172A' }}>
                                {row.rank}
                              </td>
                              <td className="px-2 py-1" style={{ color: '#1E293B' }}>
                                {row.name}
                              </td>
                              <td className="px-2 py-1 text-right font-bold" style={{ color: '#137333' }}>
                                {row.score}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-black/[0.08] bg-white/85 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                {previewPdfHistory.present.length === 0 ? (
                  <p className="text-[11px] text-[#6E6E73]">
                    Full A4 report included — click <span className="font-semibold text-[#C5221F]">Remove</span> on any block inside the preview above to omit it from the PDF.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5 w-full">
                    <span className="text-[11px] font-semibold text-[#6E6E73] mr-1">
                      Removed from PDF:
                    </span>
                    {previewPdfItems
                      .filter((item) => isPreviewExcluded(item.id))
                      .map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => restorePreviewElement(item.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-black/[0.1] bg-[#E6F4EA] px-2 py-1 text-[11px] font-semibold text-[#137333] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="h-2.5 w-2.5" />
                          Restore {item.title}
                        </button>
                      ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Feature Updates Bento Grid — Workflow & Studio UI Upgrades */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* 02. Separate Paper & Exam Workflows + DB Section Save Choice */}
            <div className="apple-card-static p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-[#0071e3]">02 · Studio Workflow</span>
                  <GitBranch className="h-4 w-4 text-[#0D9488]" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#1d1d1f]">
                  Separate Papers, Examinations &amp; DB Save Choice
                </h3>
                <p className="text-xs leading-relaxed text-[#6E6E73]">
                  Author reusable <span className="font-semibold text-[#1d1d1f]">Question Papers</span> separately from scheduled <span className="font-semibold text-[#1d1d1f]">Examinations</span> (location, passcode, student roster, date/time, batch slots &amp; Live Quiz), or create both together. Editing an exam lets you choose updating the same Data Base section or branching into a new tab.
                </p>
              </div>
              <div className="rounded-xl border border-black/[0.08] bg-[#F8FAFC] p-3 space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] pb-2">
                  <span className="font-semibold text-[#0F172A]">Paper Blueprint</span>
                  <span className="font-mono text-[#0D9488]">Questions · Marks · Rubric</span>
                </div>
                <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] pb-2">
                  <span className="font-semibold text-[#0F172A]">Exam Session / Quiz</span>
                  <span className="font-mono text-[#7C3AED]">Slot · Location · Roster</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[#1967D2] font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <Database className="h-3 w-3" />
                    Save Mode
                  </span>
                  <span>Same DB Tab / New DB Section</span>
                </div>
              </div>
            </div>

            {/* 03. Smart Historical Roster Suggestions */}
            <div className="apple-card-static p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-[#0071e3]">03 · Candidate Rosters</span>
                  <Users className="h-4 w-4 text-[#0284C7]" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#1d1d1f]">
                  Auto-Suggestions from Previous Sheets
                </h3>
                <p className="text-xs leading-relaxed text-[#6E6E73]">
                  When adding students to a new examination, instant typeahead suggestions match names, register numbers, emails, phone numbers, and clans directly from historical attendance sheets and rosters—elevating dropdown lists cleanly above all surrounding containers.
                </p>
              </div>
              <div className="rounded-xl border border-black/[0.08] bg-[#F8FAFC] p-3 space-y-1.5 text-[11px]">
                <div className="rounded-lg border border-[#4285F4]/40 bg-white px-2.5 py-1.5 font-medium text-[#0F172A]">
                  Arjun Nair
                </div>
                <div className="rounded-lg border border-black/[0.08] bg-white px-2.5 py-2 flex items-center justify-between gap-2 shadow-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0F172A] truncate">Arjun Nair · 21AFU014</p>
                    <p className="text-[10px] text-[#64748B] truncate">arjun@dept.edu · Titan Clan</p>
                  </div>
                  <span className="text-[10px] font-semibold text-[#137333] shrink-0">Match</span>
                </div>
              </div>
            </div>

            {/* 04. Google 4-Color Data Indicator Cards */}
            <div className="apple-card-static p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-[#0071e3]">04 · Visual Analytics UI</span>
                  <Layers className="h-4 w-4 text-[#4285F4]" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#1d1d1f]">
                  Google-Colored Wave Data Indicators
                </h3>
                <p className="text-xs leading-relaxed text-[#6E6E73]">
                  Metric boxes across Overview, Examinations, Dashboard, Live Quiz, and Results now feature Google Blue, Red, Yellow, and Green washes with layered corner waves, dual icons, and full light/dark mode contrast calibration.
                </p>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { name: 'Blue', bg: '#E8F0FE', border: 'rgba(66,133,244,0.35)', text: '#1967D2' },
                  { name: 'Red', bg: '#FCE8E6', border: 'rgba(234,67,53,0.35)', text: '#C5221F' },
                  { name: 'Yellow', bg: '#FEF7E0', border: 'rgba(251,188,4,0.48)', text: '#B06000' },
                  { name: 'Green', bg: '#E6F4EA', border: 'rgba(52,168,83,0.35)', text: '#137333' },
                ].map((c) => (
                  <div
                    key={c.name}
                    className="rounded-xl px-1.5 py-2.5 text-[10.5px] font-bold"
                    style={{
                      backgroundColor: c.bg,
                      border: `1px solid ${c.border}`,
                      color: c.text,
                    }}
                  >
                    {c.name}
                  </div>
                ))}
              </div>
            </div>

            {/* 05. Bordered Operation Dock (Active Color Highlighting) */}
            <div className="apple-card-static p-6 flex flex-col justify-between space-y-5 md:col-span-1 lg:col-span-2">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-[#0071e3]">05 · Navigation Dock</span>
                  <ShieldCheck className="h-4 w-4 text-[#1A73E8]" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#1d1d1f]">
                  Bordered Function Tiles Colored Only When Chosen
                </h3>
                <p className="text-xs leading-relaxed text-[#6E6E73]">
                  The Examination Studio toolbar groups every workspace operation—Overview, Dashboard, Papers, Examinations, Live Quiz, Students, Faculty, Questions, Attendance, and Archives—into clean icon-above-label bordered cards that remain crisp neutral at rest and illuminate in each operation&apos;s distinct color when active.
                </p>
              </div>
              <div className="rounded-2xl border border-black/[0.08] bg-[#F8FAFC] p-2 inline-flex flex-wrap gap-1.5">
                <span className="inline-flex flex-col items-center justify-center gap-0.5 rounded-xl border border-[#0B57D0] bg-gradient-to-b from-[#1A73E8] to-[#0B57D0] px-3 py-1.5 text-[10.5px] font-semibold text-white shadow-sm">
                  Overview
                </span>
                {['Dashboard', 'Papers', 'Examinations', 'Live Quiz', 'Students'].map((op) => (
                  <span
                    key={op}
                    className="inline-flex flex-col items-center justify-center gap-0.5 rounded-xl border border-black/[0.1] bg-white px-3 py-1.5 text-[10.5px] font-semibold text-[#1e293b]"
                  >
                    {op}
                  </span>
                ))}
              </div>
            </div>

            {/* 06. Christmas City Nightlights & Snowfall Scenery in Studio */}
            <div className="apple-card-static p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-[#0071e3]">06 · Studio Sky Scenery</span>
                  <Sparkles className="h-4 w-4 text-[#EA4335]" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#1d1d1f]">
                  Christmas City Lights &amp; Night Snowfall
                </h3>
                <p className="text-xs leading-relaxed text-[#6E6E73]">
                  Inside the Examination Studio, a mid-dark 50% translucent winter night canopy weaves festive garland lights, glowing city windows, twinkling stars, and drifting snowfall cleanly behind navigation controls—keeping the Home landing page crisp and distraction-free.
                </p>
              </div>
              <div
                className="relative h-20 rounded-xl overflow-hidden border border-[#1E3A8A]/40"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(10,22,58,0.92) 0%, rgba(25,75,165,0.75) 65%, rgba(56,189,248,0.35) 100%)',
                }}
              >
                <div className="flex items-center justify-around px-3 pt-2">
                  {['#EA4335', '#FBBC04', '#34A853', '#60A5FA', '#EA4335', '#FBBC04', '#34A853'].map(
                    (bulb, idx) => (
                      <span
                        key={idx}
                        className="h-2 w-1.5 rounded-full"
                        style={{ backgroundColor: bulb, boxShadow: `0 0 8px ${bulb}` }}
                      />
                    )
                  )}
                </div>
                <svg viewBox="0 0 240 44" className="absolute bottom-0 inset-x-0 w-full h-11">
                  <path
                    d="M0 44 V24 H22 V14 H42 V26 H60 V10 H82 V22 H104 V16 H128 V28 H152 V8 H172 V24 H196 V18 H218 V26 H240 V44 Z"
                    fill="#081330"
                  />
                  <rect x="28" y="20" width="3" height="4" fill="#FDE68A" />
                  <rect x="34" y="20" width="3" height="4" fill="#FBBF24" />
                  <rect x="66" y="16" width="3" height="4" fill="#FDE68A" />
                  <rect x="72" y="24" width="3" height="4" fill="#93C5FD" />
                  <rect x="158" y="14" width="3" height="4" fill="#FDE68A" />
                  <rect x="164" y="22" width="3" height="4" fill="#FBBF24" />
                  <rect x="202" y="24" width="3" height="4" fill="#FDE68A" />
                </svg>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Apple Quiet Footer */}
      <footer className="apple-glass-subtle border-x-0 border-b-0">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-4 px-6 py-7 text-xs text-[#86868B]">
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-bold text-[#1d1d1f]">Talent-IQ</span>
            <span>·</span>
            <span>100% Static Examination &amp; Assessment Platform</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#workflow" className="hover:text-[#1d1d1f] transition-colors">
              Workflow
            </a>
            <a href="#new-feature" className="hover:text-[#1d1d1f] transition-colors">
              New Features
            </a>
            <a
              href="#experience"
              onClick={() => setActiveTab('student')}
              className="hover:text-[#1d1d1f] transition-colors"
            >
              Student Access
            </a>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="font-medium text-[#1d1d1f] hover:text-[#0071e3] transition-colors"
            >
              {isAdminSignedIn ? 'Super Admin Dashboard' : 'Super Admin Login'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
