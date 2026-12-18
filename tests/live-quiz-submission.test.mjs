// Regression tests for the Live Quiz empty-submission / ranking bug.
//
// Covers:
//   1. A valid student submission is accepted.
//   2. A submission with missing student identity is rejected (no sheet row).
//   3. An unanswered question in a valid submission is accepted.
//   4. An empty (blank-identity) submission is never ranked.
//   5. A valid student's rank stays correct when invalid records exist.
//   6. Duplicate callbacks for the same student collapse to a single record.
//
// Run with: npm test   (node --test tests/live-quiz-submission.test.mjs)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  hasValidStudentIdentity,
  sheetRowHasStudentIdentity,
} from '../frontend/src/services/submissionIdentity.ts';

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// ---------- Load the real Apps Script server code ----------
function loadCodeGs(extraGlobals = {}) {
  const sandbox = { console, ...extraGlobals };
  vm.createContext(sandbox);

  const appScriptFiles = [
    'Config.gs',
    'Model.gs',
    'Utility.gs',
    'Processor.gs',
    'Code.gs',
  ];

  for (const file of appScriptFiles) {
    const codePath = path.join(repoRoot, 'apps-script', file);
    const code = fs.readFileSync(codePath, 'utf8');
    vm.runInContext(code, sandbox, { filename: file });
  }

  return sandbox;
}

// ---------- Minimal Google Sheet mock ----------
function makeMockSheet(grid) {
  const sheet = {
    _grid: grid.map((r) => r.slice()),
    getLastRow() {
      return this._grid.length;
    },
    getLastColumn() {
      return this._grid.reduce((m, r) => Math.max(m, r.length), 0);
    },
    getRange(row, col, numRows, numCols) {
      const self = this;
      const rows = numRows === undefined ? 1 : numRows;
      const cols = numCols === undefined ? 1 : numCols;
      const ensure = (r, c) => {
        while (self._grid.length < r) self._grid.push([]);
        while (self._grid[r - 1].length < c) self._grid[r - 1].push('');
      };
      return {
        getValues() {
          const out = [];
          for (let i = 0; i < rows; i++) {
            const r = [];
            for (let j = 0; j < cols; j++) {
              r.push(self._grid[row - 1 + i]?.[col - 1 + j] ?? '');
            }
            out.push(r);
          }
          return out;
        },
        getValue() {
          return self._grid[row - 1]?.[col - 1] ?? '';
        },
        setValues(vals) {
          vals.forEach((vr, i) => {
            vr.forEach((v, j) => {
              ensure(row + i, col + j);
              self._grid[row - 1 + i][col - 1 + j] = v;
            });
          });
        },
        setValue(v) {
          ensure(row, col);
          self._grid[row - 1][col - 1] = v;
        },
      };
    },
    deleteRow(n) {
      this._grid.splice(n - 1, 1);
    },
    appendRow(r) {
      this._grid.push(r.slice());
    },
    getSheetId() {
      return 1;
    },
    getName() {
      return 'MockTab';
    },
    setFrozenRows() {},
  };
  return sheet;
}

function rowFor(headers, obj) {
  return headers.map((h) => (obj[h] !== undefined ? obj[h] : ''));
}

const VALID = {
  'Student Name': 'Asha Tester',
  'Student Mail': 'asha@example.com',
  'Student ID': 'S1TEST',
  'Clan Name': 'Falcons',
  'Total Mark': 0,
  'Time Taken': 30,
  'Start Time': '2026-01-01 09:00:00',
  'End Time': '2026-01-01 09:00:30',
  'Device Name': 'Windows',
  'Browser Name': 'Chrome 120',
  'Proctoring Status': 'Normal',
  'Live Status': 'Submitted',
  'Sync Seq': 10,
  'Last Synced': '2026-01-01T09:00:30.000Z',
  Rank: '',
};

const BLANK = {
  'Student Name': '',
  'Student Mail': '',
  'Student ID': '',
  'Clan Name': '',
  'Total Mark': 0,
  'Time Taken': 0,
  'Start Time': '2026-01-01 09:00:00',
  'End Time': '2026-01-01 09:00:05',
  'Device Name': 'Windows',
  'Browser Name': 'Chrome 120',
  'Proctoring Status': 'Normal',
  'Live Status': 'Submitted',
  'Sync Seq': 11,
  'Last Synced': '2026-01-01T09:00:35.000Z',
  Rank: '',
};

