import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { bundleEntry } from '../helpers/bundle.mjs';
import { decryptStage1 } from '../helpers/decryptors.mjs';

// The builder transitively reads localStorage (department registry) behind try/catch
// fallbacks; provide an in-memory shim so resolution is deterministic under Node.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
// Stub BroadcastChannel: the real Node implementation keeps the event loop alive,
// which would hang the test runner after the builder bundle imports authSession.
globalThis.BroadcastChannel = class {
  addEventListener() {}
  removeEventListener() {}
  postMessage() {}
  close() {}
};

const builder = await import(
  pathToFileURL(
    bundleEntry(
      'frontend/src/features/exam-builder/services/offlineExamBuilder.ts',
      'offlineExamBuilder.mjs'
    )
  ).href
);

function todayYmd() {
  const now = new Date();
  const p2 = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`;
}

function fixtureExam(over = {}) {
  return {
    title: 'Smoke Exam',
    subject: 'Math',
    testCode: 'SMOKE01',
    examDate: todayYmd(),
    windowDate: todayYmd(),
    windowStart: '00:00',
    windowEnd: '23:59',
    facultyId: 'FAC01',
    department: 'DemoDepartmentName01',
    durationMinutes: 10,
    shuffleQuestions: false,
    randomizeOptions: false,
    showTopicToStudent: true,
    timeLockEnabled: false,
    sessionMode: 'exam',
    scriptUrl: 'https://script.google.com/macros/s/SMOKE/exec',
    spreadsheetId: 'sheet-smoke',
    deploymentId: 'dep-smoke',
    allowedStudents: [
      { registerNumber: 'S1', email: 'A@B.C', name: 'Stu One', clanName: 'Alpha' },
    ],
    questions: [
      {
        id: 'q1',
        type: 'single_choice',
        topic: 'Math',
        prompt: '2+2?',
        options: [
          { id: 'o1', text: '4' },
          { id: 'o2', text: '5' },
        ],
        correctOptionIds: ['o1'],
        marks: 5,
        negativeMarks: 1,
        order: 1,
      },
    ],
    ...over,
  };
}

function extractMaster(html) {
  const m = html.match(/<script id="EXAM_MASTER_STRING" type="text\/plain">\s*([\s\S]*?)\s*<\/script>/);
  assert.ok(m, 'EXAM_MASTER_STRING block must exist');
  return m[1];
}

test('standard exam generation assembles segments in order with scrubbed pool', async () => {
  const { html, filename, subSheetName } = await builder.buildEncryptedOfflineExamHtml(
    fixtureExam()
  );
  assert.equal(filename, 'SMOKE01-exam.html');
  assert.ok(subSheetName.length > 0);
  assert.ok(html.includes('window.SESSION_MODE = "exam"'));
  assert.ok(html.includes('Talent IQ Offline Exam Studio'));
  assert.ok(html.includes('<script id="EXAM_MASTER_STRING" type="text/plain">'));
  assert.ok(html.includes('(function(){var _0xP="'));
  assert.ok(html.includes('",_0xK=[107,47,145,84,195,25,126]'));

  const headIdx = html.indexOf('Talent IQ Offline Exam Studio');
  const masterIdx = html.indexOf('EXAM_MASTER_STRING');
  const poolOpenIdx = html.indexOf('(function(){var _0xP="');
  const poolKeyIdx = html.indexOf('",_0xK=');
  assert.ok(headIdx >= 0 && masterIdx > headIdx && poolOpenIdx > masterIdx && poolKeyIdx > poolOpenIdx);

  // The embedded pool is the scrubbed variant: schedule/department/tab defaults cleared.
  const poolB64 = html.slice(poolOpenIdx + '(function(){var _0xP="'.length, poolKeyIdx);
  const KEY = [107, 47, 145, 84, 195, 25, 126];
  const enc = Buffer.from(poolB64, 'base64');
  const pool = JSON.parse(
    Buffer.from(enc.map((b, j) => b ^ KEY[j % KEY.length] ^ ((j * 13) & 255))).toString('utf8')
  );
  assert.equal(pool.length, 656);
  assert.equal(pool[3], '');
  assert.equal(pool[5], '');
  assert.equal(pool[7], '');
  assert.equal(pool[9], '');
  assert.equal(pool[11], '');
});

test('encrypted master payload recovers the fixture bundle (standard exam)', async () => {
  const { html } = await builder.buildEncryptedOfflineExamHtml(fixtureExam());
  const recovered = decryptStage1(extractMaster(html));
  assert.equal(recovered.examMeta.testCode, 'SMOKE01');
  assert.equal(recovered.examMeta.sessionMode, 'exam');
  assert.equal(recovered.examMeta.examName, 'SmokeExam');
  assert.equal(recovered.credentials.scriptUrl, 'https://script.google.com/macros/s/SMOKE/exec');
  assert.equal(recovered.questions.length, 1);
  assert.equal(recovered.questions[0].id, 'Q01');
  assert.equal(recovered.questions[0].correctOption, 'A');
  assert.deepEqual(recovered.allowedStudents, [
    { studentId: 'S1', email: 'a@b.c', name: 'Stu One', clanName: 'Alpha' },
  ]);
});

test('live quiz generation routes to the live engine with a recoverable master', async () => {
  const { html, filename } = await builder.buildEncryptedOfflineExamHtml(
    fixtureExam({ sessionMode: 'live_quiz' })
  );
  assert.equal(filename, 'SMOKE01-live-quiz.html');
  assert.ok(html.includes('window.SESSION_MODE = "live_quiz"'));
  assert.ok(html.includes('Talent IQ Live Quiz Arena'));
  const recovered = decryptStage1(extractMaster(html));
  assert.equal(recovered.examMeta.sessionMode, 'live_quiz');
  assert.equal(recovered.examMeta.liveSyncIntervalMs, 1000);
});
