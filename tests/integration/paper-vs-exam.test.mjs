import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { bundleEntry } from '../helpers/bundle.mjs';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.BroadcastChannel = class {
  addEventListener() {}
  removeEventListener() {}
  postMessage() {}
  close() {}
};

const { staticStore, compareMasterAndSlotQuestions } = await import(
  pathToFileURL(
    bundleEntry('frontend/src/services/storage/staticStore.ts', 'staticStore-paper-vs-exam.mjs')
  ).href
);

function resetStorage() {
  store.clear();
}

const sampleQuestions = [
  {
    id: 'q-1',
    type: 'single_choice',
    topic: 'Logical Reasoning',
    prompt: 'What comes next in 2, 4, 8, 16, ...?',
    options: [
      { id: 'a', text: '24' },
      { id: 'b', text: '32' },
    ],
    correctOptionIds: ['b'],
    marks: 2,
    negativeMarks: 0.5,
    order: 1,
  },
  {
    id: 'q-2',
    type: 'true_false',
    topic: 'Computer Science',
    prompt: 'HTTP uses TCP by default.',
    options: [
      { id: 't', text: 'True' },
      { id: 'f', text: 'False' },
    ],
    correctOptionIds: ['t'],
    marks: 1,
    negativeMarks: 0,
    order: 2,
  },
];

test('creating a Question Paper keeps questions and paper rules separate from exam locks and rosters', () => {
  resetStorage();

  const paper = staticStore.createExam({
    paperRole: 'paper',
    sessionMode: 'exam',
    title: 'Aptitude Master Set A',
    testCode: 'PAP-101',
    subject: 'Aptitude',
    durationMinutes: 45,
    passingPercentage: 50,
    shuffleQuestions: true,
    randomizeOptions: true,
    showTopicToStudent: true,
    showResultToStudent: true,
    questions: sampleQuestions,
    // Even if security flags/students were accidentally passed on a clean paper, createExam keeps paper clean
    geoLockEnabled: true,
    geoLatitude: 13.08,
    geoLongitude: 80.27,
    passcodeLockEnabled: true,
    examPasscode: 'SECRET',
    allowedStudents: [{ name: 'Alice', registerNumber: 'REG01' }],
  });

  assert.equal(paper.paperRole, 'paper');
  assert.equal(paper.subSheetName, undefined);
  assert.deepEqual(paper.allowedStudents, []);
  assert.equal(paper.timeLockEnabled, false);
  assert.equal(paper.geoLockEnabled, false);
  assert.equal(paper.geoLatitude, undefined);
  assert.equal(paper.passcodeLockEnabled, false);
  assert.equal(paper.examPasscode, undefined);
  assert.equal(paper.questions.length, 2);
  assert.equal(paper.totalMarks, 3);
});

test('scheduling an Exam from an existing Paper attaches location, passcode, schedule, and roster to the Session only', () => {
  resetStorage();

  const paper = staticStore.createExam({
    paperRole: 'paper',
    title: 'DSA Midterm Bank',
    testCode: 'DSA-202',
    subject: 'Data Structures',
    durationMinutes: 60,
    passingPercentage: 40,
    questions: sampleQuestions,
  });

  const session = staticStore.createSlotFromPaper(paper.id, {
    slotName: 'Batch A Morning',
    sessionMode: 'exam',
    testCode: 'DSA-202-S1',
    examDate: '2026-12-20',
    windowStart: '09:00',
    windowEnd: '10:30',
    timeLockEnabled: true,
    geoLockEnabled: true,
    geoLatitude: 12.9716,
    geoLongitude: 77.5946,
    geoRadiusMeters: 150,
    passcodeLockEnabled: true,
    examPasscode: 'HALL202',
    allowedStudents: [
      { name: 'Riya Sharma', registerNumber: '22CS001', email: 'riya@uni.edu' },
      { name: 'Arjun Nair', registerNumber: '22CS002', email: 'arjun@uni.edu' },
    ],
  });

  assert.equal(session.paperRole, 'slot');
  assert.equal(session.sessionMode, 'exam');
  assert.equal(session.parentPaperId, paper.id);
  assert.equal(session.parentPaperTestCode, 'DSA-202');
  assert.equal(session.slotName, 'Batch A Morning');
  assert.equal(session.timeLockEnabled, true);
  assert.equal(session.geoLockEnabled, true);
  assert.equal(session.geoRadiusMeters, 150);
  assert.equal(session.passcodeLockEnabled, true);
  assert.equal(session.examPasscode, 'HALL202');
  assert.equal(session.allowedStudents.length, 2);
  assert.ok(session.subSheetName && session.subSheetName.length > 0);
  assert.equal(compareMasterAndSlotQuestions(paper.questions, session.questions).hasChanges, false);

  const refreshedPaper = staticStore.getAdminExam(paper.id);
  assert.equal(refreshedPaper.subSheetName, undefined);
  assert.deepEqual(refreshedPaper.allowedStudents, []);
});