// ---------- 1. Valid student submission accepted ----------
test('valid student identity is accepted', () => {
  assert.equal(
    hasValidStudentIdentity({ name: 'Asha Tester', email: 'asha@example.com', id: 'S1TEST' }),
    true
  );
  assert.equal(
    sheetRowHasStudentIdentity({
      studentName: VALID['Student Name'],
      studentMail: VALID['Student Mail'],
      studentId: VALID['Student ID'],
    }),
    true
  );
});

test('valid submitted sheet row counts as attended (server)', () => {
  const ctx = loadCodeGs();
  const headers = ctx.buildCanonicalHeaders(['Q01']);
  const row = rowFor(headers, { ...VALID, Q01: 'Correct (A)', Q01_Type: 'General', Q01_Time: 30, 'Total Mark': 1 });
  assert.equal(ctx.isRowAttendedValues(row, headers), true);
});

// ---------- 2. Missing student identity rejected ----------
test('missing student identity is invalid (frontend helper)', () => {
  assert.equal(hasValidStudentIdentity({ name: '', email: '', id: '' }), false);
  assert.equal(hasValidStudentIdentity({ name: '  ', email: null, id: undefined }), false);
  assert.equal(hasValidStudentIdentity(null), false);
  assert.equal(hasValidStudentIdentity(undefined), false);
  assert.equal(sheetRowHasStudentIdentity({ studentName: '', studentMail: '', studentId: '' }), false);
  assert.equal(sheetRowHasStudentIdentity(null), false);
});

test('blank-identity row is never attended (server)', () => {
  const ctx = loadCodeGs();
  const headers = ctx.buildCanonicalHeaders(['Q01']);
  const row = rowFor(headers, { ...BLANK, Q01: 'Unanswered' });
  assert.equal(ctx.hasStudentIdentityValues('', '', ''), false);
  assert.equal(ctx.isRowValidStudentIdentityServer(row, headers), false);
  assert.equal(ctx.isRowAttendedValues(row, headers), false);
});

test('doPost rejects a submission with no student identity and writes no row', () => {
  const insertedSheets = [];
  const mockSS = {
    getId: () => 'FAKE_SHEET_ID',
    getName: () => 'MockDepartment',
    getSheetByName: () => null,
    insertSheet: (name) => {
      insertedSheets.push(name);
      return makeMockSheet([]);
    },
  };
  const ctx = loadCodeGs({
    LockService: {
      getScriptLock: () => ({ waitLock() {}, releaseLock() {} }),
    },
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: () => null, setProperty() {} }),
    },
    SpreadsheetApp: {
      openById: () => mockSS,
      getActiveSpreadsheet: () => mockSS,
    },
    ContentService: {
      MimeType: { JSON: 'application/json', JAVASCRIPT: 'text/javascript' },
      createTextOutput(s) {
        return {
          _s: s,
          setMimeType() {
            return this;
          },
          getContent() {
            return this._s;
          },
        };
      },
    },
  });

  const payload = {
    action: 'liveQuizSync',
    isFinalSubmit: false,
    sessionMode: 'live_quiz',
    spreadsheetId: 'FAKE_SHEET_ID',
    subSheetName: 'LiveTab',
    targetSheet: 'LiveTab',
    submissionId: 'QZ-TEST-BLANK',
    student: { name: '', email: '', id: '', rawId: '' },
    questionOrder: ['Q01'],
    answers: { Q01: 'Unanswered' },
    totalMark: 0,
    timeTaken: 0,
    startTime: '2026-01-01 09:00:00',
    deviceName: 'Windows',
    browserName: 'Chrome 120',
  };
  const res = ctx.doPost({ parameter: { payload: JSON.stringify(payload) } });
  const body = JSON.parse(res.getContent());
  assert.equal(body.ok, false);
  assert.equal(body.invalidStudent, true);
  assert.equal(body.saved, false);
  // No exam tab may be created for a rejected blank submission.
  assert.deepEqual(insertedSheets, []);
});

// ---------- 3. Unanswered question in a valid submission accepted ----------
test('valid submission with an unanswered question is still accepted', () => {
  const ctx = loadCodeGs();
  const headers = ctx.buildCanonicalHeaders(['Q01']);
  const row = rowFor(headers, { ...VALID, Q01: 'Unanswered', 'Total Mark': 0 });
  // Identity is present, so the row is a legitimate attended submission
  // even though the single question was left unanswered.
  assert.equal(ctx.hasStudentIdentityValues(VALID['Student Name'], VALID['Student Mail'], VALID['Student ID']), true);
  assert.equal(ctx.isRowAttendedValues(row, headers), true);
});

