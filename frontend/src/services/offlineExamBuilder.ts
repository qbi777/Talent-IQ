import type { Exam, Question } from '../types';
import {
  buildSubSheetName,
  formatCompactHHMM,
  getDepartmentSheetConfig,
  resolveActiveScriptUrl,
  sanitizeSheetSegment,
} from './googleSheetsService';
import {
  OFFLINE_TEMPLATE_AFTER_POOL,
  OFFLINE_TEMPLATE_BODY_BEFORE_POOL,
  OFFLINE_TEMPLATE_DEFAULT_POOL_B64,
  OFFLINE_TEMPLATE_HEAD_META,
} from './offlineExamTemplate';
import { buildLiveQuizHtml } from './liveQuizHtmlEngine';

interface OfflineOptionPayload {
  id: string;
  text: string;
}

interface OfflineQuestionPayload {
  id: string;
  typeOf: string;
  question: string;
  imageDataUri?: string;
  imageName?: string;
  marks: number;
  options: OfflineOptionPayload[];
  correctOption: string;
  explanation?: string;
}

interface OfflineAllowedStudentPayload {
  studentId: string;
  email: string;
  name: string;
  clanName?: string;
}

export interface OfflineExamBundlePayload {
  credentials: {
    scriptUrl: string;
    deploymentId: string;
    spreadsheetId: string;
    spreadsheetName?: string;
  };
  examMeta: {
    testCode?: string;
    examName: string;
    examDate: string;
    slotNo: string;
    facultyId: string;
    targetSheet?: string;
    durationMinutes: number;
    randomizeQuestions: boolean;
    randomQuestionLimit?: number;
    randomizeOptions: boolean;
    showTopicToStudent?: boolean;
    timeLockEnabled?: boolean;
    sessionMode?: 'exam' | 'live_quiz';
    liveSyncIntervalMs?: number;
    windowStart: string;
    windowEnd: string;
    windowDate: string;
    googleDocId?: string;
    configFileId?: string;
  };
  allowedStudents: OfflineAllowedStudentPayload[];
  questions: OfflineQuestionPayload[];
}

const POOL_XOR_KEY = [107, 47, 145, 84, 195, 25, 126];
const DATA_KEY_DOMAIN = 'TIQ_DATA_V3|';
const TIME_KDF_ROUNDS = 128;

export const GEO_GRID_STEP = 0.0005;
const GEO_KDF_ITERATIONS = 1000;
const GEO_KDF_PREFIX = 'TIQ_LOC_V1|';
const GEO_AAD_PREFIX = 'TIQ-GEO-V1';
const GEO_LOGBOOK_KEY_PREFIX = 'TIQ-GEO-KEY-V1|';
const GEO_LOGBOOK_AAD_PREFIX = 'TIQ-GEO-V2|';

export const PASS_KDF_ITERATIONS = 15000;
const PASS_KDF_PREFIX = 'TIQ_PASS_V1|';
const PASS_AAD_PREFIX = 'TIQ-PASS-V1';

export interface OfflineGeoSecurityConfig {
  enabled: boolean;
  latitude?: number;
  longitude?: number;
  radiusMeters?: number;
}

export interface OfflinePasscodeSecurityConfig {
  enabled: boolean;
  passcode?: string;
}

function getWebCrypto(): Crypto {
  if (typeof globalThis !== 'undefined' && globalThis.crypto) {
    return globalThis.crypto;
  }
  if (typeof window !== 'undefined' && window.crypto) {
    return window.crypto;
  }
  throw new Error('Web Crypto API is unavailable in this environment.');
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Sync(input: Uint8Array): Uint8Array {
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  const msgLen = input.length;
  const bitLen = msgLen * 8;
  const paddedLen = Math.ceil((msgLen + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(input);
  padded[msgLen] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a0 = h[0], b0 = h[1], c0 = h[2], d0 = h[3];
    let e0 = h[4], f0 = h[5], g0 = h[6], h0 = h[7];
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e0, 6) ^ rotr(e0, 11) ^ rotr(e0, 25);
      const ch = (e0 & f0) ^ (~e0 & g0);
      const temp1 = (h0 + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a0, 2) ^ rotr(a0, 13) ^ rotr(a0, 22);
      const maj = (a0 & b0) ^ (a0 & c0) ^ (b0 & c0);
      const temp2 = (S0 + maj) >>> 0;
      h0 = g0;
      g0 = f0;
      f0 = e0;
      e0 = (d0 + temp1) >>> 0;
      d0 = c0;
      c0 = b0;
      b0 = a0;
      a0 = (temp1 + temp2) >>> 0;
    }
    h[0] = (h[0] + a0) >>> 0;
    h[1] = (h[1] + b0) >>> 0;
    h[2] = (h[2] + c0) >>> 0;
    h[3] = (h[3] + d0) >>> 0;
    h[4] = (h[4] + e0) >>> 0;
    h[5] = (h[5] + f0) >>> 0;
    h[6] = (h[6] + g0) >>> 0;
    h[7] = (h[7] + h0) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) {
    outView.setUint32(i * 4, h[i], false);
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function wrapBase64(b64: string, width = 96): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += width) {
    lines.push(b64.slice(i, i + width));
  }
  return lines.join('\n');
}

