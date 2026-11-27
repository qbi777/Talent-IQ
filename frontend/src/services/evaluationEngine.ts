import type {
  Exam,
  ExamStatistics,
  Question,
  QuestionResponseRecord,
  Submission,
} from '../types';

function sameStringSet(a: string[], b: string[]): boolean {
  const setA = Array.from(new Set(a)).sort();
  const setB = Array.from(new Set(b)).sort();
  if (setA.length !== setB.length) return false;
  return setA.every((val, idx) => val === setB[idx]);
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatStudentAnswer(question: Question, submission: Submission): string {
  const rec = submission.answers[question.id];
  if (!rec) return '';
  if (question.type === 'short_answer' || question.type === 'descriptive') {
    return rec.textAnswer || '';
  }
  const map = new Map(question.options.map((o) => [o.id, o.text]));
  return (rec.selectedOptionIds || []).map((id) => map.get(id) || id).join('; ');
}

function formatCorrectAnswer(question: Question): string {
  if (question.type === 'short_answer' || question.type === 'descriptive') {
    return question.correctTextAnswer || question.gradingRubric || 'Manual Evaluation';
  }
  const map = new Map(question.options.map((o) => [o.id, o.text]));
  return (question.correctOptionIds || []).map((id) => map.get(id) || id).join('; ');
}

export function evaluateSubmissionAgainstExam(exam: Exam, submission: Submission): Submission {
  let totalObtained = 0;
  let pendingManual = false;
  const maxMarks = exam.totalMarks;
  const evaluatedAnswers: Record<string, QuestionResponseRecord> = {};

  for (const q of exam.questions) {
    const prev = submission.answers[q.id];
    const selectedOptionIds = Array.isArray(prev?.selectedOptionIds) ? prev.selectedOptionIds : [];
    const textAnswer = typeof prev?.textAnswer === 'string' ? prev.textAnswer : '';
    const timeSpentSeconds = Number.isFinite(prev?.timeSpentSeconds) ? Math.max(0, prev.timeSpentSeconds) : 0;
    const flagged = Boolean(prev?.flagged);

    // Preserve prior manual grades if already manually graded
    if (prev?.evaluationState === 'manual_graded' && typeof prev.marksAwarded === 'number') {
      evaluatedAnswers[q.id] = {
        questionId: q.id,
        selectedOptionIds,
        textAnswer,
        timeSpentSeconds,
        flagged,
        marksAwarded: prev.marksAwarded,
        isCorrect: prev.marksAwarded >= q.marks,
        evaluationState: 'manual_graded',
        evaluatorNote: prev.evaluatorNote,
      };
      totalObtained += prev.marksAwarded;
      continue;
    }

    if (q.type === 'single_choice' || q.type === 'multiple_choice' || q.type === 'true_false') {
      if (selectedOptionIds.length === 0) {
        evaluatedAnswers[q.id] = {
          questionId: q.id,
          selectedOptionIds,
          textAnswer,
          timeSpentSeconds,
          flagged,
          marksAwarded: 0,
          isCorrect: false,
          evaluationState: 'unanswered',
        };
      } else if (sameStringSet(selectedOptionIds, q.correctOptionIds || [])) {
        evaluatedAnswers[q.id] = {
          questionId: q.id,
          selectedOptionIds,
          textAnswer,
          timeSpentSeconds,
          flagged,
          marksAwarded: q.marks,
          isCorrect: true,
          evaluationState: 'auto_correct',
        };
        totalObtained += q.marks;
      } else {
        const penalty = -Math.abs(q.negativeMarks || 0);
        evaluatedAnswers[q.id] = {
          questionId: q.id,
          selectedOptionIds,
          textAnswer,
          timeSpentSeconds,
          flagged,
          marksAwarded: penalty,
          isCorrect: false,
          evaluationState: 'auto_incorrect',
        };
        totalObtained += penalty;
      }
    } else if (q.type === 'short_answer') {
      const trimmed = textAnswer.trim();
      if (!trimmed) {
        evaluatedAnswers[q.id] = {
          questionId: q.id,
          selectedOptionIds,
          textAnswer,
          timeSpentSeconds,
          flagged,
          marksAwarded: 0,
          isCorrect: false,
          evaluationState: 'unanswered',
        };
      } else if (
        q.correctTextAnswer &&
        q.correctTextAnswer.trim().length > 0 &&
        trimmed.toLowerCase() === q.correctTextAnswer.trim().toLowerCase()
      ) {
        evaluatedAnswers[q.id] = {
          questionId: q.id,
          selectedOptionIds,
          textAnswer,
          timeSpentSeconds,
          flagged,
          marksAwarded: q.marks,
          isCorrect: true,
          evaluationState: 'auto_correct',
        };
        totalObtained += q.marks;
      } else {
        pendingManual = true;
        evaluatedAnswers[q.id] = {
          questionId: q.id,
          selectedOptionIds,
          textAnswer,
          timeSpentSeconds,
          flagged,
          marksAwarded: null,
          isCorrect: null,
          evaluationState: 'pending_manual',
        };
      }
    } else {
      // Descriptive
      const trimmed = textAnswer.trim();
      if (!trimmed) {
        evaluatedAnswers[q.id] = {
          questionId: q.id,
          selectedOptionIds,
          textAnswer,
          timeSpentSeconds,
          flagged,
          marksAwarded: 0,
          isCorrect: false,
          evaluationState: 'unanswered',
        };
      } else {
        pendingManual = true;
        evaluatedAnswers[q.id] = {
          questionId: q.id,
          selectedOptionIds,
          textAnswer,
          timeSpentSeconds,
          flagged,
          marksAwarded: null,
          isCorrect: null,
          evaluationState: 'pending_manual',
        };
      }
    }
  }

  const totalTimeSpentSeconds = Object.values(evaluatedAnswers).reduce(
    (sum, rec) => sum + (rec.timeSpentSeconds || 0),
    0
  );
  const roundedObtained = Number(totalObtained.toFixed(2));
  const percentage =
    maxMarks > 0 ? Number(Math.max(0, (roundedObtained / maxMarks) * 100).toFixed(2)) : 0;

  return {
    ...submission,
    answers: evaluatedAnswers,
    totalTimeSpentSeconds,
    totalMarksObtained: roundedObtained,
    maxMarks,
    percentage,
    passed: percentage >= exam.passingPercentage,
    evaluationStatus: pendingManual ? 'pending_manual' : 'auto_graded',
  };
}

export function applyManualGradesToSubmission(
  exam: Exam,
  submission: Submission,
  grades: Record<string, { marksAwarded: number; evaluatorNote?: string }>
): Submission {
  const nextAnswers: Record<string, QuestionResponseRecord> = { ...submission.answers };

  for (const q of exam.questions) {
    const incoming = grades[q.id];
    if (!incoming) continue;
    const minAllowed = -Math.abs(q.negativeMarks || 0);
    const clamped = Math.min(q.marks, Math.max(minAllowed, Number(incoming.marksAwarded) || 0));
    const prev = nextAnswers[q.id] || {
      questionId: q.id,
      selectedOptionIds: [],
      textAnswer: '',
      timeSpentSeconds: 0,
      flagged: false,
      marksAwarded: 0,
      isCorrect: false,
      evaluationState: 'manual_graded' as const,
    };

    nextAnswers[q.id] = {
      ...prev,
      marksAwarded: clamped,
      isCorrect: clamped >= q.marks,
      evaluationState: 'manual_graded',
      evaluatorNote: incoming.evaluatorNote ?? prev.evaluatorNote,
    };
  }

  let totalObtained = 0;
  let pendingManual = false;
  for (const q of exam.questions) {
    const rec = nextAnswers[q.id];
    if (!rec) continue;
    if (rec.evaluationState === 'pending_manual') {
      pendingManual = true;
    } else if (typeof rec.marksAwarded === 'number') {
      totalObtained += rec.marksAwarded;
    }
  }

  const roundedObtained = Number(totalObtained.toFixed(2));
  const maxMarks = exam.totalMarks;
  const percentage =
    maxMarks > 0 ? Number(Math.max(0, (roundedObtained / maxMarks) * 100).toFixed(2)) : 0;

  return {
    ...submission,
    answers: nextAnswers,
    totalMarksObtained: roundedObtained,
    maxMarks,
    percentage,
    passed: percentage >= exam.passingPercentage,
    evaluationStatus: pendingManual ? 'pending_manual' : 'evaluated',
  };
}

export function computeExamStatistics(exam: Exam, submissions: Submission[]): ExamStatistics {
  const totalSubmissions = submissions.length;
  const pendingManualCount = submissions.filter(
    (s) => s.evaluationStatus === 'pending_manual'
  ).length;

  const scores = submissions.map((s) => s.totalMarksObtained);
  const percentages = submissions.map((s) => s.percentage);
  const durations = submissions.map((s) => s.totalTimeSpentSeconds);

  const averageMarks =
    totalSubmissions > 0
      ? Number((scores.reduce((a, b) => a + b, 0) / totalSubmissions).toFixed(2))
      : 0;
  const averagePercentage =
    totalSubmissions > 0
      ? Number((percentages.reduce((a, b) => a + b, 0) / totalSubmissions).toFixed(2))
      : 0;
  const highestMarks = totalSubmissions > 0 ? Math.max(...scores) : 0;
  const lowestMarks = totalSubmissions > 0 ? Math.min(...scores) : 0;
  const passCount = submissions.filter((s) => s.passed).length;
  const passRate =
    totalSubmissions > 0 ? Number(((passCount / totalSubmissions) * 100).toFixed(1)) : 0;
  const averageDurationSeconds =
    totalSubmissions > 0
      ? Math.round(durations.reduce((a, b) => a + b, 0) / totalSubmissions)
      : 0;

  const buckets = [
    { label: '0–24%', count: 0 },
    { label: '25–49%', count: 0 },
    { label: '50–74%', count: 0 },
    { label: '75–100%', count: 0 },
  ];

  for (const pct of percentages) {
    if (pct < 25) buckets[0].count += 1;
    else if (pct < 50) buckets[1].count += 1;
    else if (pct < 75) buckets[2].count += 1;
    else buckets[3].count += 1;
  }

  const questionStats = exam.questions.map((q, idx) => {
    let sumMarks = 0;
    let gradedCount = 0;
    let fullCorrectCount = 0;
    let sumTime = 0;

    for (const sub of submissions) {
      const rec = sub.answers[q.id];
      if (!rec) continue;
      sumTime += rec.timeSpentSeconds || 0;
      if (typeof rec.marksAwarded === 'number') {
        sumMarks += rec.marksAwarded;
        gradedCount += 1;
        if (rec.marksAwarded >= q.marks && q.marks > 0) {
          fullCorrectCount += 1;
        }
      }
    }

    return {
      questionId: q.id,
      order: idx + 1,
      type: q.type,
      topic: q.topic || exam.subject || 'General',
      prompt: q.prompt,
      maxMarks: q.marks,
      averageMarks: gradedCount > 0 ? Number((sumMarks / gradedCount).toFixed(2)) : 0,
      accuracyPercent:
        gradedCount > 0 ? Number(((fullCorrectCount / gradedCount) * 100).toFixed(1)) : 0,
      averageTimeSeconds: totalSubmissions > 0 ? Math.round(sumTime / totalSubmissions) : 0,
      attemptCount: totalSubmissions,
    };
  });

  return {
    totalSubmissions,
    pendingManualCount,
    averageMarks,
    averagePercentage,
    highestMarks,
    lowestMarks,
    passRate,
    averageDurationSeconds,
    scoreDistribution: buckets,
    questionStats,
  };
}

export function buildCsvContent(exam: Exam, submissions: Submission[]): string {
  const headers: string[] = [
    'Submission ID',
    'Student Name',
    'Register Number',
    'Email',
    'Phone Number',
    'Start Time',
    'Submission Time',
    'Total Duration (s)',
    'Total Marks Obtained',
    'Max Marks',
    'Percentage (%)',
    'Outcome',
    'Evaluation Status',
  ];

  exam.questions.forEach((_q, idx) => {
    const n = idx + 1;
    headers.push(
      `Q${n} Student Answer`,
      `Q${n} Correct Answer`,
      `Q${n} Marks Obtained`,
      `Q${n} Time Spent (s)`
    );
  });

  const rows: string[][] = [headers];

  for (const sub of submissions) {
    const row: string[] = [
      sub.id,
      sub.studentName,
      sub.registerNumber,
      sub.studentEmail || '',
      sub.studentPhone || '',
      sub.startedAt,
      sub.submittedAt || '',
      String(sub.totalTimeSpentSeconds),
      String(sub.totalMarksObtained),
      String(sub.maxMarks),
      String(sub.percentage),
      sub.passed ? 'Pass' : 'Needs Review',
      sub.evaluationStatus,
    ];

    for (const q of exam.questions) {
      const rec = sub.answers[q.id];
      row.push(
        formatStudentAnswer(q, sub),
        formatCorrectAnswer(q),
        rec?.marksAwarded !== null && rec?.marksAwarded !== undefined
          ? String(rec.marksAwarded)
          : 'Pending',
        String(rec?.timeSpentSeconds ?? 0)
      );
    }

    rows.push(row);
  }

  return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
}
