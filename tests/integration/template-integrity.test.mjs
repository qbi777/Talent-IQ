import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { REPO_ROOT } from '../helpers/bundle.mjs';

const TEMPLATE_PATH = path.join(REPO_ROOT, 'exam-runner/templates/offlineExamTemplate.ts');
const EXPECTED_FILE_SHA256 = 'a4fea71176fbd0132c6581d55389f6fc9a80b8a93a10438d9f794beab6baa9b8';
const EXPECTED_SEGMENTS = {
  OFFLINE_TEMPLATE_HEAD_META: {
    len: 657,
    sha256: 'df11077cb3f25e91c18af54d34425addc563d7122ea279e162a90718e2a47432',
  },
  OFFLINE_TEMPLATE_BODY_BEFORE_POOL: {
    len: 46802,
    sha256: 'acbd69a95e7154bef00abc6e2bb1ba052e3dc6ebee18cfef20f40d18d63ab04c',
  },
  OFFLINE_TEMPLATE_DEFAULT_POOL_B64: {
    len: 25980,
    sha256: 'c8e6497141a457787d62fd23b905c11c312d93ba8821c6d9cf555ed1daa50e64',
  },
  OFFLINE_TEMPLATE_AFTER_POOL: {
    len: 153714,
    sha256: 'a1845d253b740c0ab32ad9f72455b1c85103102bc537dc034d5cb15fe2d0a21b',
  },
};

function loadSegments() {
  const src = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(src.replace(/export const /g, 'globalThis.'), sandbox);
  return { src, sandbox };
}

test('template file SHA-256 is unchanged', () => {
  const bytes = fs.readFileSync(TEMPLATE_PATH);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), EXPECTED_FILE_SHA256);
});

test('all four decoded segment lengths and hashes are unchanged', () => {
  const { sandbox } = loadSegments();
  for (const [name, expected] of Object.entries(EXPECTED_SEGMENTS)) {
    const value = sandbox[name];
    assert.equal(typeof value, 'string', `${name} must be a string`);
    assert.equal(value.length, expected.len, `${name} length`);
    assert.equal(
      crypto.createHash('sha256').update(value, 'utf8').digest('hex'),
      expected.sha256,
      `${name} sha256`
    );
  }
});

test('segments appear in generator assembly order in the source file', () => {
  const { src } = loadSegments();
  const order = [
    'OFFLINE_TEMPLATE_HEAD_META',
    'OFFLINE_TEMPLATE_BODY_BEFORE_POOL',
    'OFFLINE_TEMPLATE_DEFAULT_POOL_B64',
    'OFFLINE_TEMPLATE_AFTER_POOL',
  ];
  let last = -1;
  for (const name of order) {
    const idx = src.indexOf(`export const ${name}`);
    assert.ok(idx > last, `${name} must follow the previous segment`);
    last = idx;
  }
});

test('segment seams match the generator/runtime contract', () => {
  const { sandbox } = loadSegments();
  assert.ok(
    sandbox.OFFLINE_TEMPLATE_BODY_BEFORE_POOL.endsWith('(function(){var _0xP="'),
    'BODY_BEFORE_POOL must open the pool string'
  );
  assert.ok(
    sandbox.OFFLINE_TEMPLATE_AFTER_POOL.startsWith('",_0xK=[107,47,145,84,195,25,126]'),
    'AFTER_POOL must close the pool string with the matching XOR key'
  );
  assert.ok(sandbox.OFFLINE_TEMPLATE_AFTER_POOL.endsWith('</script>\n</body>\n</html>'));
});

test('default pool decodes to the expected 656-entry string table', () => {
  const { sandbox } = loadSegments();
  const KEY = [107, 47, 145, 84, 195, 25, 126];
  const enc = Buffer.from(sandbox.OFFLINE_TEMPLATE_DEFAULT_POOL_B64, 'base64');
  const dec = Buffer.from(enc.map((b, j) => b ^ KEY[j % KEY.length] ^ ((j * 13) & 255)));
  const pool = JSON.parse(dec.toString('utf8'));
  assert.equal(pool.length, 656);
  // Scrubbed-at-generation defaults (buildUpdatedPoolBase64 clears these indexes):
  assert.equal(pool[3], '02:00');
  assert.equal(pool[5], '23:00');
  assert.equal(pool[7], '2026-11-25');
  assert.equal(pool[9], 'DemoDepartmentName01');
  assert.equal(pool[11], 'TalentIQ_Exam_2026-11-24_Slot01_FAC01');
  // Runner-critical entries:
  assert.equal(pool[40], 'TalentIQExamDB');
  assert.equal(pool[41], 'sessions');
  assert.equal(pool[42], 'pendingSubmissions');
  assert.equal(pool[182], 'action=status');
  assert.equal(pool[198], 'action=checkStudent');
  assert.equal(pool[359], 'submitExam');
  assert.equal(pool[644], 'action=verifyExamLocation');
  assert.equal(pool[645], 'action=getExamConfig');
});