function jsStringLiteral(value: string): string {
  return JSON.stringify(String(value || ''));
}

function buildUpdatedPoolBase64(): string {
  const encBytes = base64ToBytes(OFFLINE_TEMPLATE_DEFAULT_POOL_B64);
  const decBytes = new Uint8Array(encBytes.length);
  for (let j = 0; j < encBytes.length; j++) {
    decBytes[j] =
      encBytes[j] ^ POOL_XOR_KEY[j % POOL_XOR_KEY.length] ^ ((j * 13) & 255);
  }
  const pool = JSON.parse(new TextDecoder().decode(decBytes)) as string[];

  // Never store schedule dates, open/close times, department, or subSheetName in the plaintext pool
  pool[3] = '';
  pool[5] = '';
  pool[7] = '';
  pool[9] = '';
  pool[11] = '';

  const plainBytes = new TextEncoder().encode(JSON.stringify(pool));
  const reEncBytes = new Uint8Array(plainBytes.length);
  for (let j = 0; j < plainBytes.length; j++) {
    reEncBytes[j] =
      plainBytes[j] ^ POOL_XOR_KEY[j % POOL_XOR_KEY.length] ^ ((j * 13) & 255);
  }
  return bytesToBase64(reEncBytes);
}

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeLongitude(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

export function enumerateRegionCells(
  latitude: number,
  longitude: number,
  radiusMeters = 200
): Array<{ gx: number; gy: number }> {
  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new Error('Valid latitude (-90 to 90) and longitude (-180 to 180) are required.');
  }

  const clampedRadius = Math.min(300, Math.max(100, Math.round(radiusMeters || 200)));
  // +42m guarantees every interior point within clampedRadius has its nearest 0.0005-deg grid cell inside the set
  const coverRadius = clampedRadius + 42;
  const latSpanDeg = coverRadius / 111320 + GEO_GRID_STEP;
  const cosLat = Math.max(0.15, Math.cos((latitude * Math.PI) / 180));
  const lonSpanDeg = coverRadius / (111320 * cosLat) + GEO_GRID_STEP;

  const minGx = Math.floor((latitude - latSpanDeg) / GEO_GRID_STEP);
  const maxGx = Math.ceil((latitude + latSpanDeg) / GEO_GRID_STEP);
  const minGy = Math.floor((longitude - lonSpanDeg) / GEO_GRID_STEP);
  const maxGy = Math.ceil((longitude + lonSpanDeg) / GEO_GRID_STEP);

  const seen = new Set<string>();
  const cells: Array<{ gx: number; gy: number }> = [];

  for (let gx = minGx; gx <= maxGx; gx++) {
    const cLat = gx * GEO_GRID_STEP;
    if (cLat < -90 || cLat > 90) continue;
    for (let gyRaw = minGy; gyRaw <= maxGy; gyRaw++) {
      const cLon = normalizeLongitude(gyRaw * GEO_GRID_STEP);
      const gy = Math.round(cLon / GEO_GRID_STEP);
      const key = `${gx},${gy}`;
      if (seen.has(key)) continue;
      if (haversineMeters(latitude, longitude, cLat, cLon) <= coverRadius) {
        seen.add(key);
        cells.push({ gx, gy });
      }
    }
  }

  if (cells.length === 0) {
    cells.push({
      gx: Math.round(latitude / GEO_GRID_STEP),
      gy: Math.round(normalizeLongitude(longitude) / GEO_GRID_STEP),
    });
  }

  return cells;
}

