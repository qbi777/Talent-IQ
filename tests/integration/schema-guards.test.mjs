import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { REPO_ROOT } from '../helpers/bundle.mjs';

const EXPECTED_LOGBOOK = [
  'Test Code',
  'Exam Name',
  'Faculty ID',
  'Faculty Name',
  'Created Date',
  'Exam Date',
  'Start Time / End Time',
  'Total Marks',
  'Eligible Students',
  'Attended',
  'Not Appeared',
  'Average Mark',
  'Highest Mark',
  'Google Doc Name',
  'Google Doc ID',
  'Config File ID',
  'Result Tab Name',
  'Distribution Type',
  'Time Lock',
  'Location Lock',
  'Latitude',
  'Longitude',
  'Radius (m)',
  'Passcode Lock',
  'Faculty Passcode',
  'Paper Role',
  'Parent Test Code',
  'Slot Name',
  'Session Mode',
];

const EXPECTED_DELETION = [
  'Deleted At',
  'Entity Type',
  'Test Code',
  'Title / Exam Name',
  'Slot Name',
  'Parent Test Code',
  'Deleted By Name',
  'Deleted By ID',
  'Deleted By Email',
  'Deleted By Role',
  'Department',
  'Result Tab Name',
  'Eligible Students',
  'Attended Submissions',
  'Drive Cleaned',
  'Details / Cascade Note',
];

function extractArray(src, varName) {
  const start = src.indexOf(`var ${varName} = [`);
  assert.ok(start >= 0, `${varName} declaration not found`);
  const end = src.indexOf('];', start);
  assert.ok(end > start, `${varName} terminator not found`);
  const body = src.slice(start, end);
  return [...body.matchAll(/'([^']*)'/g)].map((m) => m[1]);
}

const configSrc = fs.readFileSync(path.join(REPO_ROOT, 'apps-script/Config.gs'), 'utf8');

test('Exam_Logbook headers are exactly the contracted 29 columns in order', () => {
  const headers = extractArray(configSrc, 'LOGBOOK_HEADERS');
  assert.equal(headers.length, 29);
  assert.deepEqual(headers, EXPECTED_LOGBOOK);
});

test('Deletion_Log headers are exactly the contracted 16 columns in order', () => {
  const headers = extractArray(configSrc, 'DELETION_LOG_HEADERS');
  assert.equal(headers.length, 16);
  assert.deepEqual(headers, EXPECTED_DELETION);
});

test('backend identity constants are unchanged', () => {
  assert.ok(configSrc.includes("var SCRIPT_VERSION = 'dynamic-19';"));
  assert.ok(configSrc.includes("'11myebPkSwxz-uYo-hRx60FcuhuhnVx1OVLGKIQkozGg'"));
  assert.ok(configSrc.includes("'1g3cCkhEKuBypVkAkKVTxVw6GqJ21VHQwq9uGUVVLMUg'"));
  assert.ok(configSrc.includes("'DemoDepartmentName01'"));
  assert.ok(configSrc.includes("'1BRCYQYxs8sKu8SN0QbeiaYy6nGS4YlY_'"));
  assert.ok(configSrc.includes("var DELETION_LOG_TAB_NAME = 'Deletion_Log';"));
});

test('frontend duplicates of backend IDs still match', () => {
  const fe = fs.readFileSync(
    path.join(REPO_ROOT, 'frontend/src/services/integrations/googleSheetsService.ts'),
    'utf8'
  );
  assert.ok(fe.includes("'11myebPkSwxz-uYo-hRx60FcuhuhnVx1OVLGKIQkozGg'"));
  assert.ok(fe.includes("'1BRCYQYxs8sKu8SN0QbeiaYy6nGS4YlY_'"));
  assert.ok(fe.includes("'1g3cCkhEKuBypVkAkKVTxVw6GqJ21VHQwq9uGUVVLMUg'"));
  assert.ok(fe.includes("department: 'DemoDepartmentName01'"));
});

test('buildCanonicalHeaders constructs the exact canonical result-tab order', () => {
  const modelSrc = fs.readFileSync(path.join(REPO_ROOT, 'apps-script/Model.gs'), 'utf8');
  const start = modelSrc.indexOf('function buildCanonicalHeaders');
  assert.ok(start >= 0, 'buildCanonicalHeaders not found in Model.gs');
  const rest = modelSrc.slice(start);
  const fnEnd = rest.search(/\n}\r?\n/);
  assert.ok(fnEnd > 0, 'buildCanonicalHeaders end not found');
  const fnText = rest.slice(0, fnEnd + 3);
  // Evaluate the real Apps Script function text (it is dependency-free).
  const buildCanonicalHeaders = new Function(`${fnText}\nreturn buildCanonicalHeaders;`)();

  assert.deepEqual(buildCanonicalHeaders(['Q02', 'Q01']), [
    'Student Name',
    'Student Mail',
    'Student ID',
    'Clan Name',
    'Q01',
    'Q01_Type',
    'Q01_Time',
    'Q02',
    'Q02_Type',
    'Q02_Time',
    'Total Mark',
    'Time Taken',
    'Start Time',
    'End Time',
    'Device Name',
    'Browser Name',
    'Proctoring Status',
    'Live Status',
    'Sync Seq',
    'Last Synced',
    'Rank',
  ]);

  assert.deepEqual(buildCanonicalHeaders([]), [
    'Student Name',
    'Student Mail',
    'Student ID',
    'Clan Name',
    'Total Mark',
    'Time Taken',
    'Start Time',
    'End Time',
    'Device Name',
    'Browser Name',
    'Proctoring Status',
    'Live Status',
    'Sync Seq',
    'Last Synced',
    'Rank',
  ]);
});
