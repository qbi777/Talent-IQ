import type { Exam } from '../types';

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