export async function encryptStage2LocationEnvelope(
  payload: unknown,
  latitude: number,
  longitude: number,
  radiusMeters = 200
): Promise<string> {
  const webCrypto = getWebCrypto();
  if (!webCrypto.subtle) {
    throw new Error('Web Crypto SubtleCrypto is required to build Stage 2 encrypted exams.');
  }

  const encoder = new TextEncoder();
  const cells = enumerateRegionCells(latitude, longitude, radiusMeters);
  const geoSalt = webCrypto.getRandomValues(new Uint8Array(16));
  const aesIv = webCrypto.getRandomValues(new Uint8Array(12));
  const regionDataKey = webCrypto.getRandomValues(new Uint8Array(32));

  const aad = concatBytes(encoder.encode(GEO_AAD_PREFIX), geoSalt);
  const aesKey = await webCrypto.subtle.importKey(
    'raw',
    toArrayBuffer(regionDataKey),
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );

  const plainBytes = encoder.encode(JSON.stringify(payload));
  const cipherBuffer = await webCrypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(aesIv),
      additionalData: toArrayBuffer(aad),
      tagLength: 128,
    },
    aesKey,
    toArrayBuffer(plainBytes)
  );
  const cipherWithTag = new Uint8Array(cipherBuffer);

  const saltBuf = toArrayBuffer(geoSalt);
  const entries: Uint8Array[] = await Promise.all(
    cells.map(async (cell) => {
      const pwdBytes = encoder.encode(`${GEO_KDF_PREFIX}${cell.gx},${cell.gy}`);
      const baseKey = await webCrypto.subtle.importKey(
        'raw',
        toArrayBuffer(pwdBytes),
        { name: 'PBKDF2' },
        false,
        ['deriveBits']
      );
      const bits = await webCrypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          hash: 'SHA-256',
          salt: saltBuf,
          iterations: GEO_KDF_ITERATIONS,
        },
        baseKey,
        320
      );
      const derived = new Uint8Array(bits);
      const entry = new Uint8Array(40);
      entry.set(derived.subarray(0, 8), 0);
      for (let k = 0; k < 32; k++) {
        entry[8 + k] = derived[8 + k] ^ regionDataKey[k];
      }
      return entry;
    })
  );

  const randByte = webCrypto.getRandomValues(new Uint8Array(1))[0];
  const decoyCount = 24 + (randByte % 24);
  for (let d = 0; d < decoyCount; d++) {
    entries.push(webCrypto.getRandomValues(new Uint8Array(40)));
  }

  for (let i = entries.length - 1; i > 0; i--) {
    const randU32 = webCrypto.getRandomValues(new Uint32Array(1))[0];
    const j = randU32 % (i + 1);
    const tmp = entries[i];
    entries[i] = entries[j];
    entries[j] = tmp;
  }

  const versionBuf = new Uint8Array([0x02]);
  const countBuf = new Uint8Array(2);
  new DataView(countBuf.buffer).setUint16(0, entries.length, false);
  const entryTable = concatBytes(...entries);

  const packed = concatBytes(versionBuf, geoSalt, aesIv, countBuf, entryTable, cipherWithTag);
  return bytesToBase64(packed);
}

/**
 * Encrypts the Stage 2 payload using an AES-256-GCM key derived from the
 * faculty's Exam_Logbook coordinates + exam scope ID (`TIQ-GEO-KEY-V1|...`).
 * Stores ZERO coordinates, ZERO radius, and ZERO region cells in the HTML.
 */
export async function encryptStage2LogbookEnvelope(
  payload: unknown,
  scopeId: string,
  latitude: number,
  longitude: number
): Promise<string> {
  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new Error('Valid latitude (-90 to 90) and longitude (-180 to 180) are required.');
  }

  const normalizedScope = String(scopeId || '').trim().toUpperCase();
  if (!normalizedScope) {
    throw new Error('Test Code or Target Sheet is required for Exam_Logbook location verification.');
  }

  const webCrypto = getWebCrypto();
  if (!webCrypto.subtle) {
    throw new Error('Web Crypto SubtleCrypto is required to build Stage 2 encrypted exams.');
  }

  const encoder = new TextEncoder();
  const geoSeed = `${GEO_LOGBOOK_KEY_PREFIX}${normalizedScope}|${Number(latitude).toFixed(6)}|${Number(longitude).toFixed(6)}`;
  const key32 = sha256Sync(encoder.encode(geoSeed));
  const geoSalt = webCrypto.getRandomValues(new Uint8Array(16));
  const aesIv = webCrypto.getRandomValues(new Uint8Array(12));
  const aad = concatBytes(encoder.encode(GEO_LOGBOOK_AAD_PREFIX), geoSalt);

  const aesKey = await webCrypto.subtle.importKey(
    'raw',
    toArrayBuffer(key32),
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );

  const plainBytes = encoder.encode(JSON.stringify(payload));
  const cipherBuffer = await webCrypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(aesIv),
      additionalData: toArrayBuffer(aad),
      tagLength: 128,
    },
    aesKey,
    toArrayBuffer(plainBytes)
  );
  const cipherWithTag = new Uint8Array(cipherBuffer);

  const packed = concatBytes(new Uint8Array([0x04]), geoSalt, aesIv, cipherWithTag);
  return bytesToBase64(packed);
}

