import * as XLSX from 'xlsx';
import type { Exam, ExamStatistics, Question, Submission } from '../types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function triggerBlobDownload(filename: string, content: BlobPart, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function formatStudentAnswerForExport(question: Question, submission: Submission): string {
  const rec = submission.answers[question.id];
  if (!rec) return '';
  if (question.type === 'short_answer' || question.type === 'descriptive') {
    return rec.textAnswer || '';
  }
  const map = new Map(question.options.map((o) => [o.id, o.text]));
  return (rec.selectedOptionIds || []).map((id) => map.get(id) || id).join('; ');
}

function formatCorrectAnswerForExport(question: Question): string {
  if (question.type === 'short_answer' || question.type === 'descriptive') {
    return question.correctTextAnswer || question.gradingRubric || 'Manual Evaluation';
  }
  const map = new Map(question.options.map((o) => [o.id, o.text]));
  return (question.correctOptionIds || []).map((id) => map.get(id) || id).join('; ');
}

export function downloadExamJson(exam: Exam): void {
  const safeSlug = exam.slug.replace(/[^a-z0-9-_]/gi, '_');
  triggerBlobDownload(
    `${safeSlug}-question-paper.json`,
    JSON.stringify(exam, null, 2),
    'application/json;charset=utf-8'
  );
}

export function downloadSubmissionReceiptJson(
  examSlug: string,
  submission: Submission
): void {
  const safeSlug = examSlug.replace(/[^a-z0-9-_]/gi, '_');
  const safeReg = submission.registerNumber.replace(/[^a-z0-9-_]/gi, '_');
  triggerBlobDownload(
    `${safeSlug}-${safeReg}-submission.json`,
    JSON.stringify(submission, null, 2),
    'application/json;charset=utf-8'
  );
}

export function downloadExamPaperHtml(exam: Exam): void {
  const safeSlug = exam.slug.replace(/[^a-z0-9-_]/gi, '_');
  const questionBlocks = exam.questions
    .map((q, idx) => {
      const optionsHtml =
        q.options.length > 0
          ? `<ul style="list-style:none;padding-left:0;margin:8px 0;">${q.options
              .map((opt, optIdx) => {
                const letter = String.fromCharCode(65 + optIdx);
                const isCorrect = q.correctOptionIds.includes(opt.id);
                return `<li style="padding:4px 0;color:${isCorrect ? '#166534' : '#1d1d1f'};font-weight:${isCorrect ? '600' : '400'};">${letter}. ${escapeHtml(opt.text)}${isCorrect ? ' [Correct]' : ''}</li>`;
              })
              .join('')}</ul>`
          : '';

      const safeImageSrc =
        q.imageUrl && /^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(q.imageUrl)
          ? q.imageUrl
          : '';
      const imageHtml = safeImageSrc
        ? `<div style="margin:10px 0;"><img src="${safeImageSrc}" alt="${escapeHtml(q.imageName || `Question ${idx + 1} figure`)}" style="max-width:100%;max-height:320px;border-radius:8px;border:1px solid #e5e7eb;" /></div>`
        : '';

      const keyHtml = q.correctTextAnswer
        ? `<p style="margin:6px 0;color:#166534;"><strong>Reference Key:</strong> ${escapeHtml(q.correctTextAnswer)}</p>`
        : '';
      const rubricHtml = q.gradingRubric
        ? `<p style="margin:6px 0;color:#4b5563;"><strong>Evaluation Rubric:</strong> ${escapeHtml(q.gradingRubric)}</p>`
        : '';
      const explanationHtml = q.explanation
        ? `<p style="margin:6px 0;color:#1d4ed8;"><strong>Explanation:</strong> ${escapeHtml(q.explanation)}</p>`
        : '';

      return `
        <section style="border:1px solid #e5e7eb;border-radius:12px;padding:16px;margin-bottom:14px;">
          <p style="margin:0 0 6px;font-size:12px;color:#6e6e73;text-transform:uppercase;">Question ${idx + 1}${q.topic ? ` &middot; ${escapeHtml(q.topic)}` : ''} &middot; ${escapeHtml(q.type.replace('_', ' '))} &middot; ${q.marks} Marks${q.negativeMarks ? ` (-${q.negativeMarks} Negative)` : ''}</p>
          <p style="margin:0 0 8px;font-size:15px;font-weight:600;color:#1d1d1f;">${escapeHtml(q.prompt || '(Untitled Question)')}</p>
          ${imageHtml}
          ${optionsHtml}
          ${keyHtml}
          ${rubricHtml}
          ${explanationHtml}
        </section>
      `;
    })
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(exam.title)} - Question Paper</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1d1d1f; max-width: 820px; margin: 36px auto; padding: 0 20px; line-height: 1.5; }
    h1 { margin-bottom: 4px; }
    .meta { color: #6e6e73; font-size: 13px; margin-bottom: 20px; border-bottom: 1px solid #e5e7eb; padding-bottom: 14px; }
  </style>
</head>
<body>
  <h1>${escapeHtml(exam.title)}${exam.testCode ? ` (${escapeHtml(exam.testCode)})` : ''}</h1>
  <div class="meta">
    <strong>Subject:</strong> ${escapeHtml(exam.subject)} &middot;
    <strong>Duration:</strong> ${exam.durationMinutes} min &middot;
    <strong>Total Marks:</strong> ${exam.totalMarks} &middot;
    <strong>Pass Threshold:</strong> ${exam.passingPercentage}%
  </div>
  ${exam.description ? `<p>${escapeHtml(exam.description)}</p>` : ''}
  ${exam.instructions ? `<p><strong>Candidate Instructions:</strong> ${escapeHtml(exam.instructions)}</p>` : ''}
  <hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0;" />
  ${questionBlocks}
</body>
</html>`;

  triggerBlobDownload(`${safeSlug}-question-paper.html`, html, 'text/html;charset=utf-8');
}

export function downloadResultsWorkbook(
  exam: Exam,
  submissions: Submission[],
  statistics: ExamStatistics
): void {
  const safeSlug = exam.slug.replace(/[^a-z0-9-_]/gi, '_');

  const summaryHeader: Array<string | number> = [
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
    const qNum = idx + 1;
    summaryHeader.push(
      `Q${qNum} Student Answer`,
      `Q${qNum} Correct Answer`,
      `Q${qNum} Marks Obtained`,
      `Q${qNum} Time Spent (s)`
    );
  });

  const summaryRows: Array<Array<string | number>> = [summaryHeader];
  for (const sub of submissions) {
    const row: Array<string | number> = [
      sub.id,
      sub.studentName,
      sub.registerNumber,
      sub.studentEmail || '',
      sub.studentPhone || '',
      sub.startedAt,
      sub.submittedAt || '',
      sub.totalTimeSpentSeconds,
      sub.totalMarksObtained,
      sub.maxMarks,
      sub.percentage,
      sub.passed ? 'Pass' : 'Needs Review',
      sub.evaluationStatus,
    ];

    for (const q of exam.questions) {
      const rec = sub.answers[q.id];
      row.push(
        formatStudentAnswerForExport(q, sub),
        formatCorrectAnswerForExport(q),
        rec?.marksAwarded !== null && rec?.marksAwarded !== undefined ? rec.marksAwarded : 'Pending',
        rec?.timeSpentSeconds ?? 0
      );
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
