import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { bundleModules } from '../helpers/bundle.mjs';

const mod = await import(
  pathToFileURL(
    bundleModules(
      [
        { as: 'grading', path: 'packages/core/src/grading/EvaluationEngine.ts' },
        { as: 'marks', path: 'packages/core/src/grading/MarkCalculation.ts' },
      ],
      'grading.mjs'
    )
  ).href
);
const { evaluateSubmissionAgainstExam, applyManualGradesToSubmission } = mod.grading;
const { getEffectiveExamTotalMarks } = mod.marks;

const q = (over) => ({
  id: 'q1',
  type: 'single_choice',
  topic: 'Math',
  prompt: '2+2?',
  options: [
    { id: 'a', text: '4' },
    { id: 'b', text: '5' },
  ],
  correctOptionIds: ['a'],
  marks: 5,
  negativeMarks: 1,
  order: 1,
  ...over,
});

const exam = (questions, over = {}) => ({
  id: 'exam1',
  subject: 'Math',
  passingPercentage: 40,
  sessionMode: 'exam',
  questions,
  totalMarks: questions.reduce((s, x) => s + (x.marks || 0), 0),
  ...over,
});

const rec = (questionId, over = {}) => ({
  questionId,
  selectedOptionIds: [],
  textAnswer: '',
  timeSpentSeconds: 0,
  flagged: false,
  marksAwarded: null,
  isCorrect: null,
  evaluationState: 'unanswered',
  ...over,
});

const submission = (answers, over = {}) => ({
  id: 'sub1',
  examId: 'exam1',
  studentName: 'Stu',
  registerNumber: 'S1',
  status: 'submitted',
  source: 'local',
  answers,
  totalTimeSpentSeconds: 0,
  totalMarksObtained: 0,
  maxMarks: 0,
  percentage: 0,
  passed: false,
  evaluationStatus: 'auto_graded',
  startedAt: '2026-01-01T09:00:00.000Z',
  ...over,
});

test('single choice: correct answer earns full marks', () => {
  const out = evaluateSubmissionAgainstExam(
    exam([q({})]),
    submission({ q1: rec('q1', { selectedOptionIds: ['a'] }) })
  );
  assert.equal(out.answers.q1.marksAwarded, 5);
  assert.equal(out.answers.q1.evaluationState, 'auto_correct');
  assert.equal(out.totalMarksObtained, 5);
  assert.equal(out.maxMarks, 5);
  assert.equal(out.percentage, 100);
  assert.equal(out.passed, true);
});

test('single choice: wrong answer applies negative marking', () => {
  const out = evaluateSubmissionAgainstExam(
    exam([q({})]),
    submission({ q1: rec('q1', { selectedOptionIds: ['b'] }) })
  );
  assert.equal(out.answers.q1.marksAwarded, -1);
  assert.equal(out.answers.q1.evaluationState, 'auto_incorrect');
  assert.equal(out.totalMarksObtained, -1);
  assert.equal(out.percentage, 0); // clamped at 0
  assert.equal(out.passed, false);
});

test('single choice: unanswered earns zero without negative marking', () => {
  const out = evaluateSubmissionAgainstExam(exam([q({})]), submission({ q1: rec('q1') }));
  assert.equal(out.answers.q1.marksAwarded, 0);
  assert.equal(out.answers.q1.evaluationState, 'unanswered');
});

test('live quiz mode: wrong answer carries no negative penalty', () => {
  const out = evaluateSubmissionAgainstExam(
    exam([q({})], { sessionMode: 'live_quiz' }),
    submission({ q1: rec('q1', { selectedOptionIds: ['b'] }) })
  );
  assert.equal(out.answers.q1.marksAwarded, 0);
  assert.equal(out.answers.q1.evaluationState, 'auto_incorrect');
});

test('multiple choice: exact set matches regardless of order', () => {
  const mq = q({
    id: 'q2',
    type: 'multiple_choice',
    correctOptionIds: ['a', 'c'],
    options: [
      { id: 'a', text: '1' },
      { id: 'b', text: '2' },
      { id: 'c', text: '3' },
    ],
    marks: 4,
    negativeMarks: 1,
  });
  const out = evaluateSubmissionAgainstExam(
    exam([mq]),
    submission({ q2: rec('q2', { selectedOptionIds: ['c', 'a'] }) })
  );
  assert.equal(out.answers.q2.marksAwarded, 4);
  assert.equal(out.answers.q2.evaluationState, 'auto_correct');
});