/**
 * Encrypts the inner payload using a 256-bit key derived exclusively from the
 * faculty's in-person passcode via PBKDF2-HMAC-SHA256 + AES-256-GCM.
 * Zero passcode material or hash is stored in the envelope.
 */
export async function encryptStage3PasscodeEnvelope(
  payload: OfflineExamBundlePayload,
  rawPasscode: string
): Promise<string> {
  const normalizedPasscode = String(rawPasscode || '').trim();
  if (normalizedPasscode.length < 4) {
    throw new Error(
      'Faculty Passcode Security is enabled, but the passcode must be at least 4 characters long.'
    );
  }

  const webCrypto = getWebCrypto();
  if (!webCrypto.subtle) {
    throw new Error('Web Crypto SubtleCrypto is required to build Stage 3 encrypted exams.');
  }

  const encoder = new TextEncoder();
  const passSalt = webCrypto.getRandomValues(new Uint8Array(16));
  const aesIv = webCrypto.getRandomValues(new Uint8Array(12));
  const aad = concatBytes(encoder.encode(PASS_AAD_PREFIX), passSalt);

  const pwdBytes = encoder.encode(`${PASS_KDF_PREFIX}${normalizedPasscode}`);
  const baseKey = await webCrypto.subtle.importKey(
    'raw',
    toArrayBuffer(pwdBytes),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await webCrypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: toArrayBuffer(passSalt),
      iterations: PASS_KDF_ITERATIONS,
    },
    baseKey,
    256
  );

  const aesKey = await webCrypto.subtle.importKey(
    'raw',
    derivedBits,
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );

  const plainBytes = encoder.encode(JSON.stringify(payload));
  const cipherBuffer = await webCrypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(aesIv),
      additionalData: toArrayBuffer(aad),
      tagLength: 128,
    },
    aesKey,
    toArrayBuffer(plainBytes)
  );
  const cipherWithTag = new Uint8Array(cipherBuffer);

  const packed = concatBytes(new Uint8Array([0x03]), passSalt, aesIv, cipherWithTag);
  return bytesToBase64(packed);
}

function parseMinutesStrict(hhmm: string, fallback: number): number {
  const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return fallback;
  return hh * 60 + mm;
}

