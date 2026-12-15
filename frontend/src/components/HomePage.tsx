import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  FileCode2,
  FileDown,
  FileSpreadsheet,
  GitBranch,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { publicApi, type PublicOverview } from '../services/api';
import { HeaderSettingsControl } from '../shared/components/layout/HeaderSettingsControl';
import { PlaygroundSticker } from '../shared/components/common/PlaygroundSticker';
import { LensShowcaseSection } from './LensShowcaseSection';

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
      <header className="apple-glass sticky top-0 z-40 border-x-0 border-t-0">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
          <div className="flex items-center gap-2.5 shrink-0">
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
            <PlaygroundSticker />
          </div>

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
              Question Formats
            </a>
            <a
              href="#standalone-exports"
              className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0"
            >
              Rosters &amp; Exports
            </a>
            <a
              href="#experience"
              onClick={() => setActiveTab('student')}
              className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0"
            >
              Student Access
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
