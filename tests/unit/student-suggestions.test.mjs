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

const {
  buildHistoricalStudentSuggestions,
  filterHistoricalStudentSuggestions,
} = await import(
  pathToFileURL(
    bundleEntry(
      'frontend/src/features/students/utils/studentSuggestions.ts',
      'studentSuggestions.mjs'
    )
  ).href
);

const { staticStore } = await import(
  pathToFileURL(
    bundleEntry('frontend/src/services/storage/staticStore.ts', 'staticStore-student-suggest.mjs')
  ).href
);

test('merges student details across exams, submissions, and sheet directory while preserving phone and clan', () => {
  const suggestions = buildHistoricalStudentSuggestions({
    exams: [
      {
        id: 'ex-old',
        slug: 'ex-old',
        title: 'Midterm DSA',
        subject: 'DSA',
        description: '',
        instructions: '',
        durationMinutes: 60,
        passingPercentage: 40,
        status: 'open',
        distributionType: 'html',
        shuffleQuestions: true,
        randomizeOptions: true,
        showResultToStudent: true,
        examDate: '2026-10-10',
        questions: [],
        totalMarks: 20,
        allowedStudents: [
          {
            id: 's1',
            name: 'Aarav Sharma',
            registerNumber: '22CS001',
            email: 'aarav.sharma@uni.edu',
            phoneNumber: '+91 9876543210',
            clanName: 'Falcon',
          },
        ],
        createdByEmail: '',
        createdByName: 'Admin',
        createdAt: '2026-10-10T08:00:00.000Z',
        updatedAt: '2026-10-10T09:00:00.000Z',
      },
    ],
    submissions: [
      {
        id: 'sub-1',
        examId: 'ex-old',
        studentName: 'Aarav Sharma',
        registerNumber: '22CS-001',
        studentEmail: 'aarav.sharma@uni.edu',
        status: 'submitted',
        evaluationStatus: 'auto_graded',
        startedAt: '2026-10-10T10:00:00.000Z',
        submittedAt: '2026-10-10T10:45:00.000Z',
        totalTimeSpentSeconds: 2700,
        answers: {},
        totalMarksObtained: 18,
        maxMarks: 20,
        percentage: 90,
        passed: true,
        source: 'sheet_sync',
      },
    ],
    sheetDirectory: [
      {
        name: 'Meera Krishnan',
        registerNumber: '22CS002',
        email: 'meera.k@uni.edu',
        clanName: 'Phoenix',
        sourceLabel: 'Aptitude Quiz · Batch B',
        examDate: '2026-11-01',
        lastSeenAt: Date.parse('2026-11-01T11:00:00.000Z'),
      },
    ],
  });

  assert.equal(suggestions.length, 2);

  const meera = suggestions.find((s) => s.registerNumber === '22CS002');
  assert.ok(meera);
  assert.equal(meera.name, 'Meera Krishnan');
  assert.equal(meera.clanName, 'Phoenix');

  const aarav = suggestions.find((s) => s.email === 'aarav.sharma@uni.edu');
  assert.ok(aarav);
  assert.equal(aarav.phoneNumber, '+91 9876543210');
  assert.equal(aarav.clanName, 'Falcon');
  assert.equal(aarav.sourcesCount, 2);
});

test('keeps distinct students sharing the same name when register numbers differ and ranks matches', () => {
  const suggestions = buildHistoricalStudentSuggestions({
    exams: [
      {
        id: 'ex-1',
        slug: 'ex-1',
        title: 'Cloud Systems',
        subject: 'Cloud',
        description: '',
        instructions: '',
        durationMinutes: 30,
        passingPercentage: 40,
        status: 'open',
        distributionType: 'html',
        shuffleQuestions: true,
        randomizeOptions: true,
        showResultToStudent: true,
        examDate: '2026-11-05',
        questions: [],
        totalMarks: 10,
        allowedStudents: [
          {
            id: 'a1',
            name: 'Rahul Kumar',
            registerNumber: '22CS011',
            email: 'rahul.cs@uni.edu',
            phoneNumber: '9000011111',
          },
          {
            id: 'a2',
            name: 'Rahul Kumar',
            registerNumber: '22ME045',
            email: 'rahul.me@uni.edu',
            phoneNumber: '9000022222',
          },
        ],
        createdByEmail: '',
        createdByName: 'Admin',
        createdAt: '2026-11-05T09:00:00.000Z',
        updatedAt: '2026-11-05T09:00:00.000Z',
      },
    ],
    submissions: [],
  });

  assert.equal(suggestions.length, 2);

  const currentRoster = [
    {
      id: 'existing',
      name: 'Rahul Kumar',
      registerNumber: '22CS011',
      email: 'rahul.cs@uni.edu',
      phoneNumber: '9000011111',
    },
  ];

  const ranked = filterHistoricalStudentSuggestions(
    suggestions,
    { name: 'Rahul', activeField: 'name' },
    currentRoster,
    10
  );

  assert.equal(ranked.length, 2);
  // Student not yet in roster ranks ahead of the already-rostered match
  assert.equal(ranked[0].registerNumber, '22ME045');
  assert.equal(ranked[0].alreadyInRoster, false);
  assert.equal(ranked[1].registerNumber, '22CS011');
  assert.equal(ranked[1].alreadyInRoster, true);
});

test('staticStore caches un-attended sheet rosterRows for historical student suggestions', () => {
  store.clear();

  const session = staticStore.createExam({
    paperRole: 'slot',
    title: 'Database Systems',
    slotName: 'Morning Slot',
    testCode: 'DBMS-01',
    examDate: '2026-12-01',
    questions: [],
  });

  staticStore.mergeRemoteSheetSubmissions(
    session.id,
    [
      {
        rowNumber: 2,
        studentName: 'Priya Nair',
        studentMail: 'priya.nair@uni.edu',
        studentId: '23DB001',
        clanName: 'Orion',
        totalMark: 18,
        timeTaken: 300,
        startTime: '2026-12-01T09:00:00Z',
        endTime: '2026-12-01T09:05:00Z',
        deviceName: 'Web',
        browserName: 'Chrome',
        liveStatus: 'Submitted',
        rank: '1',
        answers: { Q01: 'A' },
        questionTimes: { Q01: 15 },
      },
    ],
    true,
    [
      {
        rowNumber: 2,
        studentName: 'Priya Nair',
        studentMail: 'priya.nair@uni.edu',
        studentId: '23DB001',
        clanName: 'Orion',
        totalMark: 18,
        timeTaken: 300,
        startTime: '2026-12-01T09:00:00Z',
        endTime: '2026-12-01T09:05:00Z',
        deviceName: 'Web',
        browserName: 'Chrome',
        liveStatus: 'Submitted',
        rank: '1',
        answers: { Q01: 'A' },
        questionTimes: { Q01: 15 },
      },
      {
        rowNumber: 3,
        studentName: 'Karthik Raja',
        studentMail: 'karthik.raja@uni.edu',
        studentId: '23DB002',
        clanName: 'Vortex',
        totalMark: 0,
        timeTaken: 0,
        startTime: '',
        endTime: '',
        deviceName: '',
        browserName: '',
        liveStatus: 'Not Appeared',
        rank: '',
        answers: {},
        questionTimes: {},
      },
    ]
  );

  const history = staticStore.listHistoricalStudents();
  assert.equal(history.length, 2);
  const karthik = history.find((s) => s.registerNumber === '23DB002');
  assert.ok(karthik);
  assert.equal(karthik.name, 'Karthik Raja');
  assert.equal(karthik.email, 'karthik.raja@uni.edu');
  assert.equal(karthik.clanName, 'Vortex');
});
