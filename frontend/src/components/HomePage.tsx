import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FolderCheck,
  Image as ImageIcon,
  Link2,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { publicApi, type PublicOverview } from '../services/api';

interface HomePageProps {
  isAdminSignedIn: boolean;
  adminEmail?: string | null;
  onOpenAdmin: () => void;
  onOpenExamSlug: (slug: string) => void;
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
    keySummary: 'Super Admin assigns partial or full marks with evaluator notes before syncing to Google Sheets.',
  },
  {
    key: 'image_based',
    label: 'Image-Based',
    evaluation: 'Objective or Descriptive',
    marksRule: 'Drive-backed diagram storage',
    prompt: 'Examine the attached circuit or system diagram and identify the bottleneck stage.',
    details: [
      'Question diagram uploaded once by Super Admin, served reliably in the student portal, and archived in Drive.',
    ],
    keySummary: 'Images are stored in the Question Images subfolder inside the exam Google Drive folder.',
  },
];

function extractSlugFromInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const pathMatch = url.pathname.match(/\/exam\/([^/?#]+)/);
      if (pathMatch?.[1]) return decodeURIComponent(pathMatch[1]);
      const querySlug = url.searchParams.get('exam');
      if (querySlug) return querySlug.trim();
    }
  } catch {
    // Fall through to plain slug parsing
  }
  const cleanPath = trimmed.replace(/^\/?exam\//i, '').replace(/[?#].*$/, '').trim();
  return cleanPath;
}

export const HomePage: React.FC<HomePageProps> = ({
  isAdminSignedIn,
  adminEmail,
  onOpenAdmin,
  onOpenExamSlug,
}) => {
  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [activeTab, setActiveTab] = useState<'formats' | 'student'>('formats');
  const [selectedFormat, setSelectedFormat] = useState<FormatKey>('single_choice');
  const [examInput, setExamInput] = useState('');
  const [examInputError, setExamInputError] = useState<string | null>(null);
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

  const handleLaunchExam = (e: React.FormEvent) => {
    e.preventDefault();
    const slug = extractSlugFromInput(examInput);
    if (!slug) {
      setExamInputError('Enter an examination code or paste the shared exam link.');
      return;
    }
    setExamInputError(null);
    onOpenExamSlug(slug);
  };

  return (
    <div className="min-h-screen text-[#1d1d1f] flex flex-col">
      {/* Apple Frosted Glass Top Bar: strictly 3 zones */}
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
            <a
              href="#experience"
              onClick={() => setActiveTab('formats')}
              className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0"
            >
              Question Formats
            </a>
            <a
              href="#drive-sheets"
              className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0"
            >
              Drive &amp; Sheets
            </a>
            <a
              href="#experience"
              onClick={() => setActiveTab('student')}
              className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0"
            >
              Student Access
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs whitespace-nowrap shrink-0"
            >
              {isAdminSignedIn ? 'Open Dashboard' : 'Super Admin'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section: floating cards above the moving sculpted ribbon canvas */}
        <section className="mx-auto max-w-7xl px-6 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
            <div className="lg:col-span-6 apple-card-static p-8 sm:p-10 flex flex-col justify-between space-y-9">
              <div className="space-y-5">
                <p className="text-sm font-semibold text-[#0071e3]">
                  Examination Studio &amp; Zero-Login Testing
                </p>
                <h1
                  className="font-display font-bold text-[#1d1d1f] leading-[1.06]"
                  style={{
                    fontSize: 'clamp(2.2rem, 3.8vw, 3.35rem)',
                    textWrap: 'balance',
                  }}
                >
                  Create, archive, and evaluate exams with effortless clarity.
                </h1>
                <p className="text-base leading-relaxed text-[#6E6E73]">
                  One unified Super Admin studio to author multi-format and AI-generated question
                  papers, store papers and diagrams in Google Drive, publish zero-login student
                  links, and sync graded results to Google Sheets.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="apple-btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm shadow-[0_2px_10px_rgba(0,113,227,0.22)]"
                  >
                    {isAdminSignedIn ? 'Open Super Admin Studio' : 'Sign in as Super Admin'}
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
              <div className="grid grid-cols-3 gap-6 border-t border-black/[0.08] pt-6">
                <div>
                  <p className="text-xs font-medium text-[#86868B]">Open Exams</p>
                  <p className="mt-1 font-display text-3xl font-bold text-[#1d1d1f] tabular-nums">
                    {loadingOverview ? '—' : overview?.stats.openExamCount ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-[#86868B]">Total Papers</p>
                  <p className="mt-1 font-display text-3xl font-bold text-[#1d1d1f] tabular-nums">
                    {loadingOverview ? '—' : overview?.stats.totalExams ?? 0}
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
                    alt="Talent-IQ examination workspace and Google Drive archive"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F5F5F7] to-[#E8E8ED] p-8 text-center">
                    <FolderCheck className="h-12 w-12 text-[#0071e3] mb-3" />
                    <p className="font-display text-lg font-semibold text-[#1d1d1f]">
                      Talent-IQ Assessment Studio
                    </p>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-7 text-white">
                  <p className="text-xs font-medium text-white/80">
                    End-to-End Assessment Pipeline
                  </p>
                  <p className="mt-1 text-sm font-semibold tracking-tight">
                    Author paper · Archive to Google Drive · Share link · Sync Google Sheets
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
              Only the Super Admin signs in. Candidates open the shared link, enter their details,
              and complete the timed test directly in the browser.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="apple-card p-7 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[#0071e3]">01</span>
                <Sparkles className="h-4.5 w-4.5 text-[#86868B]" />
              </div>
              <h3 className="font-display text-lg font-semibold text-[#1d1d1f]">
                Author &amp; Generate
              </h3>
              <p className="text-xs leading-relaxed text-[#6E6E73]">
                Build single-choice, multiple-choice, true/false, short, descriptive, and image-based
                questions with marks, negative marks, explanations, or AI-assisted drafts.
              </p>
            </div>

            <div className="apple-card p-7 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[#0071e3]">02</span>
                <FolderCheck className="h-4.5 w-4.5 text-[#86868B]" />
              </div>
              <h3 className="font-display text-lg font-semibold text-[#1d1d1f]">
                Save to Google Drive
              </h3>
              <p className="text-xs leading-relaxed text-[#6E6E73]">
                Archives the complete question paper as a formatted Google Doc and structured JSON,
                stores uploaded question images, and initializes an exam spreadsheet.
              </p>
            </div>

            <div className="apple-card p-7 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[#0071e3]">03</span>
                <Link2 className="h-4.5 w-4.5 text-[#86868B]" />
              </div>
              <h3 className="font-display text-lg font-semibold text-[#1d1d1f]">
                Share Student Link
              </h3>
              <p className="text-xs leading-relaxed text-[#6E6E73]">
                Open or close examinations anytime. Students enter Name and Register Number without
                accounts, navigate via question palette, and auto-save responses.
              </p>
            </div>

            <div className="apple-card p-7 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[#0071e3]">04</span>
                <FileSpreadsheet className="h-4.5 w-4.5 text-[#86868B]" />
              </div>
              <h3 className="font-display text-lg font-semibold text-[#1d1d1f]">
                Evaluate &amp; Sync Sheets
              </h3>
              <p className="text-xs leading-relaxed text-[#6E6E73]">
                Objective items grade automatically; review descriptive answers manually, inspect
                question-wise timing, download CSV, and sync to Google Sheets.
              </p>
            </div>
          </div>
        </section>

        {/* Interactive Workspace Preview & Live Student Access directly over ribbon canvas */}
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
                      : 'text-[#6E6E73] hover:text-[#1d1d1f] font-medium'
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
                      : 'text-[#6E6E73] hover:text-[#1d1d1f] font-medium'
                  }`}
                >
                  Student Exam Access ({overview?.stats.openExamCount ?? 0})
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
                {/* Direct Exam Link / Code Launch */}
                <div className="lg:col-span-5 apple-card-static p-7 space-y-5">
                  <div className="space-y-1.5">
                    <h3 className="font-display text-xl font-semibold text-[#1d1d1f]">
                      Open Exam by Link or Code
                    </h3>
                    <p className="text-xs leading-relaxed text-[#6E6E73]">
                      Paste the unique link shared by your instructor or enter the exam slug directly.
                      No student account is required.
                    </p>
                  </div>

                  <form onSubmit={handleLaunchExam} className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="exam-slug-input"
                        className="block text-xs font-semibold text-[#1d1d1f] mb-1.5"
                      >
                        Examination Link or Code
                      </label>
                      <input
                        id="exam-slug-input"
                        type="text"
                        value={examInput}
                        onChange={(e) => {
                          setExamInput(e.target.value);
                          setExamInputError(null);
                        }}
                        placeholder="e.g. os-f0e24f or https://.../exam/os-f0e24f"
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-4 py-2.5 text-sm text-[#1d1d1f] focus:border-[#0071e3] focus:outline-none focus:ring-4 focus:ring-[#0071e3]/15"
                      />
                    </div>
                    {examInputError && (
                      <p className="text-xs text-[#D70015]">{examInputError}</p>
                    )}
                    <button
                      type="submit"
                      className="apple-btn-primary w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm"
                    >
                      Proceed to Student Portal
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                </div>

                {/* Currently Open Exams Directory */}
                <div className="lg:col-span-7 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-semibold text-[#1d1d1f]">
                      Currently Open Examinations
                    </h3>
                    <span className="text-xs text-[#86868B] tabular-nums">
                      {overview?.openExams.length ?? 0} available
                    </span>
                  </div>

                  {loadingOverview ? (
                    <div className="apple-card-static p-8 flex items-center justify-center gap-2 text-xs text-[#6E6E73]">
                      <Loader2 className="h-4 w-4 animate-spin text-[#0071e3]" />
                      Checking open examinations...
                    </div>
                  ) : overview && overview.openExams.length > 0 ? (
                    <div className="space-y-3">
                      {overview.openExams.map((ex) => (
                        <div
                          key={ex.id}
                          className="apple-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="space-y-1">
                            <p className="text-xs font-semibold text-[#0071e3]">{ex.subject}</p>
                            <h4 className="font-display text-base font-bold text-[#1d1d1f]">
                              {ex.title}
                            </h4>
                            <p className="text-xs text-[#6E6E73] tabular-nums">
                              {ex.questionCount} questions · {ex.totalMarks} marks · {ex.durationMinutes} min · Code:{' '}
                              <span className="font-mono text-[#1d1d1f]">{ex.slug}</span>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onOpenExamSlug(ex.slug)}
                            className="apple-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs shrink-0"
                          >
                            Start Exam
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="apple-card-static p-10 text-center space-y-2">
                      <Clock className="h-6 w-6 text-[#86868B] mx-auto" />
                      <p className="text-sm font-semibold text-[#1d1d1f]">
                        No examinations are currently open
                      </p>
                      <p className="text-xs text-[#6E6E73] max-w-md mx-auto">
                        When the Super Admin opens an examination, it appears here automatically—or
                        you can paste a direct exam link on the left.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Google Workspace & Candidate Portal Split: two floating cards over ribbon canvas */}
        <section id="drive-sheets" className="mx-auto max-w-7xl px-6 py-16 lg:py-22">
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
                    <Link2 className="h-10 w-10 text-[#0071e3] mb-2" />
                    <p className="font-display text-base font-semibold text-[#1d1d1f]">
                      Zero-Login Student Examination Portal
                    </p>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-6 text-white">
                  <p className="text-xs font-medium text-white/80">
                    Zero-Login Student Testing
                  </p>
                  <p className="mt-1 text-sm font-semibold tracking-tight">
                    Open shared link, enter register number, and attend without an account.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 apple-card-static p-8 sm:p-10 flex flex-col justify-between space-y-7">
              <div className="space-y-3">
                <p className="text-sm font-semibold text-[#0071e3]">
                  Google Workspace &amp; Candidate Portal
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#1d1d1f]">
                  Owned directly in your Google Drive and Sheets.
                </h2>
                <p className="text-base leading-relaxed text-[#6E6E73]">
                  Every examination creates its own organized folder in the Super Admin&apos;s Google
                  Drive containing the question paper document, structured JSON archive, uploaded
                  question images, and a dedicated Google Spreadsheet.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-black/[0.08] pt-6 text-xs">
                <div className="space-y-1">
                  <p className="font-semibold text-sm text-[#1d1d1f]">Zero-Login Attendance</p>
                  <p className="leading-relaxed text-[#6E6E73]">
                    Candidates only provide Full Name and Register Number before starting the timed
                    session.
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
                  <p className="font-semibold text-sm text-[#1d1d1f]">Per-Exam Google Sheet</p>
                  <p className="leading-relaxed text-[#6E6E73]">
                    Records student answers, correct keys, marks obtained, start/submit timestamps,
                    and percentages.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-sm text-[#1d1d1f]">Results Dashboard &amp; CSV</p>
                  <p className="leading-relaxed text-[#6E6E73]">
                    Inspect score distributions, manually grade descriptive responses, and export CSV
                    summaries.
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
            <span>Online Examination &amp; Assessment Platform</span>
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
