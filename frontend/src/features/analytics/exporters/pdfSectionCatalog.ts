export type PdfReportLevel = 'overall' | 'student' | 'session';

export type PdfSectionCategory = 'overview' | 'kpis' | 'insights' | 'charts' | 'tables';

export interface PdfPortionDefinition {
  id: string;
  label: string;
  description: string;
  chartKey?: string;
}

export interface PdfSectionDefinition {
  id: string;
  title: string;
  description: string;
  category: PdfSectionCategory;
  /** Chart keys captured directly if this single-block section has no sub-portions */
  chartKeys?: string[];
  /** Individual removable sub-portions (e.g. charts or sub-blocks) inside this section */
  portions?: PdfPortionDefinition[];
}

export const PDF_SECTIONS_BY_LEVEL: Record<PdfReportLevel, PdfSectionDefinition[]> = {
  overall: [
    {
      id: 'overall_hero',
      title: 'Institutional Academic Intelligence Gauge',
      description: 'Composite intelligence score dial with accuracy, speed, consistency, and improvement bars.',
      category: 'overview',
      chartKeys: ['overall-hero-gauge'],
    },
    {
      id: 'overall_kpis',
      title: 'Executive KPI Summary Cards',
      description: '6 headline metrics covering candidates, exams, pass rate, mean score, peak, and support count.',
      category: 'kpis',
    },
    {
      id: 'overall_insights',
      title: 'Cohort Intelligence Insights Feed',
      description: 'Automated narrative insights highlighting trends, strengths, and risk signals.',
      category: 'insights',
    },
    {
      id: 'overall_distribution',
      title: 'Distribution & Outcome Overview',
      description: 'Visual summary of pass/fail splits, letter grades, and score brackets.',
      category: 'charts',
      portions: [
        {
          id: 'overall-pass-donut',
          label: '3D Pass / Fail Outcome',
          description: 'Cohort pass vs fail percentage donut chart',
          chartKey: 'overall-pass-donut',
        },
        {
          id: 'overall-grade-3d',
          label: '3D Grade Distribution',
          description: 'A+ down to F grade columns',
          chartKey: 'overall-grade-3d',
        },
        {
          id: 'overall-histogram-3d',
          label: '3D Marks Histogram',
          description: 'Score bracket spread across attempts',
          chartKey: 'overall-histogram-3d',
        },
      ],
    },
    {
      id: 'overall_trends',
      title: 'Chronological Trend & Forecast',
      description: 'Session-to-session progression, trajectory forecast, and subject comparison visuals.',
      category: 'charts',
      portions: [
        {
          id: 'overall-snake',
          label: 'Serpentine Examination Trend',
          description: 'Chronological class averages flow',
          chartKey: 'overall-snake',
        },
        {
          id: 'overall-forecast',
          label: 'Cohort Trajectory & Forecast',
          description: 'Projected score confidence interval',
          chartKey: 'overall-forecast',
        },
        {
          id: 'overall-subject-3d',
          label: 'Subject Mastery & Pass Rate (3D)',
          description: 'Subject-by-subject 3D comparison bars',
          chartKey: 'overall-subject-3d',
        },
      ],
    },
    {
      id: 'overall_diagnostics',
      title: 'Question & Response Diagnostics',
      description: 'Difficulty bubble map, answer behaviour Sankey flow, and pace vs precision quadrant.',
      category: 'charts',
      portions: [
        {
          id: 'overall-bubble',
          label: 'Cohort Question Intelligence Map',
          description: 'Marks weight vs accuracy tier bubbles',
          chartKey: 'overall-bubble',
        },
        {
          id: 'overall-sankey',
          label: 'Answer Behaviour Flow',
          description: 'Attempted vs skipped to accuracy states',
          chartKey: 'overall-sankey',
        },
        {
          id: 'overall-quadrant',
          label: 'Speed vs. Accuracy Quadrant',
          description: 'Pace and precision across timed scripts',
          chartKey: 'overall-quadrant',
        },
      ],
    },
    {
      id: 'overall_heatmap',
      title: 'Subject x Session Heatmap Matrix',
      description: 'Color-coded cohort score matrix across subjects and active examination sessions.',
      category: 'tables',
    },
    {
      id: 'overall_calendar',
      title: 'Examination Activity Calendar',
      description: 'Date-by-date color-coded examination average tiles.',
      category: 'overview',
    },
    {
      id: 'overall_toppers',
      title: 'Overall Toppers Profiles Leaderboard',
      description: 'Ranked leaderboard of top-performing students under active filters.',
      category: 'tables',
    },
    {
      id: 'overall_watchlist',
      title: 'Academic Support Watchlist',
      description: 'Students scoring below 60% or showing significant decline.',
      category: 'tables',
    },
    {
      id: 'overall_subject_summary',
      title: 'Subject Performance Summary',
      description: 'Mean score and pass rate breakdown table per subject.',
      category: 'tables',
    },
    {
      id: 'overall_stress',
      title: 'Cohort Stress Level & Management Analysis',
      description: 'Stress band, management tier, composure %, and error recovery table.',
      category: 'tables',
    },
  ],
  student: [
    {
      id: 'student_profile_kpis',
      title: 'Candidate Profile & 6 Performance KPIs',
      description: 'Learner persona headline paired with attendance, mean, best score, streak, and stress KPIs.',
      category: 'kpis',
    },
    {
      id: 'student_hero',
      title: 'Personal Performance Intelligence Gauge',
      description: 'Individual composite index dial with accuracy, speed, consistency, and improvement bars.',
      category: 'overview',
      chartKeys: ['student-hero-gauge'],
    },
    {
      id: 'student_dna_constellation',
      title: 'Cognitive Skill DNA & Topic Constellation',
      description: '6-axis student DNA radar and subject/topic mastery constellation.',
      category: 'charts',
      portions: [
        {
          id: 'student-dna-radar',
          label: 'Signature Student Performance DNA',
          description: '6-axis capability radar vs cohort benchmark',
          chartKey: 'student-dna-radar',
        },
        {
          id: 'student-constellation',
          label: 'Topic Performance Constellation',
          description: 'Node map colored by topic mastery %',
          chartKey: 'student-constellation',
        },
      ],
    },
    {
      id: 'student_calendar',
      title: 'Personal Examination Activity Calendar',
      description: 'Chronological activity tiles showing daily personal performance bands.',
      category: 'overview',
    },
    {
      id: 'student_action_plan',
      title: 'Strengths, Learning Behaviour & Action Plan',
      description: 'Side-by-side strengths, study habits, and recommended next steps table.',
      category: 'tables',
    },
    {
      id: 'student_gaps',
      title: 'Automated Gap Identification',
      description: 'Targeted topics and pacing areas currently below benchmark.',
      category: 'tables',
    },
    {
      id: 'student_insights',
      title: 'Personal Intelligence Insights Feed',
      description: 'Personalized analytical observations from the student attempt history.',
      category: 'insights',
    },
    {
      id: 'student_awards',
      title: 'Achievement Universe',
      description: 'Gold, Silver, and Green academic distinctions unlocked by the student.',
      category: 'tables',
    },
    {
      id: 'student_snake',
      title: 'Cross-Session Serpentine Progression Snake',
      description: 'Visual milestone path across chronological test sessions.',
      category: 'charts',
      chartKeys: ['student-snake'],
    },
    {
      id: 'student_trajectory',
      title: 'Chronological Trajectory & Forecast',
      description: 'Journey timeline, projected score band, and 3D peer/grade comparisons.',
      category: 'charts',
      portions: [
        {
          id: 'student-journey',
          label: 'Academic Journey Timeline',
          description: 'Personal scores vs class average',
          chartKey: 'student-journey',
        },
        {
          id: 'student-forecast',
          label: 'Score Trajectory & Forecast',
          description: 'Cautious linear score projection',
          chartKey: 'student-forecast',
        },
        {
          id: 'student-compare-3d',
          label: '3D Score vs. Class Average',
          description: 'Session-by-session peer comparison',
          chartKey: 'student-compare-3d',
        },
        {
          id: 'student-grade-3d',
          label: '3D Personal Grade Spread',
          description: 'Personal letter grade distribution',
          chartKey: 'student-grade-3d',
        },
      ],
    },
    {
      id: 'student_diagnostics',
      title: 'Question-Level Behaviour & Pace Diagnostics',
      description: 'Question bubble map, answer Sankey flow, topic waterfall, and speed quadrant.',
      category: 'charts',
      portions: [
        {
          id: 'student-bubble',
          label: 'Question Intelligence Bubble Map',
          description: 'Marks weight vs accuracy',
          chartKey: 'student-bubble',
        },
        {
          id: 'student-sankey',
          label: 'Answer Behaviour Flow',
          description: 'Attempted to outcome distribution',
          chartKey: 'student-sankey',
        },
        {
          id: 'student-waterfall',
          label: 'Marks Contribution Waterfall',
          description: 'Cumulative marks by topic',
          chartKey: 'student-waterfall',
        },
        {
          id: 'student-quadrant',
          label: 'Speed vs. Accuracy Matrix',
          description: 'Question response time vs correctness',
          chartKey: 'student-quadrant',
        },
      ],
    },
    {
      id: 'student_stress',
      title: 'Stress Level & Stress Management Analysis',
      description: 'Stress management index card and inter-problem pacing waveform.',
      category: 'charts',
      portions: [
        {
          id: 'student-stress-card',
          label: 'Stress Management Ability',
          description: 'Composure & pacing stability score card',
          chartKey: 'student-stress-card',
        },
        {
          id: 'student-stress-wave',
          label: 'Inter-Problem Stress Waveform',
          description: 'Solve-time transitions between problems',
          chartKey: 'student-stress-wave',
        },
      ],
    },
    {
      id: 'student_transcript',
      title: 'Complete Examination Transcript',
      description: 'Full chronological table of scores, class averages, and ranks across sessions.',
      category: 'tables',
    },
  ],
  session: [
    {
      id: 'session_hero',
      title: 'Test Cohort Intelligence Gauge',
      description: 'Session composite index dial with cohort accuracy, speed, and consistency bars.',
      category: 'overview',
      chartKeys: ['session-hero-gauge'],
    },
    {
      id: 'session_kpis',
      title: 'Session KPI Summary Cards',
      description: 'Attendance, cohort pass rate, class average, highest/lowest score, and duration.',
      category: 'kpis',
    },
    {
      id: 'session_top3',
      title: 'Top 3 Rank Holders Podium',
      description: '1st, 2nd, and 3rd place highlight cards with marks and duration.',
      category: 'kpis',
    },
    {
      id: 'session_movement',
      title: 'Session Performance Movement & Dynamics',
      description: 'Analytical movement research brief with median, IQR, and shift delta.',
      category: 'insights',
    },
    {
      id: 'session_benchmarks_scatter',
      title: 'Class Marks Benchmarks & Completion Scatter',
      description: 'Class mean/topper bullet gauges paired with the time-vs-score scatter plot.',
      category: 'charts',
      portions: [
        {
          id: 'session_benchmarks',
          label: 'Class Mean & Top Ranker Bullet Gauges',
          description: 'Horizontal marks benchmark bars',
        },
        {
          id: 'session-scatter',
          label: 'Time Spent vs. Score % Scatter',
          description: 'Candidate duration vs percentage scatter chart',
          chartKey: 'session-scatter',
        },
      ],
    },
    {
      id: 'session_insights',
      title: 'Session Cohort Intelligence Feed',
      description: 'Automated session-specific observations and cohort diagnostics.',
      category: 'insights',
    },
    {
      id: 'session_distribution',
      title: '3D Session Outcome & Grade Distribution',
      description: 'Pass split donut, grade columns, and percentage score brackets.',
      category: 'charts',
      portions: [
        {
          id: 'session-pass-donut',
          label: '3D Session Pass / Fail Split',
          description: 'Cohort pass vs fail donut chart',
          chartKey: 'session-pass-donut',
        },
        {
          id: 'session-grade-3d',
          label: '3D Session Grade Columns',
          description: 'A+ through F grade distribution',
          chartKey: 'session-grade-3d',
        },
        {
          id: 'session-buckets-3d',
          label: '3D Session Score Brackets',
          description: 'Candidate percentage ranges',
          chartKey: 'session-buckets-3d',
        },
      ],
    },
    {
      id: 'session_diagnostics',
      title: 'Question-Level Cohort Diagnostics',
      description: 'Serpentine item progression, topic radar, bubble map, Sankey, waterfall & speed matrix.',
      category: 'charts',
      portions: [
        {
          id: 'session-snake',
          label: 'Cohort Q1–Qn Serpentine Difficulty Flow',
          description: 'Class accuracy across sequential questions',
          chartKey: 'session-snake',
        },
        {
          id: 'session-topic-radar',
          label: 'Topic Skill Radar',
          description: 'Class mean vs 75% target',
          chartKey: 'session-topic-radar',
        },
        {
          id: 'session-bubble',
          label: 'Cohort Question Intelligence Bubble Map',
          description: 'Size = marks, color = accuracy',
          chartKey: 'session-bubble',
        },
        {
          id: 'session-sankey',
          label: 'Entire Test Answer Behaviour Flow',
          description: 'Attempted vs skipped states',
          chartKey: 'session-sankey',
        },
        {
          id: 'session-waterfall',
          label: 'Topic Contribution Marks Waterfall',
          description: 'Marks contribution to class mean',
          chartKey: 'session-waterfall',
        },
        {
          id: 'session-quadrant',
          label: 'Candidate Speed vs. Accuracy Matrix',
          description: 'Response pace vs accuracy quadrants',
          chartKey: 'session-quadrant',
        },
      ],
    },
    {
      id: 'session_lowest',
      title: 'Lowest Rank Holders (Academic Support)',
      description: 'Bottom of the rank distribution needing follow-up.',
      category: 'tables',
    },
    {
      id: 'session_question_table',
      title: 'Question-by-Question Cohort Performance',
      description: 'Item-by-item marks, accuracy %, average time, and Correct/Wrong/Skipped counts.',
      category: 'tables',
    },
    {
      id: 'session_leaderboard',
      title: 'Complete Session Cohort Leaderboard',
      description: 'Full unclipped rank sheet sorted by marks, percentage, and duration.',
      category: 'tables',
    },
    {
      id: 'session_passed_list',
      title: 'Passed Students List',
      description: 'Dedicated roster of candidates meeting or exceeding the pass benchmark.',
      category: 'tables',
    },
    {
      id: 'session_failed_list',
      title: 'Failed Students List',
      description: 'Dedicated roster of candidates below the pass threshold with gap-to-pass.',
      category: 'tables',
    },
    {
      id: 'session_stress',
      title: 'Session Stress Level & Management Analysis',
      description: 'Candidate stress score, management tier, composure %, and error recovery table.',
      category: 'tables',
    },
  ],
};

