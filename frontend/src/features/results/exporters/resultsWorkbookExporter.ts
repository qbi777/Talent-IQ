import * as XLSX from 'xlsx';
import type { Exam, ExamStatistics, Question, Submission } from '../../../types';

function formatStudentAnswerForExport(question: Question, submission: Submission): string {
  const rec = submission.answers[question.id];
  if (!rec) return '';
  if (question.type === 'short_answer' || question.type === 'descriptive') {
    return rec.textAnswer || '';
  }
  const map = new Map(question.options.map((o) => [o.id, o.text]));
  const selected = (rec.selectedOptionIds || []).map((id) => map.get(id) || id);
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

function formatCorrectAnswerForExport(question: Question): string {
  if (question.type === 'short_answer' || question.type === 'descriptive') {
    return question.correctTextAnswer || question.gradingRubric || 'Manual Evaluation';
  }
  const map = new Map(question.options.map((o) => [o.id, o.text]));
  return (question.correctOptionIds || []).map((id) => map.get(id) || id).join('; ');
}

export function downloadResultsWorkbook(
  exam: Exam,
  submissions: Submission[],
  statistics: ExamStatistics
): void {
  const safeSlug = exam.slug.replace(/[^a-z0-9-_]/gi, '_');
  const rosterClanByKey = new Map<string, string>();
  for (const s of exam.allowedStudents || []) {
    if (!s.clanName?.trim()) continue;
    if (s.registerNumber) rosterClanByKey.set(s.registerNumber.trim().toLowerCase(), s.clanName.trim());
    if (s.email) rosterClanByKey.set(s.email.trim().toLowerCase(), s.clanName.trim());
  }

  const summaryHeader: Array<string | number> = [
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
      const qNum = idx + 1;
      summaryHeader.push(
        `Q${qNum} Student Answer`,
        `Q${qNum} Correct Answer`,
        `Q${qNum} Marks Obtained`,
        `Q${qNum} Time Spent (s)`
      );
    });
  } else {
    synthesizedKeys.forEach((qKey) => {
      summaryHeader.push(
        `${qKey} Student Answer`,
        `${qKey} Marks Obtained`,
        `${qKey} Time Spent (s)`
      );
    });
  }

  const summaryRows: Array<Array<string | number>> = [summaryHeader];
  for (const sub of submissions) {
    const resolvedClan =
      (sub.clanName || '').trim() ||
      rosterClanByKey.get(sub.registerNumber.trim().toLowerCase()) ||
      (sub.studentEmail ? rosterClanByKey.get(sub.studentEmail.trim().toLowerCase()) : '') ||
      '';
    const row: Array<string | number> = [
      sub.id,
      sub.studentName,
      sub.registerNumber,
      resolvedClan,
      sub.studentEmail || '',
      sub.studentPhone || '',
      sub.startedAt,
      sub.submittedAt || '',
      sub.totalTimeSpentSeconds,
      sub.totalMarksObtained,
      sub.maxMarks,
      sub.percentage,
      sub.passed ? 'Pass' : 'Below Threshold',
      sub.evaluationStatus,
    ];

    if (exam.questions.length > 0) {
      for (const q of exam.questions) {
        const rec = sub.answers[q.id];
        row.push(
          formatStudentAnswerForExport(q, sub),
          formatCorrectAnswerForExport(q),
          rec?.marksAwarded !== null && rec?.marksAwarded !== undefined ? rec.marksAwarded : 'Pending',
          rec?.timeSpentSeconds ?? 0
        );
      }
    } else {
      for (const qKey of synthesizedKeys) {
        const rec = sub.answers[qKey];
        const disp = !rec
          ? 'Unanswered'
          : rec.textAnswer?.trim()
            ? rec.textAnswer.trim()
            : rec.evaluationState === 'auto_correct'
              ? 'Marked Correct in DataBase'
              : rec.evaluationState === 'auto_incorrect'
                ? 'Wrong (Marked Wrong in DataBase)'
                : 'Unanswered';
        row.push(
          disp,
          rec?.marksAwarded !== null && rec?.marksAwarded !== undefined ? rec.marksAwarded : 'Pending',
          rec?.timeSpentSeconds ?? 0
        );
      }
    }
    summaryRows.push(row);
  }

  const analyticsRows: Array<Array<string | number>> = [
    [
      'Question #',
      'Type',
      'Question Prompt',
      'Max Marks',
      'Average Marks',
      'Accuracy (%)',
      'Avg Time Spent (s)',
      'Attempts',
    ],
    ...statistics.questionStats.map((qs) => [
      `Q${qs.order}`,
      qs.type,
      qs.prompt,
      qs.maxMarks,
      qs.averageMarks,
      qs.accuracyPercent,
      qs.averageTimeSeconds,
      qs.attemptCount,
    ]),
  ];

  const wb = XLSX.utils.book_new();
  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  const analyticsSheet = XLSX.utils.aoa_to_sheet(analyticsRows);
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary Results');
  XLSX.utils.book_append_sheet(wb, analyticsSheet, 'Question Analytics');
  XLSX.writeFile(wb, `${safeSlug}-results.xlsx`);
}
