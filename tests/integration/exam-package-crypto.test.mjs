import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { bundleEntry } from '../helpers/bundle.mjs';
import {
  decryptStage1,
  decryptStage2Logbook,
  decryptStage2Region,
  decryptStage3,
} from '../helpers/decryptors.mjs';

const sec = await import(
  pathToFileURL(bundleEntry('exam-runner/src/security/examPackageSecurity.ts', 'security.mjs')).href
);

function todayYmd() {
  const now = new Date();
  const p2 = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`;
}

const payload = {
  credentials: {
    scriptUrl: 'https://script.google.com/macros/s/TEST/exec',
    deploymentId: 'd1',
    spreadsheetId: 's1',
  },
  examMeta: {
    testCode: 'TEST01',
    examName: 'Demo Exam',
    examDate: todayYmd(),
    slotNo: '00-23',
    facultyId: 'FAC01',
    targetSheet: 'Sheet1',
    durationMinutes: 30,
    randomizeQuestions: false,
    randomizeOptions: false,
    timeLockEnabled: false,
    sessionMode: 'exam',
    windowStart: '00:00',
    windowEnd: '23:59',
    windowDate: todayYmd(),
  },
  allowedStudents: [{ studentId: 'S1', email: 'a@b.c', name: 'Stu One' }],
  questions: [
    {
      id: 'Q01',
      typeOf: 'General',
      question: '2+2?',
      marks: 5,
      options: [
        { id: 'A', text: '4' },
        { id: 'B', text: '5' },
      ],
      correctOption: 'A',
    },
  ],
};

test('Stage 1 open-access round trip', async () => {
  const out = await sec.encryptExamMasterString(payload, undefined, undefined, false);
  assert.deepEqual(decryptStage1(out), payload);
});

test('Stage 1 time-locked round trip (current minute inside window)', async () => {
  const out = await sec.encryptExamMasterString(payload, undefined, undefined, true);
  assert.deepEqual(decryptStage1(out), payload);
});

test('Stage 3 passcode round trip', async () => {
  const out = await sec.encryptExamMasterString(
    payload,
    undefined,
    { enabled: true, passcode: 'abcd1234' },
    false
  );
  const shell = decryptStage1(out);
  assert.equal(shell.stage3Required, true);
  assert.deepEqual(decryptStage3(shell.stage3Envelope, 'abcd1234'), payload);
});

test('incorrect passcode is rejected', async () => {
  const out = await sec.encryptExamMasterString(
    payload,
    undefined,
    { enabled: true, passcode: 'abcd1234' },
    false
  );
  const shell = decryptStage1(out);
  assert.throws(() => decryptStage3(shell.stage3Envelope, 'wrong-passcode'));
});

test('Stage 2 logbook envelope round trip with secret-free shell', async () => {
  const out = await sec.encryptExamMasterString(
    payload,
    { enabled: true, latitude: 13.0827, longitude: 80.2707, radiusMeters: 200 },
    undefined,
    false
  );
  const shell = decryptStage1(out);
  assert.equal(shell.stage2Required, true);
  assert.equal(shell.gateLookup.testCode, 'TEST01');
  assert.equal(shell.gateLookup.targetSheet, 'Sheet1');
  assert.ok(!('latitude' in shell.gateLookup) && !('longitude' in shell.gateLookup));
  assert.deepEqual(decryptStage2Logbook(shell.stage2Envelope, 'TEST01', 13.0827, 80.2707), payload);
});

test('Stage 2 logbook envelope rejects wrong coordinates', async () => {
  const out = await sec.encryptExamMasterString(
    payload,
    { enabled: true, latitude: 13.0827, longitude: 80.2707 },
    undefined,
    false
  );
  const shell = decryptStage1(out);
  assert.throws(() => decryptStage2Logbook(shell.stage2Envelope, 'TEST01', 13.09, 80.27));
});

test('composed geo + passcode encryption decrypts layer by layer', async () => {
  const out = await sec.encryptExamMasterString(
    payload,
    { enabled: true, latitude: 13.0827, longitude: 80.2707 },
    { enabled: true, passcode: 'pw99zz' },
    false
  );
  const s1 = decryptStage1(out);
  const s2 = decryptStage2Logbook(s1.stage2Envelope, 'TEST01', 13.0827, 80.2707);
  assert.equal(s2.stage3Required, true);
  assert.deepEqual(decryptStage3(s2.stage3Envelope, 'pw99zz'), payload);
});

test('retained region-cell Stage 2 envelope round trips', async () => {
  const env = await sec.encryptStage2LocationEnvelope(payload, 13.0827, 80.2707, 200);
  assert.deepEqual(
    decryptStage2Region(env, sec.enumerateRegionCells, 13.0827, 80.2707, 200),
    payload
  );
});
