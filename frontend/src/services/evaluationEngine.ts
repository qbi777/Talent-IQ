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

export function isSubmissionCountedAsOfficial(
  sub: Pick<Submission, 'status'> | undefined | null,
  exam?: Pick<Exam, 'sessionMode'> | null
): boolean {
  if (!sub) return false;
  if (sub.status === 'submitted') return true;
  return exam?.sessionMode === 'live_quiz' && sub.status === 'in_progress';
}

export function getSubmissionAnswerForQuestion(
  submission: Pick<Submission, 'answers'> | undefined | null,
  question: Pick<Question, 'id' | 'order'>,
  questionIndex?: number
): QuestionResponseRecord | undefined {
  const answers = submission?.answers;
  if (!answers) return undefined;
  if (question.id && answers[question.id] !== undefined) {
    return answers[question.id];
  }
  const resolvedOneBased =
    typeof questionIndex === 'number' && questionIndex >= 0
      ? questionIndex + 1
      : typeof question.order === 'number' && question.order >= 1
        ? question.order
        : 0;
  if (resolvedOneBased > 0) {
    const padded = `Q${String(resolvedOneBased).padStart(2, '0')}`;
    const unpadded = `Q${resolvedOneBased}`;
    if (answers[padded] !== undefined) return answers[padded];
    if (answers[unpadded] !== undefined) return answers[unpadded];
    const pattern = new RegExp(`^q0*${resolvedOneBased}$`, 'i');
    for (const [k, v] of Object.entries(answers)) {
      if (pattern.test(k.trim())) return v;
    }
  }
  return undefined;
}

function resolveOptionIdsForQuestion(
  question: Question,
  rawSelectedIds: string[],
  rawTextAnswer: string
): string[] {
  if (!question.options || question.options.length === 0) {
    return rawSelectedIds;
  }
  const validOptionIds = new Set(question.options.map((o) => o.id));
  const resolved: string[] = [];

  const tryResolveToken = (token: string) => {
    const clean = token.trim();
    if (!clean) return;
    if (validOptionIds.has(clean)) {
      resolved.push(clean);
      return;
    }
    const byCaseId = question.options.find((o) => o.id.toUpperCase() === clean.toUpperCase());
    if (byCaseId) {
      resolved.push(byCaseId.id);
      return;
    }
    if (/^[A-Za-z]$/.test(clean)) {
      const idx = clean.toUpperCase().charCodeAt(0) - 65;
      if (question.options[idx]) {
        resolved.push(question.options[idx].id);
        return;
      }
    }
    const optPrefixMatch = clean.match(/^(?:option\s+)?([A-Za-z])(?:\s*\((?:correct|wrong|incorrect)\))?$/i);
    if (optPrefixMatch) {
      const idx = optPrefixMatch[1].toUpperCase().charCodeAt(0) - 65;
      if (question.options[idx]) {
        resolved.push(question.options[idx].id);
        return;
      }
    }
    const letterTextMatch = clean.match(/^([A-Za-z])[\.\)]\s*(.+)$/);
    if (letterTextMatch) {
      const idx = letterTextMatch[1].toUpperCase().charCodeAt(0) - 65;
      if (question.options[idx]) {
        resolved.push(question.options[idx].id);
        return;
      }
    }
    const byText = question.options.find(
      (o) => o.text.trim().toLowerCase() === clean.toLowerCase()
    );
    if (byText) {
      resolved.push(byText.id);
    }
  };

  for (const id of rawSelectedIds) {
    tryResolveToken(id);
  }
  if (
    resolved.length === 0 &&
    rawTextAnswer &&
    (question.type === 'single_choice' ||
      question.type === 'multiple_choice' ||
      question.type === 'true_false')
  ) {
    for (const part of rawTextAnswer.split(/[;,]/)) {
      tryResolveToken(part);
    }
  }
  return Array.from(new Set(resolved));
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatStudentAnswer(
  question: Question,
  submission: Submission,
  questionIndex?: number
): string {
  const rec = getSubmissionAnswerForQuestion(submission, question, questionIndex);
  if (!rec) return '';
  if (question.type === 'short_answer' || question.type === 'descriptive') {
    return rec.textAnswer || '';
  }
  const map = new Map(question.options.map((o) => [o.id, o.text]));
  const normalizedIds = resolveOptionIdsForQuestion(
    question,
    rec.selectedOptionIds || [],
    rec.textAnswer || ''
  );
  const selected = normalizedIds.map((id) => map.get(id) || id);
  if (selected.length > 0) return selected.join('; ');
  if (rec.evaluationState === 'auto_correct') {
    const fallbackCorrect = (question.correctOptionIds || [])
      .map((id) => map.get(id) || id)
      .filter(Boolean);
    return fallbackCorrect.length > 0
      ? `${fallbackCorrect.join('; ')} (Marked Correct in DataBase)`
      : 'Marked Correct in DataBase';
  }
  if (rec.evaluationState === 'auto_incorrect') {
    return rec.textAnswer?.trim()
      ? `${rec.textAnswer.trim()} (Wrong)`
      : 'Wrong (Marked Wrong in DataBase)';
  }
  if (rec.textAnswer?.trim()) return rec.textAnswer.trim();
  return 'Unanswered';
}