function normalizeDateYMD(dateStr: string): string {
  const m = String(dateStr || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return new Date().toISOString().slice(0, 10);
  const mm = String(Math.min(12, Math.max(1, Number(m[2])))).padStart(2, '0');
  const dd = String(Math.min(31, Math.max(1, Number(m[3])))).padStart(2, '0');
  return `${m[1]}-${mm}-${dd}`;
}

function addDaysYMD(dateYmd: string, deltaDays: number): string {
  const [y, m, d] = dateYmd.split('-').map((v) => Number(v));
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = String(dt.getUTCFullYear()).padStart(4, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function formatMinuteHHMM(totalMin: number): string {
  const hh = String(Math.floor(totalMin / 60) % 24).padStart(2, '0');
  const mm = String(totalMin % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function enumerateValidMinuteTokens(windowDate: string, windowStart: string, windowEnd: string): string[] {
  const baseDate = normalizeDateYMD(windowDate);
  const startM = parseMinutesStrict(windowStart, 0);
  const endM = parseMinutesStrict(windowEnd, 23 * 60 + 59);
  const tokens: string[] = [];

  if (startM <= endM) {
    for (let m = startM; m <= endM; m++) {
      tokens.push(`${baseDate}|${formatMinuteHHMM(m)}`);
    }
  } else {
    for (let m = startM; m <= 1439; m++) {
      tokens.push(`${baseDate}|${formatMinuteHHMM(m)}`);
    }
    const nextDate = addDaysYMD(baseDate, 1);
    for (let m = 0; m <= endM; m++) {
      tokens.push(`${nextDate}|${formatMinuteHHMM(m)}`);
    }
  }
  return tokens;
}

function deriveTimeSlotKeySync(fileSalt: Uint8Array, slotToken: string, encoder: TextEncoder): Uint8Array {
  let h = sha256Sync(concatBytes(fileSalt, encoder.encode(`|${slotToken}`)));
  for (let r = 1; r < TIME_KDF_ROUNDS; r++) {
    h = sha256Sync(h);
  }
  return h;
}

function encryptStage1TimeLockedObject(
  obj: unknown,
  examMeta: OfflineExamBundlePayload['examMeta'],
  timeLockEnabled = true
): string {
  const webCrypto = getWebCrypto();
  const encoder = new TextEncoder();
  const plainBytes = encoder.encode(JSON.stringify(obj));
  const fileSalt = webCrypto.getRandomValues(new Uint8Array(16));
  const dataKey = webCrypto.getRandomValues(new Uint8Array(32));

  const encKey = sha256Sync(concatBytes(encoder.encode(DATA_KEY_DOMAIN), fileSalt, dataKey));

  const cipherBytes = new Uint8Array(plainBytes.length);
  const ctrBuf = new Uint8Array(4);
  const ctrView = new DataView(ctrBuf.buffer);

  for (let block = 0; block * 32 < cipherBytes.length; block++) {
    ctrView.setUint32(0, block, false);
    const stream = sha256Sync(concatBytes(encKey, ctrBuf));
    for (let j = 0; j < 32 && block * 32 + j < cipherBytes.length; j++) {
      cipherBytes[block * 32 + j] = plainBytes[block * 32 + j] ^ stream[j];
    }
  }

  const mac = sha256Sync(concatBytes(encKey, fileSalt, cipherBytes)).slice(0, 16);

  const validTokens = timeLockEnabled
    ? enumerateValidMinuteTokens(
        examMeta.windowDate || examMeta.examDate,
        examMeta.windowStart,
        examMeta.windowEnd
      )
    : ['__TIQ_OPEN_ACCESS__'];
  const tagSuffix = encoder.encode('|TAG');
  const slotEntries: Uint8Array[] = [];

  for (const token of validTokens) {
    const slotKey = deriveTimeSlotKeySync(fileSalt, token, encoder);
    const slotTag = sha256Sync(concatBytes(slotKey, tagSuffix)).slice(0, 8);
    const entry = new Uint8Array(40);
    entry.set(slotTag, 0);
    for (let k = 0; k < 32; k++) {
      entry[8 + k] = slotKey[k] ^ dataKey[k];
    }
    slotEntries.push(entry);
  }

  // Add randomized decoy slots and shuffle so duration/bounds cannot be inferred
  const randPadByte = webCrypto.getRandomValues(new Uint8Array(1))[0];
  const decoyCount = 16 + (randPadByte % 24);
  for (let d = 0; d < decoyCount; d++) {
    slotEntries.push(webCrypto.getRandomValues(new Uint8Array(40)));
  }

  for (let i = slotEntries.length - 1; i > 0; i--) {
    const randU32 = webCrypto.getRandomValues(new Uint32Array(1))[0];
    const j = randU32 % (i + 1);
    const tmp = slotEntries[i];
    slotEntries[i] = slotEntries[j];
    slotEntries[j] = tmp;
  }

  const slotCountBuf = new Uint8Array(2);
  new DataView(slotCountBuf.buffer).setUint16(0, slotEntries.length, false);
  const slotTable = concatBytes(...slotEntries);

  const packed = concatBytes(fileSalt, slotCountBuf, slotTable, mac, cipherBytes);
  for (let p = 0; p < packed.length; p++) {
    packed[p] = packed[p] ^ ((p * 37 + 91) & 0xff);
  }

  return wrapBase64(bytesToBase64(packed), 96);
}

function buildExamSummaryShellMeta(payload: OfflineExamBundlePayload) {
  const bankTotal = payload.questions.reduce(
    (sum, q) => sum + (Number(q.marks) || 0),
    0
  );
  const activeLimit =
    typeof payload.examMeta.randomQuestionLimit === 'number' &&
    Number.isFinite(payload.examMeta.randomQuestionLimit) &&
    payload.examMeta.randomQuestionLimit >= 1 &&
    payload.examMeta.randomQuestionLimit < payload.questions.length
      ? Math.floor(payload.examMeta.randomQuestionLimit)
      : payload.questions.length;
  const firstMark = Number(payload.questions[0]?.marks) || 0;
  const allSameMarks =
    payload.questions.length > 0 &&
    payload.questions.every((q) => (Number(q.marks) || 0) === firstMark);
  const totalMarks =
    activeLimit < payload.questions.length
      ? allSameMarks
        ? Number((activeLimit * firstMark).toFixed(2))
        : Number(((bankTotal / payload.questions.length) * activeLimit).toFixed(2))
      : Number(bankTotal.toFixed(2));
  return {
    examName: payload.examMeta.examName,
    examDate: payload.examMeta.examDate,
    slotNo: payload.examMeta.slotNo,
    facultyId: payload.examMeta.facultyId,
    durationMinutes: payload.examMeta.durationMinutes,
    timeLockEnabled: payload.examMeta.timeLockEnabled !== false,
    sessionMode: payload.examMeta.sessionMode || 'exam',
    windowStart: payload.examMeta.windowStart,
    windowEnd: payload.examMeta.windowEnd,
    windowDate: payload.examMeta.windowDate,
    questionCount: activeLimit,
    totalMarks,
  };
}

/**
 * Encrypts the JSON payload using optional Stage 1 Date/Time-Slot wrapping,
 * optional Stage 2 Exam_Logbook Geographical Location AES-256-GCM envelope, and
 * optional Stage 3 Faculty Passcode AES-256-GCM envelope.
 * Zero coordinates, radius, region cells, or passcode are ever placed inside the HTML.
 */
export async function encryptExamMasterString(
  payload: OfflineExamBundlePayload,
  geoSecurity?: OfflineGeoSecurityConfig,
  passcodeSecurity?: OfflinePasscodeSecurityConfig,
  timeLockEnabled?: boolean
): Promise<string> {
  const timeEnabled =
    typeof timeLockEnabled === 'boolean'
      ? timeLockEnabled
      : payload.examMeta.timeLockEnabled !== false;
  const geoEnabled = Boolean(geoSecurity?.enabled);
  const passcodeEnabled = Boolean(passcodeSecurity?.enabled);

  if (!geoEnabled && !passcodeEnabled) {
    return encryptStage1TimeLockedObject(payload, payload.examMeta, timeEnabled);
  }

  const examSummary = buildExamSummaryShellMeta(payload);

  // Innermost optional Stage 3 layer (Faculty Passcode)
  let stage2PlainTarget: unknown = payload;
  if (passcodeEnabled) {
    const normalizedPasscode = String(passcodeSecurity?.passcode || '').trim();
    if (normalizedPasscode.length < 4) {
      throw new Error(
        'Passcode Lock is enabled, but a valid passcode (at least 4 characters) is missing.'
      );
    }
    const stage3Envelope = await encryptStage3PasscodeEnvelope(payload, normalizedPasscode);
    // Contains NO questions, options, answers, roster, coordinates, or passcode
    stage2PlainTarget = {
      stage3Required: true,
      examSummary,
      stage3Envelope,
    };
  }

  if (!geoEnabled) {
    // Stage 1 (Optional Time) -> Stage 3 (Passcode)
    return encryptStage1TimeLockedObject(stage2PlainTarget, payload.examMeta, timeEnabled);
  }

  const lat = geoSecurity?.latitude;
  const lon = geoSecurity?.longitude;
  if (
    typeof lat !== 'number' ||
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90 ||
    typeof lon !== 'number' ||
    !Number.isFinite(lon) ||
    lon < -180 ||
    lon > 180
  ) {
    throw new Error(
      'Location lock is enabled, but valid latitude and longitude are missing. Detect or enter coordinates first.'
    );
  }

  const scopeId = String(payload.examMeta.testCode || payload.examMeta.targetSheet || '')
    .trim()
    .toUpperCase();
  const stage2Envelope = await encryptStage2LogbookEnvelope(stage2PlainTarget, scopeId, lat, lon);

  // Outer Stage 1 shell contains NO questions, options, answers, roster, coordinates, radius, or passcode
  const stage1Shell = {
    stage2Required: true,
    examSummary,
    gateLookup: {
      scriptUrl: payload.credentials.scriptUrl,
      testCode: payload.examMeta.testCode || '',
      targetSheet: payload.examMeta.targetSheet || '',
      ...(payload.examMeta.configFileId ? { configFileId: payload.examMeta.configFileId } : {}),
    },
    stage2Envelope,
  };

  return encryptStage1TimeLockedObject(stage1Shell, payload.examMeta, timeEnabled);
}

async function normalizeDataUriForOffline(rawDataUri: string): Promise<string> {
  if (/^data:image\/(png|jpeg|jpg|gif);base64,/i.test(rawDataUri)) {
    return rawDataUri;
  }
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return rawDataUri;
  }
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = rawDataUri;
    });
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round((img.width || 1) * scale));
    const targetH = Math.max(1, Math.round((img.height || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUri;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const jpegUri = canvas.toDataURL('image/jpeg', 0.88);
    return /^data:image\/jpeg;base64,/i.test(jpegUri) ? jpegUri : rawDataUri;
  } catch {
    return rawDataUri;
  }
}

async function toBase64DataUri(src?: string): Promise<string | undefined> {
  const clean = String(src || '').trim();
  if (!clean) return undefined;
  if (/^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(clean)) {
    return normalizeDataUriForOffline(clean);
  }
  try {
    const res = await fetch(clean);
    if (!res.ok) return undefined;
    const blob = await res.blob();
    const rawDataUrl = await new Promise<string | undefined>((resolve) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve(typeof reader.result === 'string' ? reader.result : undefined);
      reader.onerror = () => resolve(undefined);
      reader.readAsDataURL(blob);
    });
    return rawDataUrl ? normalizeDataUriForOffline(rawDataUrl) : undefined;
  } catch {
    return undefined;
  }
}

function mapQuestionToOfflinePayload(
  q: Question,
  index: number,
  defaultTopic: string,
  resolvedDataUri?: string
): OfflineQuestionPayload {
  const qNum = String(index + 1).padStart(2, '0');
  const qid = `Q${qNum}`;
  const topic = (q.topic || defaultTopic || 'General').trim() || 'General';

  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const options: OfflineOptionPayload[] =
    q.options && q.options.length > 0
      ? q.options.map((opt, idx) => ({
          id: letters[idx] || String(idx + 1),
          text: opt.text || `Option ${letters[idx] || idx + 1}`,
        }))
      : [
          { id: 'A', text: 'True' },
          { id: 'B', text: 'False' },
        ];

  let correctOption = 'A';
  if (q.options && q.options.length > 0 && q.correctOptionIds.length > 0) {
    const correctIdx = q.options.findIndex((o) => q.correctOptionIds.includes(o.id));
    if (correctIdx >= 0 && letters[correctIdx]) {
      correctOption = letters[correctIdx];
    }
  }

  const imageDataUri =
    resolvedDataUri ||
    (q.imageUrl && /^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(q.imageUrl)
      ? q.imageUrl
      : undefined);

  return {
    id: qid,
    typeOf: topic,
    question: q.prompt || `Question ${qNum}`,
    ...(imageDataUri ? { imageDataUri, imageName: q.imageName || `${qid}-image` } : {}),
    marks: Math.max(0, Number(q.marks) || 1),
    options,
    correctOption,
    ...(q.explanation && q.explanation.trim() ? { explanation: q.explanation.trim() } : {}),
  };
}

export function buildOfflineExamBundlePayload(exam: Exam): {
  windowStart: string;
  windowEnd: string;
  windowDate: string;
  department: string;
  subSheetName: string;
  payload: OfflineExamBundlePayload;
} {
  const today = new Date().toISOString().slice(0, 10);
  const windowDate = (exam.examDate || today).trim() || today;
  const windowStart = (exam.windowStart || '00:00').trim() || '00:00';
  const windowEnd = (exam.windowEnd || '23:59').trim() || '23:59';
  const facultyId = (exam.facultyId || 'FAC01').trim() || 'FAC01';
  const deptConfig = getDepartmentSheetConfig(exam.department);
  const department = deptConfig.department;
  const examName = sanitizeSheetSegment(exam.title) || 'TalentIQ_Exam';
  const slotNo = `${formatCompactHHMM(windowStart)}-${formatCompactHHMM(windowEnd)}`;
  const subSheetName =
    (exam.subSheetName || '').trim() ||
    buildSubSheetName({
      examTitle: exam.title,
      examDate: windowDate,
      windowStart,
      windowEnd,
      facultyId,
    });

  const allowedStudents: OfflineAllowedStudentPayload[] = (exam.allowedStudents || []).map(
    (s) => ({
      studentId: s.registerNumber.trim(),
      email: s.email.trim().toLowerCase(),
      name: s.name.trim(),
      ...(s.clanName?.trim() ? { clanName: s.clanName.trim() } : {}),
    })
  );

  const questions: OfflineQuestionPayload[] = exam.questions.map((q, idx) =>
    mapQuestionToOfflinePayload(q, idx, exam.subject)
  );

  const isLiveQuiz = exam.sessionMode === 'live_quiz';

  const payload: OfflineExamBundlePayload = {
    credentials: {
      scriptUrl: resolveActiveScriptUrl(exam.scriptUrl || deptConfig.scriptUrl),
      deploymentId: (exam.deploymentId || deptConfig.deploymentId).trim(),
      spreadsheetId: (exam.spreadsheetId || deptConfig.spreadsheetId).trim(),
      spreadsheetName: department,
    },
    examMeta: {
      ...(exam.testCode ? { testCode: exam.testCode } : {}),
      examName,
      examDate: windowDate,
      slotNo,
      facultyId,
      targetSheet: subSheetName,
      durationMinutes: Math.max(1, Number(exam.durationMinutes) || 30),
      randomizeQuestions: exam.shuffleQuestions !== false,
      ...(typeof exam.randomQuestionLimit === 'number' &&
      Number.isFinite(exam.randomQuestionLimit) &&
      exam.randomQuestionLimit >= 1 &&
      exam.randomQuestionLimit < exam.questions.length
        ? { randomQuestionLimit: Math.floor(exam.randomQuestionLimit) }
        : {}),
      randomizeOptions: exam.randomizeOptions !== false,
      showTopicToStudent: exam.showTopicToStudent ?? true,
      timeLockEnabled: exam.timeLockEnabled !== false,
      sessionMode: isLiveQuiz ? 'live_quiz' : 'exam',
      ...(isLiveQuiz ? { liveSyncIntervalMs: 1000 } : {}),
      windowStart,
      windowEnd,
      windowDate,
      ...(exam.googleDocId ? { googleDocId: exam.googleDocId } : {}),
      ...(exam.configFileId ? { configFileId: exam.configFileId } : {}),
    },
    allowedStudents,
    questions,
  };

  return {
    windowStart,
    windowEnd,
    windowDate,
    department,
    subSheetName,
    payload,
  };
}

export async function buildEncryptedOfflineExamHtml(exam: Exam): Promise<{
  html: string;
  filename: string;
  subSheetName: string;
}> {
  if (!exam.questions || exam.questions.length === 0) {
    throw new Error('Add at least one question before generating the encrypted offline exam HTML.');
  }

  if (exam.geoLockEnabled) {
    const hasLat =
      typeof exam.geoLatitude === 'number' &&
      Number.isFinite(exam.geoLatitude) &&
      exam.geoLatitude >= -90 &&
      exam.geoLatitude <= 90;
    const hasLon =
      typeof exam.geoLongitude === 'number' &&
      Number.isFinite(exam.geoLongitude) &&
      exam.geoLongitude >= -180 &&
      exam.geoLongitude <= 180;
    if (!hasLat || !hasLon) {
      throw new Error(
        'Geographical Location Security is enabled, but valid Latitude and Longitude are missing. Detect or enter coordinates in Examination Configuration before exporting.'
      );
    }
  }

  if (exam.passcodeLockEnabled) {
    const normalizedPasscode = String(exam.examPasscode || '').trim();
    if (normalizedPasscode.length < 4) {
      throw new Error(
        'Faculty Passcode Security is enabled, but a valid passcode (at least 4 characters) is missing. Enter or generate a passcode before exporting.'
      );
    }
  }

  const resolvedImages = await Promise.all(
    exam.questions.map((q) => toBase64DataUri(q.imageUrl))
  );
  const built = buildOfflineExamBundlePayload(exam);
  built.payload.questions = exam.questions.map((q, idx) =>
    mapQuestionToOfflinePayload(q, idx, exam.subject, resolvedImages[idx])
  );
  const encryptedMaster = await encryptExamMasterString(
    built.payload,
    {
      enabled: Boolean(exam.geoLockEnabled),
      latitude: exam.geoLatitude,
      longitude: exam.geoLongitude,
      radiusMeters: exam.geoRadiusMeters ?? 200,
    },
    {
      enabled: Boolean(exam.passcodeLockEnabled),
      passcode: exam.examPasscode,
    },
    exam.timeLockEnabled !== false
  );
  const updatedPoolB64 = buildUpdatedPoolBase64();
  const opaqueFileToken = bytesToHex(getWebCrypto().getRandomValues(new Uint8Array(8)));

  const safeFileBase =
    sanitizeSheetSegment(exam.testCode || exam.title || 'TalentIQ') || 'TalentIQ';

  if (exam.sessionMode === 'live_quiz') {
    const quizHtml = buildLiveQuizHtml({
      encryptedMaster,
      payload: built.payload,
      opaqueFileToken,
    });
    return {
      html: quizHtml,
      filename: `${safeFileBase}-live-quiz.html`,
      subSheetName: built.subSheetName,
    };
  }

  const topHeader = `<!doctype html>
<html lang="en">
<head>
  <script>
    var a = "";
    var b = "";
    var c = "";
    var d = "";
    var e = "";
    var k = ${jsStringLiteral(opaqueFileToken)};
    window.SESSION_MODE = ${jsStringLiteral(built.payload.examMeta.sessionMode || 'exam')};
  </script>

`;

  const masterBlock = `  <script id="EXAM_MASTER_STRING" type="text/plain">
${encryptedMaster}
  </script>

`;

  const html =
    topHeader +
    OFFLINE_TEMPLATE_HEAD_META +
    masterBlock +
    OFFLINE_TEMPLATE_BODY_BEFORE_POOL +
    updatedPoolB64 +
    OFFLINE_TEMPLATE_AFTER_POOL;

  return {
    html,
    filename: `${safeFileBase}-exam.html`,
    subSheetName: built.subSheetName,
  };
}

export async function downloadEncryptedOfflineExamHtml(exam: Exam): Promise<{
  filename: string;
  subSheetName: string;
}> {
  const { html, filename, subSheetName } = await buildEncryptedOfflineExamHtml(exam);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return { filename, subSheetName };
}