// ---------- 4 + 5. Ranking excludes blank rows; valid rank stays correct ----------
test('blank row gets no rank and valid student keeps Rank 1 (tie-break case)', () => {
  const ctx = loadCodeGs();
  const headers = ctx.buildCanonicalHeaders(['Q01']);
  const rankIdx = headers.indexOf('Rank');
  // Valid student scored 0 with 30s taken; blank row has 0s taken.
  // Before the fix the blank row won the time tie-break for Rank 1.
  const blankRow = rowFor(headers, { ...BLANK, Q01: 'Unanswered' });
  const validRow = rowFor(headers, { ...VALID, Q01: 'Unanswered' });
  const sheet = makeMockSheet([headers, blankRow, validRow]);
  ctx.updateSheetRanks(sheet);
  assert.equal(sheet._grid[1][rankIdx], '');
  assert.equal(sheet._grid[2][rankIdx], 1);
});

test('blank row gets no rank and valid student keeps Rank 1 (scored case)', () => {
  const ctx = loadCodeGs();
  const headers = ctx.buildCanonicalHeaders(['Q01']);
  const rankIdx = headers.indexOf('Rank');
  const blankRow = rowFor(headers, { ...BLANK, Q01: 'Unanswered' });
  const validRow = rowFor(headers, { ...VALID, Q01: 'Correct (A)', 'Total Mark': 5 });
  const sheet = makeMockSheet([headers, blankRow, validRow]);
  ctx.updateSheetRanks(sheet);
  assert.equal(sheet._grid[1][rankIdx], '');
  assert.equal(sheet._grid[2][rankIdx], 1);
});

test('ranking order for valid students is preserved (mark desc, then time asc)', () => {
  const ctx = loadCodeGs();
  const headers = ctx.buildCanonicalHeaders(['Q01']);
  const rankIdx = headers.indexOf('Rank');
  const slow = rowFor(headers, { ...VALID, 'Student ID': 'SLOW1', 'Total Mark': 5, 'Time Taken': 90, Q01: 'Correct (A)' });
  const fast = rowFor(headers, { ...VALID, 'Student ID': 'FAST1', 'Total Mark': 5, 'Time Taken': 20, Q01: 'Correct (A)' });
  const sheet = makeMockSheet([headers, slow, fast]);
  ctx.updateSheetRanks(sheet);
  assert.equal(sheet._grid[2][rankIdx], 1); // fast
  assert.equal(sheet._grid[1][rankIdx], 2); // slow
});

// ---------- 6. Duplicate callbacks collapse to one record ----------
test('duplicate rows for the same student consolidate to a single record', () => {
  const ctx = loadCodeGs();
  const headers = ctx.buildCanonicalHeaders(['Q01']);
  const markIdx = headers.indexOf('Total Mark');
  const qIdx = headers.indexOf('Q01');
  const first = rowFor(headers, {
    ...VALID,
    Q01: 'Wrong (B)',
    'Total Mark': 0,
    'Live Status': 'In Progress',
    'End Time': '',
  });
  const dup = rowFor(headers, {
    ...VALID,
    Q01: 'Correct (A)',
    'Total Mark': 1,
    'Live Status': 'Submitted',
  });
  const sheet = makeMockSheet([headers, first, dup]);
  const primary = ctx.consolidateStudentRowsToSingleRow(sheet, VALID['Student ID'], VALID['Student Mail']);
  assert.equal(primary, 2);
  assert.equal(sheet._grid.length, 2); // header + single consolidated row
  assert.equal(sheet._grid[1][markIdx], 1);
  assert.equal(sheet._grid[1][qIdx], 'Correct (A)');
});

// ---------- 7. Final submission payload is saved end-to-end (Bug 2) ----------
function makeSubmissionHarness(initialRows = [], { lockThrows = false } = {}) {
  const headers = loadCodeGs().buildCanonicalHeaders(['Q01']);
  const sheet = makeMockSheet([headers, ...initialRows.map((r) => rowFor(headers, r))]);
  const logSheet = makeMockSheet([['Test Code']]);
  const propsStore = {};
  let logbookId = '';
  const deptSS = {
    getId: () => 'FAKE_SHEET_ID',
    getName: () => 'MockDepartment',
    getSheetByName: (name) => (name === 'LiveTab' ? sheet : null),
    insertSheet: () => makeMockSheet([]),
    getSheets: () => [sheet],
    deleteSheet: () => {},
  };
  const logSS = {
    getId: () => 'LOGBOOK_ID',
    getName: () => 'Exam_Logbook',
    getSheetByName: (name) => (name === 'Exam_Logbook' ? logSheet : null),
    insertSheet: () => makeMockSheet([]),
    getSheets: () => [logSheet],
  };
  const ctx = loadCodeGs({
    LockService: {
      getScriptLock: () => ({
        waitLock() {
          if (lockThrows) throw new Error('Lock timeout');
        },
        releaseLock() {},
      }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (k in propsStore ? propsStore[k] : null),
        setProperty: (k, v) => {
          propsStore[k] = v;
        },
      }),
    },
    SpreadsheetApp: {
      openById: (id) => (id === logbookId ? logSS : deptSS),
      getActiveSpreadsheet: () => deptSS,
    },
    CacheService: {
      getScriptCache: () => ({ get: () => null, put: () => {} }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json', JAVASCRIPT: 'text/javascript' },
      createTextOutput(s) {
        return {
          _s: s,
          setMimeType() {
            return this;
          },
          getContent() {
            return this._s;
          },
        };
      },
    },
  });
  logbookId = ctx.EXAM_LOGBOOK_SPREADSHEET_ID;
  return { ctx, sheet, headers, propsStore };
}