function formatCorrectAnswer(question: Question): string {
  if (question.type === 'short_answer' || question.type === 'descriptive') {
    return question.correctTextAnswer || question.gradingRubric || 'Manual Evaluation';
  }
  const map = new Map(question.options.map((o) => [o.id, o.text]));
  return (question.correctOptionIds || []).map((id) => map.get(id) || id).join('; ');
}

export function getEffectiveExamTotalMarks(
  exam: Pick<Exam, 'questions' | 'totalMarks' | 'randomQuestionLimit'>
): number {
  const bankTotal =
    exam.questions.length > 0
      ? exam.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0) ||
        (Number(exam.totalMarks) || 0)
      : Number(exam.totalMarks) || 0;

  if (
    exam.questions.length > 0 &&
    typeof exam.randomQuestionLimit === 'number' &&
    Number.isFinite(exam.randomQuestionLimit) &&
    exam.randomQuestionLimit >= 1 &&
    exam.randomQuestionLimit < exam.questions.length
  ) {
    const limit = Math.floor(exam.randomQuestionLimit);
    const firstMark = Number(exam.questions[0]?.marks) || 0;
    const allSame = exam.questions.every((q) => (Number(q.marks) || 0) === firstMark);
    if (allSame) {
      return Number((limit * firstMark).toFixed(2));
    }
    return Number(((bankTotal / exam.questions.length) * limit).toFixed(2));
  }

  return Number(bankTotal.toFixed(2));
}