export interface PdfHistoryState {
  /** Past snapshots of excluded IDs (most recent last) */
  past: string[][];
  /** Currently excluded section or portion IDs */
  present: string[];
  /** Future snapshots popped by undo, available for redo */
  future: string[][];
}

export function createPdfHistoryState(initialExcluded: string[] = []): PdfHistoryState {
  return {
    past: [],
    present: Array.from(new Set(initialExcluded)),
    future: [],
  };
}

function normalizeExcluded(ids: Iterable<string>): string[] {
  return Array.from(new Set(ids)).sort();
}

function sameList(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function commitPdfHistory(state: PdfHistoryState, nextExcluded: string[]): PdfHistoryState {
  const normalizedPresent = normalizeExcluded(state.present);
  const normalizedNext = normalizeExcluded(nextExcluded);
  if (sameList(normalizedPresent, normalizedNext)) {
    return state;
  }
  return {
    past: [...state.past, state.present],
    present: normalizedNext,
    future: [],
  };
}

export function undoPdfHistory(state: PdfHistoryState): PdfHistoryState {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  const nextPast = state.past.slice(0, -1);
  return {
    past: nextPast,
    present: previous,
    future: [state.present, ...state.future],
  };
}

export function redoPdfHistory(state: PdfHistoryState): PdfHistoryState {
  if (state.future.length === 0) return state;
  const next = state.future[0];
  const nextFuture = state.future.slice(1);
  return {
    past: [...state.past, state.present],
    present: next,
    future: nextFuture,
  };
}

export function isSectionIncludedInPdf(
  section: PdfSectionDefinition,
  excludedSet: Set<string>
): boolean {
  if (excludedSet.has(section.id)) return false;
  if (section.portions && section.portions.length > 0) {
    return section.portions.some((p) => !excludedSet.has(p.id));
  }
  return true;
}

export function isPortionIncludedInPdf(
  section: PdfSectionDefinition,
  portionId: string,
  excludedSet: Set<string>
): boolean {
  if (excludedSet.has(section.id)) return false;
  return !excludedSet.has(portionId);
}

/**
 * Removes an entire section (clearing any redundant sub-portion IDs since the parent section is excluded)
 * and records the decision in Undo/Redo history.
 */
export function removeSectionFromPdf(
  state: PdfHistoryState,
  section: PdfSectionDefinition
): PdfHistoryState {
  const portionIds = new Set((section.portions ?? []).map((p) => p.id));
  const next = state.present.filter((id) => !portionIds.has(id));
  if (!next.includes(section.id)) {
    next.push(section.id);
  }
  return commitPdfHistory(state, next);
}

/**
 * Restores an excluded section (and all of its sub-portions) back into the PDF.
 */
export function restoreSectionInPdf(
  state: PdfHistoryState,
  section: PdfSectionDefinition
): PdfHistoryState {
  const idsToClear = new Set([section.id, ...(section.portions ?? []).map((p) => p.id)]);
  const next = state.present.filter((id) => !idsToClear.has(id));
  return commitPdfHistory(state, next);
}

/**
 * Removes a single portion inside a multi-portion section.
 * If all portions in that section are now excluded, promotes the exclusion to the section itself.
 */
export function removePortionFromPdf(
  state: PdfHistoryState,
  section: PdfSectionDefinition,
  portionId: string
): PdfHistoryState {
  if (!section.portions || section.portions.length === 0) {
    return removeSectionFromPdf(state, section);
  }
  const currentSet = new Set(state.present);
  currentSet.add(portionId);

  const allPortionsRemoved = section.portions.every((p) => currentSet.has(p.id));
  if (allPortionsRemoved) {
    return removeSectionFromPdf(state, section);
  }
  return commitPdfHistory(state, Array.from(currentSet));
}

/**
 * Restores an excluded portion inside a section (also ensuring the parent section is restored).
 */
export function restorePortionInPdf(
  state: PdfHistoryState,
  section: PdfSectionDefinition,
  portionId: string
): PdfHistoryState {
  if (!section.portions || section.portions.length === 0) {
    return restoreSectionInPdf(state, section);
  }
  const currentSet = new Set(state.present);
  if (currentSet.has(section.id)) {
    // Parent was removed wholesale: restore parent and exclude sibling portions that weren't requested
    currentSet.delete(section.id);
    for (const p of section.portions) {
      if (p.id !== portionId) {
        currentSet.add(p.id);
      }
    }
  } else {
    currentSet.delete(portionId);
  }
  return commitPdfHistory(state, Array.from(currentSet));
}

export function buildExcludedForPreset(
  level: PdfReportLevel,
  preset: 'all' | 'charts_only' | 'tables_kpis_only'
): string[] {
  const sections = PDF_SECTIONS_BY_LEVEL[level];
  if (preset === 'all') return [];
  if (preset === 'charts_only') {
    return sections
      .filter((sec) => sec.category !== 'charts' && sec.category !== 'overview')
      .map((sec) => sec.id);
  }
  // tables_kpis_only
  return sections
    .filter((sec) => sec.category === 'charts')
    .map((sec) => sec.id);
}

export function getIncludedChartKeysForLevel(
  level: PdfReportLevel,
  excludedIds?: Iterable<string>
): string[] {
  const excludedSet = new Set(excludedIds ?? []);
  const sections = PDF_SECTIONS_BY_LEVEL[level];
  const keys: string[] = [];

  for (const sec of sections) {
    if (excludedSet.has(sec.id)) continue;
    if (sec.chartKeys) {
      keys.push(...sec.chartKeys);
    }
    if (sec.portions) {
      for (const p of sec.portions) {
        if (!excludedSet.has(p.id) && p.chartKey) {
          keys.push(p.chartKey);
        }
      }
    }
  }
  return keys;
}

export function countIncludedSummary(
  level: PdfReportLevel,
  excludedIds: Iterable<string>
): {
  includedSections: number;
  totalSections: number;
  includedCharts: number;
  totalCharts: number;
  removedCount: number;
} {
  const sections = PDF_SECTIONS_BY_LEVEL[level];
  const excludedSet = new Set(excludedIds);
  let includedSections = 0;
  let totalCharts = 0;
  let includedCharts = 0;
  let removedCount = 0;

  for (const sec of sections) {
    const secIncluded = isSectionIncludedInPdf(sec, excludedSet);
    if (secIncluded) {
      includedSections++;
    } else {
      removedCount++;
    }

    if (sec.chartKeys) {
      totalCharts += sec.chartKeys.length;
      if (secIncluded) includedCharts += sec.chartKeys.length;
    }
    if (sec.portions) {
      let excludedPortionsInActiveSection = 0;
      for (const p of sec.portions) {
        if (p.chartKey) totalCharts++;
        const pIncluded = isPortionIncludedInPdf(sec, p.id, excludedSet);
        if (pIncluded && p.chartKey) {
          includedCharts++;
        }
        if (secIncluded && !pIncluded) {
          excludedPortionsInActiveSection++;
        }
      }
      removedCount += excludedPortionsInActiveSection;
    }
  }

  return {
    includedSections,
    totalSections: sections.length,
    includedCharts,
    totalCharts,
    removedCount,
  };
}