function baseSubmissionPayload(overrides = {}) {
  return {
    action: 'submitExam',
    isFinalSubmit: true,
    clientFinalized: true,
    allowUpsertOnResubmit: true,
    upsertByStudent: true,
    liveStatus: 'Submitted',
    syncSeq: 100,
    liveStepSeq: 1,
    sessionMode: 'live_quiz',
    targetRowNumber: 0,
    markedRowNumber: 0,
    testCode: 'T1',
    submissionId: 'QZ-TEST-FINAL',
    spreadsheetId: 'FAKE_SHEET_ID',
    spreadsheetName: 'MockDepartment',
    targetSheet: 'LiveTab',
    subSheetName: 'LiveTab',
    examName: 'Live',
    examDate: '2026-01-01',
    slotNo: '09:00-10:00',
    facultyId: 'F1',
    student: { name: 'Max', email: 'max@example.com', id: 'S1', rawId: 'S1', clanName: 'Falcons' },
    clanName: 'Falcons',
    questionOrder: ['Q01'],
    servedQuestionIds: ['Q01'],
    answers: { Q01: 'Correct (A)' },
    selectedOptions: { Q01: 'A' },
    questionTypes: { Q01: 'General' },
    questionTimes: { Q01: 12 },
    totalMark: 1,
    maxMarks: 1,
    timeTaken: 12,
    startTime: '2026-01-01 09:00:00',
    endTime: '2026-01-01 09:00:12',
    submittedAt: '2026-01-01T09:00:12.000Z',
    deviceName: 'Windows',
    browserName: 'Chrome',
    ...overrides,
  };
}

const SUBMITTED_ROW = {
  'Student Name': 'Max',
  'Student Mail': 'max@example.com',
  'Student ID': 'S1',
  'Clan Name': 'Falcons',
  Q01: 'Correct (A)',
  Q01_Type: 'General',
  Q01_Time: 12,
  'Total Mark': 1,
  'Time Taken': 12,
  'Start Time': '2026-01-01 09:00:00',
  'End Time': '2026-01-01 09:00:12',
  'Device Name': 'Windows',
  'Browser Name': 'Chrome',
  'Proctoring Status': 'Normal',
  'Live Status': 'Submitted',
  'Sync Seq': 100,
  'Last Synced': '2026-01-01T09:00:12.000Z',
  Rank: '',
};

test('final payload saves answer, mark, times, End Time and sets SUB_SAVED', () => {
  const { ctx, sheet, propsStore } = makeSubmissionHarness();
  const res = ctx.doPost({ parameter: { payload: JSON.stringify(baseSubmissionPayload()) } });
  const body = JSON.parse(res.getContent());
  assert.equal(body.ok, true);
  assert.equal(body.saved, true);
  assert.equal(propsStore['SUB_QZ-TEST-FINAL'], 'SAVED');
  assert.equal(sheet._grid.length, 2);
  const row = sheet._grid[1];
  const at = (h) => row[sheet._grid[0].indexOf(h)];
  assert.equal(at('Q01'), 'Correct (A)');
  assert.equal(at('Total Mark'), 1);
  assert.equal(at('Q01_Time'), 12);
  assert.equal(at('Time Taken'), 12);
  assert.equal(at('End Time'), '2026-01-01 09:00:12');
  assert.equal(at('Live Status'), 'Submitted');
});