test('multiple choice: partial set is incorrect with negative marking', () => {
  const mq = q({
    id: 'q2',
    type: 'multiple_choice',
    correctOptionIds: ['a', 'c'],
    options: [
      { id: 'a', text: '1' },
      { id: 'b', text: '2' },
      { id: 'c', text: '3' },
    ],
    marks: 4,
    negativeMarks: 1,
  });
  const out = evaluateSubmissionAgainstExam(
    exam([mq]),
    submission({ q2: rec('q2', { selectedOptionIds: ['a'] }) })
  );
  assert.equal(out.answers.q2.marksAwarded, -1);
  assert.equal(out.answers.q2.evaluationState, 'auto_incorrect');
});

test('short answer: exact text (case-insensitive) auto-grades correct', () => {
  const sq = q({
    id: 'q3',
    type: 'short_answer',
    options: [],
    correctOptionIds: [],
    correctTextAnswer: 'Paris',
    marks: 3,
    negativeMarks: 0,
  });
  const out = evaluateSubmissionAgainstExam(
    exam([sq]),
    submission({ q3: rec('q3', { textAnswer: '  paris ' }) })
  );
  assert.equal(out.answers.q3.marksAwarded, 3);
  assert.equal(out.answers.q3.evaluationState, 'auto_correct');
});

test('short answer: non-matching text stays pending_manual', () => {
  const sq = q({
    id: 'q3',
    type: 'short_answer',
    options: [],
    correctOptionIds: [],
    correctTextAnswer: 'Paris',
    marks: 3,
    negativeMarks: 0,
  });
  const out = evaluateSubmissionAgainstExam(
    exam([sq]),
    submission({ q3: rec('q3', { textAnswer: 'London' }) })
  );
  assert.equal(out.answers.q3.marksAwarded, null);
  assert.equal(out.answers.q3.evaluationState, 'pending_manual');
  assert.equal(out.evaluationStatus, 'pending_manual');
});

test('descriptive: any text stays pending_manual', () => {
  const dq = q({ id: 'q4', type: 'descriptive', options: [], correctOptionIds: [], marks: 5, negativeMarks: 0 });
  const out = evaluateSubmissionAgainstExam(
    exam([dq]),
    submission({ q4: rec('q4', { textAnswer: 'An essay.' }) })
  );
  assert.equal(out.answers.q4.evaluationState, 'pending_manual');
  assert.equal(out.evaluationStatus, 'pending_manual');
});

test('pass boundary: percentage exactly at passingPercentage passes', () => {
  const e = exam(
    [q({ id: 'q1' }), q({ id: 'q2', prompt: '3+3?', marks: 5 })],
    { passingPercentage: 50 }
  );
  const out = evaluateSubmissionAgainstExam(
    e,
    submission({
      q1: rec('q1', { selectedOptionIds: ['a'] }),
      q2: rec('q2'),
    })
  );
  assert.equal(out.percentage, 50);
  assert.equal(out.passed, true);
});

test('manual grades apply and clamp to question marks', () => {
  const dq = q({ id: 'q4', type: 'descriptive', options: [], correctOptionIds: [], marks: 5, negativeMarks: 0 });
  const e = exam([dq]);
  const graded = evaluateSubmissionAgainstExam(
    e,
    submission({ q4: rec('q4', { textAnswer: 'Essay' }) })
  );
  assert.equal(graded.answers.q4.evaluationState, 'pending_manual');
  const manual = applyManualGradesToSubmission(e, graded, {
    q4: { marksAwarded: 99, evaluatorNote: 'Good' },
  });
  assert.equal(manual.answers.q4.marksAwarded, 5);
  assert.equal(manual.answers.q4.evaluationState, 'manual_graded');
});

test('getEffectiveExamTotalMarks: normal, random-limit and fallback cases', () => {
  assert.equal(getEffectiveExamTotalMarks(exam([q({ marks: 5 }), q({ id: 'q2', marks: 4 })])), 9);
  const same = [q({ marks: 5 }), q({ id: 'q2', marks: 5 }), q({ id: 'q3', marks: 5 })];
  assert.equal(getEffectiveExamTotalMarks(exam(same, { randomQuestionLimit: 2 })), 10);
  const mixed = [q({ marks: 4 }), q({ id: 'q2', marks: 6 }), q({ id: 'q3', marks: 10 })];
  assert.equal(getEffectiveExamTotalMarks(exam(mixed, { randomQuestionLimit: 1 })), 6.67);
  assert.equal(getEffectiveExamTotalMarks(exam(mixed, { randomQuestionLimit: 3 })), 20);
  assert.equal(getEffectiveExamTotalMarks({ questions: [], totalMarks: 42 }), 42);
});