test('creating a Paper and multiple Exam / Live Quiz slots together links all sessions cleanly', () => {
  resetStorage();

  const paper = staticStore.createExam({
    paperRole: 'paper',
    title: 'Cloud Systems Quiz Bank',
    testCode: 'CLD-301',
    subject: 'Cloud Computing',
    durationMinutes: 20,
    passingPercentage: 60,
    questions: sampleQuestions,
  });

  const morningSlot = staticStore.createSlotFromPaper(paper.id, {
    slotName: 'Slot 1',
    sessionMode: 'exam',
    testCode: 'CLD-301-S1',
    examDate: '2026-12-21',
    windowStart: '10:00',
    windowEnd: '11:00',
    timeLockEnabled: true,
    allowedStudents: [{ name: 'Student 1', registerNumber: 'CLD01', email: 's1@uni.edu' }],
  });

  const liveQuizSlot = staticStore.createSlotFromPaper(paper.id, {
    slotName: 'Arena Live Quiz',
    sessionMode: 'live_quiz',
    testCode: 'CLD-301-LQ1',
    examDate: '2026-12-21',
    windowStart: '14:00',
    windowEnd: '15:00',
    timeLockEnabled: false,
    passcodeLockEnabled: true,
    examPasscode: 'QUIZ77',
    allowedStudents: [
      { name: 'Student 2', registerNumber: 'CLD02', email: 's2@uni.edu', clanName: 'Titans' },
      { name: 'Student 3', registerNumber: 'CLD03', email: 's3@uni.edu', clanName: 'Valkyrie' },
    ],
  });

  assert.equal(morningSlot.parentPaperId, paper.id);
  assert.equal(liveQuizSlot.parentPaperId, paper.id);
  assert.equal(liveQuizSlot.sessionMode, 'live_quiz');
  assert.equal(liveQuizSlot.allowedStudents[0].clanName, 'Titans');
  assert.notEqual(morningSlot.subSheetName, liveQuizSlot.subSheetName);

  const allExams = staticStore.listAdminExams();
  assert.equal(allExams.length, 3);
  const children = allExams.filter((e) => e.paperRole === 'slot' && e.parentPaperId === paper.id);
  assert.equal(children.length, 2);
});

test('hydrating conducted legacy Exam_Logbook rows preserves subSheetName and classifies them as Exam Sessions, not clean Papers', () => {
  resetStorage();

  const conductedRes = staticStore.hydrateExamFromDriveConfig(
    {
      testCode: 'LEG-401',
      examName: 'Conducted Legacy Midterm',
      facultyId: 'FAC09',
      facultyName: 'Dr. Nair',
      createdDate: '2026-03-01',
      examDate: '2026-03-10',
      scheduleWindow: '09:00 - 11:00',
      totalMarks: 20,
      eligibleStudents: 15,
      attended: 12,
      notAppeared: 3,
      averageMark: 14.5,
      highestMark: 19,
      googleDocName: 'LEG-401_Doc',
      googleDocId: 'doc-401',
      configFileId: 'cfg-401',
      resultTabName: 'LegacyMidterm_2026-03-10_0900-1100_FAC09',
      distributionType: 'HTML',
    },
    null
  );

  assert.equal(conductedRes.exam.paperRole, 'slot');
  assert.equal(conductedRes.exam.subSheetName, 'LegacyMidterm_2026-03-10_0900-1100_FAC09');

  const cleanPaperRes = staticStore.hydrateExamFromDriveConfig(
    {
      testCode: 'PAP-402',
      examName: 'Pure Question Bank',
      facultyId: 'FAC09',
      facultyName: 'Dr. Nair',
      createdDate: '2026-03-02',
      examDate: '',
      scheduleWindow: '',
      totalMarks: 10,
      eligibleStudents: 0,
      attended: 0,
      notAppeared: 0,
      averageMark: 0,
      highestMark: 0,
      googleDocName: 'PAP-402_Doc',
      googleDocId: 'doc-402',
      configFileId: 'cfg-402',
      resultTabName: '',
      distributionType: 'HTML',
      paperRole: 'paper',
    },
    { paperRole: 'paper', subject: 'Algorithms', questions: sampleQuestions }
  );

  assert.equal(cleanPaperRes.exam.paperRole, 'paper');
  assert.equal(cleanPaperRes.exam.subSheetName, undefined);

  const all = staticStore.listAdminExams();
  const isExaminationRecord = (ex) =>
    ex.paperRole === 'slot' ||
    ex.sessionMode === 'live_quiz' ||
    Boolean((ex.subSheetName || '').trim()) ||
    (ex.allowedStudents?.length || 0) > 0 ||
    (ex.logbookAttended || 0) > 0 ||
    (ex.submissionCount || 0) > 0;

  const examsOnly = all.filter(isExaminationRecord);
  const papersOnly = all.filter((ex) => !isExaminationRecord(ex));

  assert.equal(examsOnly.length, 1);
  assert.equal(examsOnly[0].testCode, 'LEG-401');
  assert.equal(papersOnly.length, 1);
  assert.equal(papersOnly[0].testCode, 'PAP-402');
});