test('non-final sync cannot overwrite a finalized row with zeros', () => {
  const { ctx, sheet } = makeSubmissionHarness([SUBMITTED_ROW]);
  const res = ctx.doPost({
    parameter: {
      payload: JSON.stringify(
        baseSubmissionPayload({
          action: 'liveQuizSync',
          isFinalSubmit: false,
          liveStatus: 'In Progress',
          syncSeq: 200,
          answers: { Q01: 'Unanswered' },
          selectedOptions: {},
          totalMark: 0,
          timeTaken: 0,
          questionTimes: { Q01: 0 },
          endTime: '',
          submittedAt: '',
        })
      ),
    },
  });
  const body = JSON.parse(res.getContent());
  assert.equal(body.skippedFinalized, true);
  const row = sheet._grid[1];
  const at = (h) => row[sheet._grid[0].indexOf(h)];
  assert.equal(at('Q01'), 'Correct (A)');
  assert.equal(at('Total Mark'), 1);
  assert.equal(at('Q01_Time'), 12);
  assert.equal(at('Time Taken'), 12);
  assert.equal(at('End Time'), '2026-01-01 09:00:12');
  assert.equal(at('Live Status'), 'Submitted');
});

test('non-final sync cannot zero out an in-progress correct row', () => {
  const inProgress = { ...SUBMITTED_ROW, 'Live Status': 'In Progress', 'End Time': '' };
  const { ctx, sheet } = makeSubmissionHarness([inProgress]);
  const res = ctx.doPost({
    parameter: {
      payload: JSON.stringify(
        baseSubmissionPayload({
          action: 'liveQuizSync',
          isFinalSubmit: false,
          liveStatus: 'In Progress',
          syncSeq: 200,
          answers: { Q01: 'Unanswered' },
          selectedOptions: {},
          totalMark: 0,
          timeTaken: 0,
          questionTimes: { Q01: 0 },
          endTime: '',
          submittedAt: '',
        })
      ),
    },
  });
  const body = JSON.parse(res.getContent());
  assert.equal(body.ok, true);
  const row = sheet._grid[1];
  const at = (h) => row[sheet._grid[0].indexOf(h)];
  assert.equal(at('Q01'), 'Correct (A)');
  assert.equal(at('Total Mark'), 1);
  assert.equal(at('Q01_Time'), 12);
  assert.equal(at('Time Taken'), 12);
});

test('doPost lock timeout returns JSON busy response instead of throwing', () => {
  const { ctx, sheet } = makeSubmissionHarness([], { lockThrows: true });
  const res = ctx.doPost({ parameter: { payload: JSON.stringify(baseSubmissionPayload()) } });
  const body = JSON.parse(res.getContent());
  assert.equal(body.ok, false);
  assert.equal(body.busy, true);
  assert.equal(sheet._grid.length, 1); // header only, nothing written
});

// ---------- 8. Roster sync never inserts a blank-identity row (Bug 1) ----------
test('syncStudentRosterRowsToSheet skips blank-identity students', () => {
  const ctx = loadCodeGs();
  const headers = ctx.buildCanonicalHeaders(['Q01']);
  const sheet = makeMockSheet([headers]);
  const res = ctx.syncStudentRosterRowsToSheet(sheet, [
    { name: '', email: '', studentId: '', registerNumber: '' },
    { name: 'Max', email: 'max@example.com', studentId: 'S1', clanName: 'Falcons' },
  ]);
  assert.equal(res.added, 1);
  assert.equal(sheet._grid.length, 2);
  assert.equal(sheet._grid[1][headers.indexOf('Student Name')], 'Max');
});

// ---------- 9. Generated live-quiz HTML uses the fixed sync pipeline ----------
test('live quiz html: dirty-only heartbeat, long POST timeouts, extended confirmation polling', async () => {
const { buildLiveQuizHtml } = await import('../frontend/src/features/live-quizzes/services/liveQuizHtmlEngine.ts');  const html = buildLiveQuizHtml({ encryptedMaster: 'x', opaqueFileToken: 'tok', payload: {} });
  // No unconditional ~1s heartbeat flood; periodic keepalive is 15s, answers sync on dirty.
  assert.ok(!html.includes('nowMs - lastLiveSyncSentAt >= 950'));
  assert.ok(html.includes('nowMs - lastLiveSyncSentAt >= 15000'));
  assert.ok(html.includes('liveDirty ? "live_dirty_sync" : "live_periodic_sync"'));
  // Client must not abort POSTs while the server may still be queued on the script lock.
  assert.ok(html.includes('postToDb(scriptUrl, snap.payload, 30000)'));
  assert.ok(html.includes('postToDb(scriptUrl, activeFinalRecord.payload, 60000)'));
  // Confirmation polls long enough for a queued server execution to set SUB_SAVED.
  assert.ok(html.includes('var delays = [900, 1600, 2500, 4000, 7000, 12000]'));
});
