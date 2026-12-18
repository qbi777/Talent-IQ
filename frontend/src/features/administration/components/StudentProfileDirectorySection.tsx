import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  BarChart3,
  CheckCircle2,
  Compass,
  Flame,
  GraduationCap,
  HeartPulse,
  Search,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { AdminExamSummary } from '../../../services/api';
import { isSubmissionCountedAsOfficial } from '../../../services/evaluationEngine';
import type { LogbookEntry, Submission } from '../../../types';
import {
  buildStudentIntelligenceReport,
  computeGrade,
  resolveEffectivePct,
  round1,
  type DashboardStudentProfile,
} from '../../analytics/engines/studentIntelligenceEngine';
import {
  AcademicJourneyTimeline,
  PerformanceDNARadar,
  type JourneyPoint,
} from '../../analytics/visuals/StudentIntelVisuals';

export interface StudentProfileDirectorySectionProps {
  exams: AdminExamSummary[];
  allSubmissions: Submission[];
  logbookEntries: LogbookEntry[];
  studentProfiles: DashboardStudentProfile[];
  selectedStudentKey: string | null;
  onSelectStudent: (key: string) => void;
  onOpenResults: (examId: string) => void;
  onOpenDeepAnalytics: (student: DashboardStudentProfile) => void;
}

type DirectoryFilter = 'all' | 'attended' | 'top' | 'at_risk';
type DirectorySort = 'score_desc' | 'attended_desc' | 'name_asc';

function getInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const StudentProfileDirectorySection: React.FC<StudentProfileDirectorySectionProps> = ({
  exams,
  allSubmissions,
  logbookEntries,
  studentProfiles,
  selectedStudentKey,
  onSelectStudent,
  onOpenResults,
  onOpenDeepAnalytics,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [standingFilter, setStandingFilter] = useState<DirectoryFilter>('all');
  const [sortBy, setSortBy] = useState<DirectorySort>('attended_desc');

  // Filter + Sort student directory
  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = studentProfiles.filter((stu) => {
      if (standingFilter === 'attended' && stu.attendedCount === 0) return false;
      if (standingFilter === 'top' && (stu.averagePct === null || stu.averagePct < 75)) return false;
      if (
        standingFilter === 'at_risk' &&
        (stu.averagePct === null || stu.averagePct >= 40)
      ) {
        return false;
      }

      if (!q) return true;
      return (
        stu.name.toLowerCase().includes(q) ||
        stu.registerNumber.toLowerCase().includes(q) ||
        stu.email.toLowerCase().includes(q) ||
        stu.department.toLowerCase().includes(q)
      );
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'score_desc') {
        const sa = a.averagePct ?? -1;
        const sb = b.averagePct ?? -1;
        return sb - sa || b.attendedCount - a.attendedCount || a.name.localeCompare(b.name);
      }
      if (sortBy === 'name_asc') {
        return a.name.localeCompare(b.name);
      }
      return (
        b.attendedCount - a.attendedCount ||
        (b.averagePct ?? -1) - (a.averagePct ?? -1) ||
        a.name.localeCompare(b.name)
      );
    });
  }, [studentProfiles, searchQuery, standingFilter, sortBy]);

  const activeStudent = useMemo(
    () =>
      studentProfiles.find((s) => s.key === selectedStudentKey) ||
      filteredStudents[0] ||
      studentProfiles[0] ||
      null,
    [studentProfiles, selectedStudentKey, filteredStudents]
  );

  // Compute class average per exam for peer comparisons
  const classAvgByExamId = useMemo(() => {
    const map = new Map<string, number>();
    for (const ex of exams) {
      const officialSubs = allSubmissions.filter(
        (s) => s.examId === ex.id && isSubmissionCountedAsOfficial(s, ex)
      );
      if (officialSubs.length > 0) {
        const avg =
          officialSubs.reduce((sum, s) => sum + resolveEffectivePct(s, ex), 0) /
          officialSubs.length;
        map.set(ex.id, round1(avg));
      }
    }
    return map;
  }, [exams, allSubmissions]);

  // Build deep intelligence report for selected student
  const report = useMemo(() => {
    if (!activeStudent) return null;
    return buildStudentIntelligenceReport({
      student: activeStudent,
      exams,
      allSubmissions,
      logbookEntries,
    });
  }, [activeStudent, exams, allSubmissions, logbookEntries]);

  // Build chronological trajectory points for the selected student
  const journeyPoints = useMemo<JourneyPoint[]>(() => {
    if (!activeStudent) return [];
    return [...activeStudent.testRecords]
      .filter((r) => r.percentage !== null)
      .sort((a, b) => a.examDate.localeCompare(b.examDate))
      .map((r) => ({
        id: r.examId,
        label: r.testCode !== '—' ? r.testCode : r.examTitle,
        date: r.examDate,
        marksPct: r.percentage ?? 0,
        classAvgPct: classAvgByExamId.get(r.examId),
        rank: r.rank,
        totalCandidates: r.totalCandidates,
      }));
  }, [activeStudent, classAvgByExamId]);

  const directoryCounts = useMemo(
    () => ({
      all: studentProfiles.length,
      attended: studentProfiles.filter((s) => s.attendedCount > 0).length,
      top: studentProfiles.filter((s) => s.averagePct !== null && s.averagePct >= 75).length,
      at_risk: studentProfiles.filter((s) => s.averagePct !== null && s.averagePct < 40).length,
    }),
    [studentProfiles]
  );

  const sortedTopics = useMemo(() => {
    if (!activeStudent) return [];
    return [...activeStudent.topicPerformance].sort(
      (a, b) => b.accuracyPct - a.accuracyPct || b.attempts - a.attempts
    );
  }, [activeStudent]);

  const latestAttendedExamId = useMemo(() => {
    if (!activeStudent) return null;
    const attended = [...activeStudent.testRecords]
      .filter((r) => r.marksObtained !== null)
      .sort((a, b) => b.examDate.localeCompare(a.examDate));
    return attended[0]?.examId || null;
  }, [activeStudent]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[312px_minmax(0,1fr)] gap-5 items-start">
      {/* LEFT RAIL: Student Directory */}
      <aside className="apple-card-static p-4 space-y-3.5 lg:sticky lg:top-20">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[#1D1D1F]">
              Student Directory
            </h2>
            <p className="text-[11px] text-[#6E6E73] tabular-nums">
              {directoryCounts.attended} active of {studentProfiles.length} total candidates
            </p>
          </div>
          <span className="font-mono text-xs font-bold text-[#0071E3] tabular-nums">
            {filteredStudents.length}
          </span>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, register ID, or email..."
            className="w-full rounded-xl border border-black/[0.1] bg-white pl-9 pr-3 py-2 text-xs text-[#1D1D1F] placeholder:text-[#86868B] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
          />
        </div>

        {/* Standing Filters & Sort */}
        <div className="space-y-2">
          <div className="grid grid-cols-4 rounded-xl bg-black/[0.05] p-1 gap-0.5 text-[11px]">
            {(
              [
                { id: 'all', label: `All (${directoryCounts.all})` },
                { id: 'attended', label: `Active (${directoryCounts.attended})` },
                { id: 'top', label: `Top (${directoryCounts.top})` },
                { id: 'at_risk', label: `Risk (${directoryCounts.at_risk})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStandingFilter(f.id)}
                className={`rounded-lg py-1 px-1 transition-all truncate cursor-pointer ${
                  standingFilter === f.id
                    ? 'bg-white text-[#1D1D1F] font-semibold shadow-sm'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F] font-medium'
                }`}
                title={f.label}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E6E73]">
            <span>Sort directory</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as DirectorySort)}
              aria-label="Sort student directory"
              className="rounded-lg border border-black/[0.09] bg-white px-2 py-1 text-[11px] font-medium text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
            >
              <option value="attended_desc">Tests Attended</option>
              <option value="score_desc">Highest Average</option>
              <option value="name_asc">Name (A–Z)</option>
            </select>
          </div>
        </div>

        {/* Directory List */}
        {filteredStudents.length === 0 ? (
          <div className="py-10 text-center space-y-1.5">
            <p className="text-xs font-semibold text-[#1D1D1F]">No matching students</p>
            <p className="text-[11px] text-[#6E6E73]">
              Try clearing your search or switching back to All.
            </p>
          </div>
        ) : (
          <div className="max-h-[600px] overflow-y-auto divide-y divide-black/[0.06] pr-0.5">
            {filteredStudents.map((stu) => {
              const isSelected = activeStudent?.key === stu.key;
              const avg = stu.averagePct;
              const avgTone = isSelected
                ? 'text-white'
                : avg === null
                  ? 'text-[#86868B]'
                  : avg >= 75
                    ? 'text-[#1E6F31]'
                    : avg >= 40
                      ? 'text-[#0071E3]'
                      : 'text-[#D70015]';

              return (
                <button
                  key={stu.key}
                  type="button"
                  onClick={() => onSelectStudent(stu.key)}
                  className={`w-full text-left px-2.5 py-2.5 transition-colors flex items-center gap-2.5 cursor-pointer ${
                    isSelected
                      ? 'rounded-xl bg-[#0071E3] text-white my-0.5 shadow-sm'
                      : 'hover:bg-black/[0.03] rounded-lg'
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display text-[11px] font-bold ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-[#0071E3]/10 text-[#0071E3]'
                    }`}
                  >
                    {getInitials(stu.name)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs font-semibold truncate ${
                        isSelected ? 'text-white' : 'text-[#1D1D1F]'
                      }`}
                    >
                      {stu.name}
                    </p>
                    <p
                      className={`font-mono text-[10.5px] truncate ${
                        isSelected ? 'text-white/80' : 'text-[#6E6E73]'
                      }`}
                    >
                      {stu.registerNumber}
                      {stu.email ? ` · ${stu.email}` : ''}
                    </p>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <span className={`block font-mono text-xs font-bold ${avgTone}`}>
                      {avg !== null ? `${avg}%` : '—'}
                    </span>
                    <span
                      className={`block font-mono text-[10px] ${
                        isSelected ? 'text-white/80' : 'text-[#86868B]'
                      }`}
                    >
                      {stu.attendedCount}/{stu.eligibleCount} tests
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </aside>

      {/* RIGHT CANVAS: Comprehensive Student Profile Analysis */}
      <div className="min-w-0 space-y-5">
        {!activeStudent || !report ? (
          <div className="apple-card-static px-6 py-16 text-center space-y-2">
            <GraduationCap className="h-8 w-8 text-[#0071E3] mx-auto" />
            <h3 className="font-display text-lg font-bold text-[#1D1D1F]">
              Select a Student Profile
            </h3>
            <p className="text-xs text-[#6E6E73] max-w-md mx-auto">
              Choose any candidate from the directory on the left to inspect their performance DNA,
              score trajectory against class averages, topic mastery, stress resilience, and
              session-by-session ranks.
            </p>
          </div>
        ) : (
          <>
            {/* 1. HERO PROFILE HEADER & 5-METRIC HAIRLINE KPI STRIP */}
            <section className="apple-card-static p-5 sm:p-6 space-y-5">
              <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0071E3] via-[#1967D2] to-[#248A3D] font-display text-xl font-bold text-white shadow-sm">
                    {getInitials(activeStudent.name)}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-[#0071E3]">Student Profile</span>
                      <span aria-hidden="true" className="text-[#86868B]">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1E6F31]">
                        <Compass className="h-3.5 w-3.5" />
                        {report.personalityTitle}
                      </span>
                    </div>

                    <h2 className="font-display text-2xl font-bold text-[#1D1D1F] tracking-tight">
                      {activeStudent.name}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#6E6E73] font-mono">
                      <span>ID: {activeStudent.registerNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeStudent.email || 'No email'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans">{activeStudent.department}</span>
                      {activeStudent.phoneNumber && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{activeStudent.phoneNumber}</span>
                        </>
                      )}
                    </div>

                    <p className="text-xs text-[#475569] leading-relaxed pt-0.5 max-w-2xl">
                      {report.personalitySummary}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {latestAttendedExamId && (
                    <button
                      type="button"
                      onClick={() => onOpenResults(latestAttendedExamId)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.1] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <BarChart3 className="h-3.5 w-3.5 text-[#0071E3]" />
                      Latest Exam Script
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenDeepAnalytics(activeStudent)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
                  >
                    Deep Intel Dashboard
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* 5-Column Hairline KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 lg:divide-x divide-black/[0.06] border-t border-black/[0.06] pt-4">
                <div className="py-1.5 pr-4 space-y-0.5">
                  <span className="block text-[11px] font-medium text-[#6E6E73]">
                    Performance Index
                  </span>
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="font-display text-xl font-bold text-[#1D1D1F]">
                      {report.performanceIndex}
                      <span className="text-xs font-normal text-[#6E6E73]">/100</span>
                    </span>
                    <span
                      className={`font-mono text-[11px] font-semibold ${
                        report.indexDelta >= 0 ? 'text-[#248A3D]' : 'text-[#D70015]'
                      }`}
                    >
                      {report.indexDelta >= 0 ? '+' : ''}
                      {report.indexDelta} vs cohort
                    </span>
                  </div>
                </div>

                <div className="py-1.5 lg:px-4 pr-4 space-y-0.5">
                  <span className="block text-[11px] font-medium text-[#6E6E73]">
                    Overall Average
                  </span>
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="font-display text-xl font-bold text-[#0071E3]">
                      {activeStudent.averagePct !== null ? `${activeStudent.averagePct}%` : '—'}
                    </span>
                    {activeStudent.averagePct !== null && (
                      <span className="text-[11px] font-medium text-[#6E6E73]">
                        Grade {computeGrade(report.meanPct)} · Best {report.bestPct}%
                      </span>
                    )}
                  </div>
                </div>

                <div className="py-1.5 lg:px-4 pr-4 space-y-0.5">
                  <span className="block text-[11px] font-medium text-[#6E6E73]">
                    Test Attendance
                  </span>
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="font-display text-xl font-bold text-[#1D1D1F]">
                      {activeStudent.attendedCount}
                      <span className="text-xs font-normal text-[#6E6E73]">
                        /{activeStudent.eligibleCount}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B25000]">
                      <Flame className="h-3 w-3 text-[#FBBC05]" />
                      {report.passStreak} streak · {activeStudent.notAppearedCount} missed
                    </span>
                  </div>
                </div>

                <div className="py-1.5 lg:px-4 pr-4 space-y-0.5">
                  <span className="block text-[11px] font-medium text-[#6E6E73]">
                    Accuracy &amp; Pacing
                  </span>
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="font-display text-xl font-bold text-[#248A3D]">
                      {report.accuracyPct}%
                    </span>
                    <span className="font-mono text-[11px] text-[#6E6E73]">
                      {report.avgSpeedSecPerQuestion > 0
                        ? `${report.avgSpeedSecPerQuestion}s / Q`
                        : `${report.avgDurationMin}m avg`}
                    </span>
                  </div>
                </div>

                <div className="py-1.5 lg:pl-4 space-y-0.5 col-span-2 sm:col-span-1">
                  <span className="block text-[11px] font-medium text-[#6E6E73]">
                    Composure Tier
                  </span>
                  <div className="space-y-0.5 tabular-nums">
                    <span className="block text-sm font-bold text-[#1D1D1F] truncate">
                      {report.stressProfile.managementTier}
                    </span>
                    <span
                      className={`block font-mono text-[11px] font-semibold ${
                        report.stressProfile.stressTone === 'positive'
                          ? 'text-[#1E6F31]'
                          : report.stressProfile.stressTone === 'info'
                            ? 'text-[#0071E3]'
                            : report.stressProfile.stressTone === 'warning'
                              ? 'text-[#B25000]'
                              : 'text-[#D70015]'
                      }`}
                    >
                      Stress {report.stressProfile.stressLevelScore}/100 ·{' '}
                      {report.stressProfile.stressBand}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* 2. SCORE TRAJECTORY & 6-AXIS PERFORMANCE DNA */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
              <section className="xl:col-span-7 apple-card-static p-5 flex flex-col justify-between space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#1D1D1F]">
                      Score Trajectory vs. Class Average
                    </h3>
                    <p className="text-xs text-[#6E6E73]">
                      Chronological performance trend across graded sessions (click any node to
                      inspect results)
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs tabular-nums shrink-0">
                    <span className="text-[#6E6E73]">
                      Consistency:{' '}
                      <strong className="text-[#1D1D1F]">{report.consistencyLabel}</strong> (±
                      {report.stdDev}%)
                    </span>
                    {journeyPoints.length >= 2 && (
                      <span
                        className={`inline-flex items-center gap-1 font-mono font-bold ${
                          report.improvementDelta >= 0 ? 'text-[#248A3D]' : 'text-[#D70015]'
                        }`}
                      >
                        {report.improvementDelta >= 0 ? (
                          <TrendingUp className="h-3.5 w-3.5" />
                        ) : (
                          <TrendingDown className="h-3.5 w-3.5" />
                        )}
                        {report.improvementDelta >= 0 ? '+' : ''}
                        {report.improvementDelta}%
                      </span>
                    )}
                  </div>
                </div>

                <AcademicJourneyTimeline
                  points={journeyPoints}
                  onSelectPoint={(pt) => onOpenResults(pt.id)}
                />
              </section>

              <section className="xl:col-span-5 apple-card-static p-5 space-y-3">
                <div>
                  <h3 className="font-display text-base font-bold text-[#1D1D1F]">
                    Performance DNA vs. Cohort
                  </h3>
                  <p className="text-xs text-[#6E6E73]">
                    6-dimension cognitive profile overlaid against cohort benchmark
                  </p>
                </div>
                <PerformanceDNARadar
                  dna={report.dna}
                  benchmark={report.cohortDnaBenchmark}
                  primaryLabel={activeStudent.name.split(' ')[0] || 'Student'}
                />
              </section>
            </div>

            {/* 3. TOPIC MASTERY + ANSWER BEHAVIOUR & STRESS PROFILE */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Left: Question Type / Topic Mastery */}
              <section className="lg:col-span-7 apple-card-static p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#1D1D1F] flex items-center gap-2">
                      <Target className="h-4 w-4 text-[#0071E3]" />
                      Topic &amp; Question Type Mastery
                    </h3>
                    <p className="text-xs text-[#6E6E73]">
                      Verified accuracy ranked from strongest competency to focus area
                    </p>
                  </div>
                  {sortedTopics.length > 0 && (
                    <span className="font-mono text-xs text-[#6E6E73] tabular-nums">
                      {sortedTopics.length} topic(s)
                    </span>
                  )}
                </div>

                {sortedTopics.length === 0 ? (
                  <p className="text-xs text-[#6E6E73] py-6">
                    Topic accuracy populates automatically once question responses are graded.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {sortedTopics.map((tp) => {
                      const barColor =
                        tp.accuracyPct >= 80
                          ? 'bg-[#248A3D]'
                          : tp.accuracyPct >= 60
                            ? 'bg-[#0071E3]'
                            : tp.accuracyPct >= 40
                              ? 'bg-[#B06000]'
                              : 'bg-[#D70015]';
                      const textTone =
                        tp.accuracyPct >= 80
                          ? 'text-[#1E6F31]'
                          : tp.accuracyPct >= 60
                            ? 'text-[#0071E3]'
                            : tp.accuracyPct >= 40
                              ? 'text-[#B25000]'
                              : 'text-[#D70015]';
                      return (
                        <div key={tp.topic} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#1D1D1F] truncate">
                              {tp.topic}
                            </span>
                            <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                              <span className="text-[#6E6E73]">
                                {tp.correct}/{tp.attempts} correct
                              </span>
                              <span className={`font-bold ${textTone}`}>{tp.accuracyPct}%</span>
                            </div>
                          </div>
                          <div className="h-2 w-full rounded-full bg-black/[0.06] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${barColor}`}
                              style={{ width: `${Math.max(2, tp.accuracyPct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Right: Answer Behaviour + Stress Resilience Telemetry */}
              <section className="lg:col-span-5 apple-card-static p-5 space-y-4">
                <div className="border-b border-black/[0.06] pb-3">
                  <h3 className="font-display text-base font-bold text-[#1D1D1F] flex items-center gap-2">
                    <HeartPulse className="h-4 w-4 text-[#D70015]" />
                    Response Behaviour &amp; Stress Resilience
                  </h3>
                  <p className="text-xs text-[#6E6E73]">
                    Question accuracy breakdown and pacing stability under time pressure
                  </p>
                </div>

                {/* Stacked Response Distribution Bar */}
                {report.behaviourCounts.total > 0 ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-medium text-[#1D1D1F]">
                        Question Responses ({report.behaviourCounts.total})
                      </span>
                      <span className="font-mono text-[#6E6E73]">
                        {report.behaviourCounts.attempted} attempted ·{' '}
                        {report.behaviourCounts.skipped} skipped
                      </span>
                    </div>
                    <div className="flex h-3 w-full overflow-hidden rounded-full bg-black/[0.06]">
                      {report.behaviourCounts.correct > 0 && (
                        <div
                          className="bg-[#248A3D]"
                          style={{
                            width: `${
                              (report.behaviourCounts.correct / report.behaviourCounts.total) * 100
                            }%`,
                          }}
                          title={`Correct: ${report.behaviourCounts.correct}`}
                        />
                      )}
                      {report.behaviourCounts.partial > 0 && (
                        <div
                          className="bg-[#0071E3]"
                          style={{
                            width: `${
                              (report.behaviourCounts.partial / report.behaviourCounts.total) * 100
                            }%`,
                          }}
                          title={`Partial: ${report.behaviourCounts.partial}`}
                        />
                      )}
                      {report.behaviourCounts.incorrect > 0 && (
                        <div
                          className="bg-[#D70015]"
                          style={{
                            width: `${
                              (report.behaviourCounts.incorrect / report.behaviourCounts.total) *
                              100
                            }%`,
                          }}
                          title={`Incorrect: ${report.behaviourCounts.incorrect}`}
                        />
                      )}
                      {report.behaviourCounts.skipped > 0 && (
                        <div
                          className="bg-[#CBD5E1]"
                          style={{
                            width: `${
                              (report.behaviourCounts.skipped / report.behaviourCounts.total) * 100
                            }%`,
                          }}
                          title={`Skipped: ${report.behaviourCounts.skipped}`}
                        />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#6E6E73] tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#248A3D]" />
                        Correct: <strong className="text-[#1D1D1F]">{report.behaviourCounts.correct}</strong>
                      </span>
                      {report.behaviourCounts.partial > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-[#0071E3]" />
                          Partial: <strong className="text-[#1D1D1F]">{report.behaviourCounts.partial}</strong>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#D70015]" />
                        Incorrect: <strong className="text-[#1D1D1F]">{report.behaviourCounts.incorrect}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#CBD5E1]" />
                        Skipped: <strong className="text-[#1D1D1F]">{report.behaviourCounts.skipped}</strong>
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#6E6E73]">
                    No question-level response telemetry recorded yet.
                  </p>
                )}

                {/* Stress & Composure Metrics */}
                <div className="grid grid-cols-2 divide-x divide-black/[0.06] border-t border-black/[0.06] pt-3 text-xs tabular-nums">
                  <div className="pr-3 space-y-0.5">
                    <span className="block text-[11px] text-[#6E6E73]">Management Ability</span>
                    <span className="font-mono text-base font-bold text-[#0071E3]">
                      {report.stressProfile.managementAbilityScore}/100
                    </span>
                    <span className="block text-[11px] text-[#6E6E73]">
                      Pacing stability: {report.stressProfile.pacingStabilityScore}%
                    </span>
                  </div>
                  <div className="pl-3 space-y-0.5">
                    <span className="block text-[11px] text-[#6E6E73]">Post-Error Recovery</span>
                    <span className="font-mono text-base font-bold text-[#1E6F31]">
                      {report.stressProfile.errorRecoveryRate}%
                    </span>
                    <span className="block text-[11px] text-[#6E6E73]">
                      {report.stressProfile.avgTransitionSwingSec > 0
                        ? `±${report.stressProfile.avgTransitionSwingSec}s avg swing`
                        : `${report.stressProfile.panicRushErrorCount} rush error(s)`}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-[#475569] border-t border-black/[0.06] pt-3 leading-relaxed">
                  <ShieldCheck className="inline h-3.5 w-3.5 text-[#248A3D] mr-1.5 -mt-0.5" />
                  {report.stressProfile.coachingTip}
                </p>
              </section>
            </div>

            {/* 4. CORE STRENGTHS, DISTINCTIONS & ACTION PLAN */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
              <section className="apple-card-static p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] pb-2.5">
                  <h3 className="font-display text-sm font-bold text-[#1D1D1F] flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#248A3D]" />
                    Core Strengths &amp; Distinctions
                  </h3>
                  {report.awards.length > 0 && (
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#0071E3] tabular-nums">
                      <Award className="h-3.5 w-3.5" />
                      {report.awards.length} award(s)
                    </span>
                  )}
                </div>

                <ul className="space-y-1.5 text-xs text-[#334155]">
                  {report.strengths.map((st, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-[#248A3D] font-bold">•</span>
                      <span className="leading-relaxed">{st}</span>
                    </li>
                  ))}
                  {report.learningBehaviour.map((lb, idx) => (
                    <li key={`lb-${idx}`} className="flex items-start gap-2 text-[#6E6E73]">
                      <span className="text-[#0071E3] font-bold">›</span>
                      <span className="leading-relaxed">{lb}</span>
                    </li>
                  ))}
                </ul>

                {report.awards.length > 0 && (
                  <div className="border-t border-black/[0.06] pt-3 space-y-2">
                    <span className="block text-[11px] font-semibold text-[#6E6E73]">
                      Verified Distinctions
                    </span>
                    <div className="divide-y divide-black/[0.06]">
                      {report.awards.slice(0, 4).map((aw) => (
                        <div
                          key={aw.id}
                          className="py-1.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-[#1D1D1F]">{aw.title}</span>
                            <span className="block text-[11px] text-[#6E6E73] truncate">
                              {aw.reason}
                            </span>
                          </div>
                          <span
                            className={`font-mono text-[11px] font-bold shrink-0 ${
                              aw.tier === 'Gold'
                                ? 'text-[#B25000]'
                                : aw.tier === 'Silver'
                                  ? 'text-[#475569]'
                                  : 'text-[#8C4A19]'
                            }`}
                          >
                            {aw.tier} · {aw.metricBadge}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <section className="apple-card-static p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] pb-2.5">
                  <h3 className="font-display text-sm font-bold text-[#1D1D1F] flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-[#B25000]" />
                    Improvement Gaps &amp; Action Plan
                  </h3>
                  <span className="font-mono text-xs text-[#6E6E73] tabular-nums">
                    {report.gaps.length} flagged
                  </span>
                </div>

                {report.gaps.length === 0 ? (
                  <p className="text-xs text-[#1E6F31] py-1">
                    No critical academic gaps detected across current evaluation metrics.
                  </p>
                ) : (
                  <div className="divide-y divide-black/[0.06]">
                    {report.gaps.map((g) => (
                      <div key={g.id} className="py-2 first:pt-0 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#1D1D1F]">{g.title}</span>
                          <span
                            className={`font-mono text-[11px] font-bold tabular-nums shrink-0 ${
                              g.severity === 'high' ? 'text-[#D70015]' : 'text-[#B25000]'
                            }`}
                          >
                            {g.actualLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#475569] leading-relaxed">
                          {g.recommendation}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {report.actionPlan.length > 0 && (
                  <div className="border-t border-black/[0.06] pt-3 space-y-1.5">
                    <span className="block text-[11px] font-semibold text-[#0071E3]">
                      Recommended Next Steps
                    </span>
                    <ol className="space-y-1 text-xs text-[#334155] list-decimal list-inside">
                      {report.actionPlan.map((step, i) => (
                        <li key={i} className="leading-relaxed">
                          {step}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </section>
            </div>

            {/* 5. TEST ATTENDANCE, COHORT DELTA & RANK TRANSCRIPT */}
            <section className="apple-card-static p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-3">
                <div>
                  <h3 className="font-display text-base font-bold text-[#1D1D1F]">
                    Examination Attendance, Cohort Delta &amp; Rank Breakdown
                  </h3>
                  <p className="text-xs text-[#6E6E73]">
                    Full assessment history compared against exam averages and ranked standings
                  </p>
                </div>
                <span className="font-mono text-xs text-[#6E6E73] tabular-nums">
                  {activeStudent.attendedCount} attended · {activeStudent.eligibleCount} eligible
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-black/[0.08] text-[#6E6E73]">
                      <th className="py-2.5 pr-4 font-medium">Test Code</th>
                      <th className="py-2.5 pr-4 font-medium">Examination</th>
                      <th className="py-2.5 pr-4 font-medium">Status</th>
                      <th className="py-2.5 pr-4 font-medium text-right">Score</th>
                      <th className="py-2.5 pr-4 font-medium text-right">Vs. Class Avg</th>
                      <th className="py-2.5 pr-4 font-medium text-right">Rank</th>
                      <th className="py-2.5 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06]">
                    {activeStudent.testRecords.map((rec) => {
                      const classAvg = classAvgByExamId.get(rec.examId);
                      const delta =
                        rec.percentage !== null && classAvg !== undefined
                          ? round1(rec.percentage - classAvg)
                          : null;

                      return (
                        <tr key={rec.examId} className="hover:bg-black/[0.02] transition-colors">
                          <td className="py-3 pr-4 font-mono text-[11px] font-semibold text-[#0071E3] whitespace-nowrap">
                            {rec.testCode}
                          </td>
                          <td className="py-3 pr-4">
                            <span className="block font-semibold text-[#1D1D1F]">
                              {rec.examTitle}
                            </span>
                            <span className="block font-mono text-[10.5px] text-[#86868B] tabular-nums">
                              {rec.examDate}
                            </span>
                          </td>
                          <td className="py-3 pr-4 whitespace-nowrap">
                            <span
                              className={`font-semibold ${
                                rec.status === 'Confirmed' || rec.status === 'Attended'
                                  ? 'text-[#248A3D]'
                                  : rec.status === 'Pending Sync'
                                    ? 'text-[#B25000]'
                                    : rec.status === 'In Progress'
                                      ? 'text-[#0071E3]'
                                      : 'text-[#86868B]'
                              }`}
                            >
                              {rec.status}
                            </span>
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {rec.marksObtained !== null ? (
                              <span>
                                <strong className="text-[#1D1D1F]">
                                  {rec.marksObtained} / {rec.maxMarks}
                                </strong>{' '}
                                <span className="text-[#6E6E73]">({rec.percentage}%)</span>
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {delta !== null ? (
                              <span
                                className={`font-semibold ${
                                  delta >= 0 ? 'text-[#248A3D]' : 'text-[#D70015]'
                                }`}
                              >
                                {delta >= 0 ? '+' : ''}
                                {delta}%{' '}
                                <span className="text-[10.5px] font-normal text-[#86868B]">
                                  (avg {classAvg}%)
                                </span>
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {rec.rank ? (
                              <span
                                className={`font-bold ${
                                  rec.rank <= 3 ? 'text-[#B25000]' : 'text-[#1D1D1F]'
                                }`}
                              >
                                #{rec.rank}{' '}
                                <span className="font-normal text-[#86868B]">
                                  / {rec.totalCandidates}
                                </span>
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-3 text-right whitespace-nowrap">
                            {rec.marksObtained !== null ? (
                              <button
                                type="button"
                                onClick={() => onOpenResults(rec.examId)}
                                className="rounded-lg border border-black/[0.1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0071E3] hover:bg-[#F5F5F7] transition-colors cursor-pointer"
                              >
                                View Results
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#86868B]">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
};