export function evaluateSubmissionAgainstExam(exam: Exam, submission: Submission): Submission {
  let totalObtained = 0;
  let pendingManual = false;
  const answerKeys = Object.keys(submission.answers || {});
  const hasRandomLimit =
    typeof exam.randomQuestionLimit === 'number' &&
    Number.isFinite(exam.randomQuestionLimit) &&
    exam.randomQuestionLimit >= 1 &&
    exam.randomQuestionLimit < exam.questions.length;
  const isSubsetAttempt =
    (hasRandomLimit || submission.source === 'sheet_sync') &&
    answerKeys.length > 0 &&
    answerKeys.length < exam.questions.length;
  const questionIndexById = new Map(exam.questions.map((q, idx) => [q.id, idx]));
  const targetQuestions = isSubsetAttempt
    ? exam.questions.filter((q, idx) =>
        Boolean(getSubmissionAnswerForQuestion(submission, q, idx))
      )
    : exam.questions;
  const activeQuestions =
    targetQuestions.length > 0 ? targetQuestions : exam.questions;

  const computedQuestionMarks = activeQuestions.reduce(
    (sum, item) => sum + (Number(item.marks) || 0),
    0
  );
  const effectiveExamTotal = getEffectiveExamTotalMarks(exam);
  const maxMarks = isSubsetAttempt
    ? computedQuestionMarks > 0
      ? Number(computedQuestionMarks.toFixed(2))
      : effectiveExamTotal || submission.maxMarks || 0
    : effectiveExamTotal > 0
      ? effectiveExamTotal
      : computedQuestionMarks > 0
        ? Number(computedQuestionMarks.toFixed(2))
        : submission.maxMarks || 0;
  const evaluatedAnswers: Record<string, QuestionResponseRecord> = {};

  for (const q of activeQuestions) {
    const qIdx = questionIndexById.get(q.id) ?? 0;
    const prev = getSubmissionAnswerForQuestion(submission, q, qIdx);
    const resolvedTopic = (q.topic || prev?.topic || exam.subject || 'General').trim();
    const rawSelectedOptionIds = Array.isArray(prev?.selectedOptionIds) ? prev.selectedOptionIds : [];
    const textAnswer = typeof prev?.textAnswer === 'string' ? prev.textAnswer : '';
    const selectedOptionIds = resolveOptionIdsForQuestion(q, rawSelectedOptionIds, textAnswer);
    const timeSpentSeconds =
      prev && Number.isFinite(prev.timeSpentSeconds) ? Math.max(0, prev.timeSpentSeconds) : 0;
    const flagged = Boolean(prev?.flagged);

    // Preserve prior manual grades if already manually graded
    if (prev?.evaluationState === 'manual_graded' && typeof prev.marksAwarded === 'number') {
      evaluatedAnswers[q.id] = {
        questionId: q.id,
        topic: resolvedTopic,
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
      const negativePenalty =
        exam.sessionMode === 'live_quiz' ? 0 : -Math.abs(q.negativeMarks || 0);
      if (selectedOptionIds.length === 0) {
        if (prev?.evaluationState === 'auto_correct') {
          const fallbackCorrectIds = (q.correctOptionIds || []).filter((cid) =>
            q.options.some((o) => o.id === cid)
          );
          evaluatedAnswers[q.id] = {
            questionId: q.id,
            topic: resolvedTopic,
            selectedOptionIds: fallbackCorrectIds,
            textAnswer,
            timeSpentSeconds,
            flagged,
            marksAwarded: q.marks,
            isCorrect: true,
            evaluationState: 'auto_correct',
          };
          totalObtained += q.marks;
        } else if (prev?.evaluationState === 'auto_incorrect') {
          evaluatedAnswers[q.id] = {
            questionId: q.id,
            topic: resolvedTopic,
            selectedOptionIds,
            textAnswer,
            timeSpentSeconds,
            flagged,
            marksAwarded: negativePenalty,
            isCorrect: false,
            evaluationState: 'auto_incorrect',
          };
          totalObtained += negativePenalty;
        } else {
          evaluatedAnswers[q.id] = {
            questionId: q.id,
            topic: resolvedTopic,
            selectedOptionIds,
            textAnswer,
            timeSpentSeconds,
            flagged,
            marksAwarded: 0,
            isCorrect: false,
            evaluationState: 'unanswered',
          };
        }
      } else if (
        prev?.evaluationState === 'auto_correct' ||
        (prev?.evaluationState !== 'auto_incorrect' &&
          q.correctOptionIds &&
          q.correctOptionIds.length > 0 &&
          sameStringSet(selectedOptionIds, q.correctOptionIds))
      ) {
        evaluatedAnswers[q.id] = {
          questionId: q.id,
          topic: resolvedTopic,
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
        evaluatedAnswers[q.id] = {
          questionId: q.id,
          topic: resolvedTopic,
          selectedOptionIds,
          textAnswer,
          timeSpentSeconds,
          flagged,
          marksAwarded: negativePenalty,
          isCorrect: false,
          evaluationState: 'auto_incorrect',
        };
        totalObtained += negativePenalty;
      }
    } else if (q.type === 'short_answer') {
      const trimmed = textAnswer.trim();
      if (!trimmed) {
        evaluatedAnswers[q.id] = {
          questionId: q.id,
          topic: resolvedTopic,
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
          topic: resolvedTopic,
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
          topic: resolvedTopic,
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
          topic: resolvedTopic,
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
          topic: resolvedTopic,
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

  const computedQuestionTimeSum = Object.values(evaluatedAnswers).reduce(
    (sum, rec) => sum + (rec.timeSpentSeconds || 0),
    0
  );
  const totalTimeSpentSeconds =
    computedQuestionTimeSum > 0
      ? computedQuestionTimeSum
      : Math.max(0, Number(submission.totalTimeSpentSeconds) || 0);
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

  const answerKeys = Object.keys(submission.answers || {});
  const hasRandomLimit =
    typeof exam.randomQuestionLimit === 'number' &&
    Number.isFinite(exam.randomQuestionLimit) &&
    exam.randomQuestionLimit >= 1 &&
    exam.randomQuestionLimit < exam.questions.length;
  const isSubsetAttempt =
    (hasRandomLimit || submission.source === 'sheet_sync') &&
    answerKeys.length > 0 &&
    answerKeys.length < exam.questions.length;
  const questionIndexById = new Map(exam.questions.map((q, idx) => [q.id, idx]));
  const targetQuestions = isSubsetAttempt
    ? exam.questions.filter((q, idx) =>
        Boolean(getSubmissionAnswerForQuestion(submission, q, idx))
      )
    : exam.questions;
  const activeQuestions =
    targetQuestions.length > 0 ? targetQuestions : exam.questions;

  const computedQuestionMarks = activeQuestions.reduce(
    (sum, q) => sum + (Number(q.marks) || 0),
    0
  );
  const effectiveExamTotal = getEffectiveExamTotalMarks(exam);
  const maxMarks = isSubsetAttempt
    ? computedQuestionMarks > 0
      ? Number(computedQuestionMarks.toFixed(2))
      : effectiveExamTotal || submission.maxMarks || 0
    : effectiveExamTotal > 0
      ? effectiveExamTotal
      : computedQuestionMarks > 0
        ? Number(computedQuestionMarks.toFixed(2))
        : submission.maxMarks || 0;

  if (exam.questions.length === 0) {
    const keyCount = Object.keys(nextAnswers).length;
    const effectiveMax = maxMarks > 0 ? maxMarks : Number(submission.maxMarks) || 0;
    const perQMax =
      keyCount > 0 && effectiveMax > 0 ? Number((effectiveMax / keyCount).toFixed(2)) : 1;
    for (const [qKey, incoming] of Object.entries(grades)) {
      if (!incoming) continue;
      const clamped = Math.min(perQMax, Math.max(0, Number(incoming.marksAwarded) || 0));
      const prev = nextAnswers[qKey] || {
        questionId: qKey,
        selectedOptionIds: [],
        textAnswer: '',
        timeSpentSeconds: 0,
        flagged: false,
        marksAwarded: 0,
        isCorrect: false,
        evaluationState: 'manual_graded' as const,
      };
      nextAnswers[qKey] = {
        ...prev,
        marksAwarded: clamped,
        isCorrect: clamped >= perQMax && perQMax > 0,
        evaluationState: 'manual_graded',
        evaluatorNote: incoming.evaluatorNote ?? prev.evaluatorNote,
      };
    }
    let totalObtained = 0;
    let pendingManual = false;
    for (const rec of Object.values(nextAnswers)) {
      if (rec.evaluationState === 'pending_manual') pendingManual = true;
      else if (typeof rec.marksAwarded === 'number') totalObtained += rec.marksAwarded;
    }
    const roundedObtained = Number(totalObtained.toFixed(2));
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

  for (const q of activeQuestions) {
    const qIdx = questionIndexById.get(q.id) ?? 0;
    const paddedKey = `Q${String(qIdx + 1).padStart(2, '0')}`;
    const unpaddedKey = `Q${qIdx + 1}`;
    const incoming = grades[q.id] || grades[paddedKey] || grades[unpaddedKey];
    const existingRec = getSubmissionAnswerForQuestion({ answers: nextAnswers }, q, qIdx);
    if (!incoming) {
      if (existingRec && !nextAnswers[q.id]) {
        nextAnswers[q.id] = { ...existingRec, questionId: q.id };
      }
      continue;
    }
    const minAllowed = -Math.abs(q.negativeMarks || 0);
    const clamped = Math.min(q.marks, Math.max(minAllowed, Number(incoming.marksAwarded) || 0));
    const prev = existingRec || {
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
      questionId: q.id,
      marksAwarded: clamped,
      isCorrect: clamped >= q.marks,
      evaluationState: 'manual_graded',
      evaluatorNote: incoming.evaluatorNote ?? prev.evaluatorNote,
    };
  }

  let totalObtained = 0;
  let pendingManual = false;
  for (const q of activeQuestions) {
    const qIdx = questionIndexById.get(q.id) ?? 0;
    const rec = getSubmissionAnswerForQuestion({ answers: nextAnswers }, q, qIdx);
    if (!rec) continue;
    if (rec.evaluationState === 'pending_manual') {
      pendingManual = true;
    } else if (typeof rec.marksAwarded === 'number') {
      totalObtained += rec.marksAwarded;
    }
  }

  const roundedObtained = Number(totalObtained.toFixed(2));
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

  const maxSubMarks = submissions.reduce(
    (maxVal, s) => Math.max(maxVal, Number(s.maxMarks) || 0),
    0
  );
  const effectiveExamMarks = getEffectiveExamTotalMarks(exam);
  const effectiveTotalMarks = effectiveExamMarks > 0 ? effectiveExamMarks : maxSubMarks;

  let questionStats: ExamStatistics['questionStats'] = [];

  if (exam.questions.length > 0) {
    questionStats = exam.questions.map((q, idx) => {
      let sumMarks = 0;
      let gradedCount = 0;
      let fullCorrectCount = 0;
      let sumTime = 0;
      let servedCount = 0;

      for (const sub of submissions) {
        const rec = getSubmissionAnswerForQuestion(sub, q, idx);
        if (!rec) continue;
        servedCount += 1;
        sumTime += rec.timeSpentSeconds || 0;
        const isFullCorrect =
          rec.isCorrect === true ||
          rec.evaluationState === 'auto_correct' ||
          (q.marks > 0 && typeof rec.marksAwarded === 'number' && rec.marksAwarded >= q.marks);
        if (typeof rec.marksAwarded === 'number') {
          sumMarks += rec.marksAwarded;
          gradedCount += 1;
          if (isFullCorrect) {
            fullCorrectCount += 1;
          }
        } else if (rec.evaluationState === 'auto_correct') {
          sumMarks += q.marks;
          gradedCount += 1;
          fullCorrectCount += 1;
        } else if (rec.evaluationState === 'auto_incorrect' || rec.evaluationState === 'unanswered') {
          gradedCount += 1;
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
        averageTimeSeconds: servedCount > 0 ? Math.round(sumTime / servedCount) : 0,
        attemptCount: servedCount,
      };
    });
  } else if (totalSubmissions > 0) {
    const keySet = new Set<string>();
    for (const sub of submissions) {
      for (const k of Object.keys(sub.answers || {})) {
        keySet.add(k);
      }
    }
    const sortedKeys = Array.from(keySet).sort((a, b) => {
      const na = Number(a.replace(/\D+/g, '')) || 0;
      const nb = Number(b.replace(/\D+/g, '')) || 0;
      return na - nb || a.localeCompare(b);
    });
    const expectedServedCount =
      typeof exam.randomQuestionLimit === 'number' &&
      Number.isFinite(exam.randomQuestionLimit) &&
      exam.randomQuestionLimit >= 1 &&
      exam.randomQuestionLimit < sortedKeys.length
        ? Math.floor(exam.randomQuestionLimit)
        : sortedKeys.length;
    const inferredPerQMax =
      expectedServedCount > 0 && effectiveTotalMarks > 0
        ? Number((effectiveTotalMarks / expectedServedCount).toFixed(2))
        : 1;

    questionStats = sortedKeys.map((qKey, idx) => {
      let sumMarks = 0;
      let gradedCount = 0;
      let fullCorrectCount = 0;
      let sumTime = 0;
      let servedCount = 0;
      let detectedTopic = '';

      for (const sub of submissions) {
        const rec = sub.answers[qKey];
        if (!rec) continue;
        if (!detectedTopic && rec.topic) {
          detectedTopic = rec.topic;
        }
        servedCount += 1;
        sumTime += rec.timeSpentSeconds || 0;
        const isCorrect = rec.isCorrect === true || rec.evaluationState === 'auto_correct';
        if (typeof rec.marksAwarded === 'number') {
          sumMarks += rec.marksAwarded;
          gradedCount += 1;
          if (isCorrect || (inferredPerQMax > 0 && rec.marksAwarded >= inferredPerQMax)) {
            fullCorrectCount += 1;
          }
        } else if (isCorrect) {
          sumMarks += inferredPerQMax;
          gradedCount += 1;
          fullCorrectCount += 1;
        } else if (rec.evaluationState === 'auto_incorrect' || rec.evaluationState === 'unanswered') {
          gradedCount += 1;
        }
      }

      return {
        questionId: qKey,
        order: idx + 1,
        type: 'single_choice',
        topic: detectedTopic || exam.subject || 'General',
        prompt: `${qKey} (Recorded in Google DataBase)`,
        maxMarks: inferredPerQMax,
        averageMarks: gradedCount > 0 ? Number((sumMarks / gradedCount).toFixed(2)) : 0,
        accuracyPercent:
          gradedCount > 0 ? Number(((fullCorrectCount / gradedCount) * 100).toFixed(1)) : 0,
        averageTimeSeconds: servedCount > 0 ? Math.round(sumTime / servedCount) : 0,
        attemptCount: servedCount,
      };
    });
  }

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
  const rosterClanByKey = new Map<string, string>();
  for (const s of exam.allowedStudents || []) {
    if (!s.clanName?.trim()) continue;
    if (s.registerNumber) rosterClanByKey.set(s.registerNumber.trim().toLowerCase(), s.clanName.trim());
    if (s.email) rosterClanByKey.set(s.email.trim().toLowerCase(), s.clanName.trim());
  }

  const headers: string[] = [
    'Submission ID',
    'Student Name',
    'Register Number',
    'Clan Name',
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

  const synthesizedKeys =
    exam.questions.length === 0
      ? Array.from(
          new Set(submissions.flatMap((s) => Object.keys(s.answers || {})))
        ).sort((a, b) => {
          const na = Number(a.replace(/\D+/g, '')) || 0;
          const nb = Number(b.replace(/\D+/g, '')) || 0;
          return na - nb || a.localeCompare(b);
        })
      : [];

  if (exam.questions.length > 0) {
    exam.questions.forEach((_q, idx) => {
      const n = idx + 1;
      headers.push(
        `Q${n} Student Answer`,
        `Q${n} Correct Answer`,
        `Q${n} Marks Obtained`,
        `Q${n} Time Spent (s)`
      );
    });
  } else {
    synthesizedKeys.forEach((qKey) => {
      headers.push(
        `${qKey} Student Answer`,
        `${qKey} Marks Obtained`,
        `${qKey} Time Spent (s)`
      );
    });
  }

  const rows: string[][] = [headers];

  for (const sub of submissions) {
    const resolvedClan =
      (sub.clanName || '').trim() ||
      rosterClanByKey.get(sub.registerNumber.trim().toLowerCase()) ||
      (sub.studentEmail ? rosterClanByKey.get(sub.studentEmail.trim().toLowerCase()) : '') ||
      '';
    const row: string[] = [
      sub.id,
      sub.studentName,
      sub.registerNumber,
      resolvedClan,
      sub.studentEmail || '',
      sub.studentPhone || '',
      sub.startedAt,
      sub.submittedAt || '',
      String(sub.totalTimeSpentSeconds),
      String(sub.totalMarksObtained),
      String(sub.maxMarks),
      String(sub.percentage),
      sub.passed ? 'Pass' : 'Below Threshold',
      sub.evaluationStatus,
    ];

    const isSubSubset =
      typeof exam.randomQuestionLimit === 'number' &&
      Number.isFinite(exam.randomQuestionLimit) &&
      exam.randomQuestionLimit >= 1 &&
      exam.randomQuestionLimit < exam.questions.length &&
      Object.keys(sub.answers || {}).length > 0 &&
      Object.keys(sub.answers || {}).length < exam.questions.length;

    if (exam.questions.length > 0) {
      exam.questions.forEach((q, qIdx) => {
        const rec = getSubmissionAnswerForQuestion(sub, q, qIdx);
        if (isSubSubset && !rec) {
          row.push('Not Served', formatCorrectAnswer(q), 'N/A', '0');
          return;
        }
        row.push(
          formatStudentAnswer(q, sub, qIdx),
          formatCorrectAnswer(q),
          rec?.marksAwarded !== null && rec?.marksAwarded !== undefined
            ? String(rec.marksAwarded)
            : 'Pending',
          String(rec?.timeSpentSeconds ?? 0)
        );
      });
    } else {
      for (const qKey of synthesizedKeys) {
        const rec = sub.answers[qKey];
        const disp = !rec
          ? 'Not Served'
          : rec.textAnswer?.trim()
            ? rec.textAnswer.trim()
            : rec.evaluationState === 'auto_correct'
              ? 'Marked Correct in DataBase'
              : rec.evaluationState === 'auto_incorrect'
                ? 'Wrong (Marked Wrong in DataBase)'
                : 'Unanswered';
        row.push(
          disp,
          rec?.marksAwarded !== null && rec?.marksAwarded !== undefined
            ? String(rec.marksAwarded)
            : rec
              ? 'Pending'
              : 'N/A',
          String(rec?.timeSpentSeconds ?? 0)
        );
      }
    }

    rows.push(row);
  }

  return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
}
