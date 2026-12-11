import crypto from 'node:crypto';

// Independent decryptors for the Talent-IQ exam-package envelopes, written from the
// protocol (Phase 6A analysis) using only Node crypto. These deliberately do NOT
// import the production encryptors' decryption counterparts (none exist in the
// security module), so a protocol regression in the encryptor fails these tests.

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest();
const utf8 = (s) => Buffer.from(String(s), 'utf8');
const concat = (...parts) => Buffer.concat(parts);
const b64d = (s) => Buffer.from(s.replace(/\s+/g, ''), 'base64');

export function decryptStage1(rawB64) {
  const packed = b64d(rawB64);
  for (let p = 0; p < packed.length; p++) packed[p] ^= (p * 37 + 91) & 255;
  const fileSalt = packed.subarray(0, 16);
  const count = (packed[16] << 8) | packed[17];
  const tableEnd = 18 + count * 40;
  const mac = packed.subarray(tableEnd, tableEnd + 16);
  const cipher = packed.subarray(tableEnd + 16);
  const now = new Date();
  const p2 = (n) => String(n).padStart(2, '0');
  const nowToken =
    now.getFullYear() +
    '-' +
    p2(now.getMonth() + 1) +
    '-' +
    p2(now.getDate()) +
    '|' +
    p2(now.getHours()) +
    ':' +
    p2(now.getMinutes());
  for (const token of [nowToken, '__TIQ_OPEN_ACCESS__']) {
    let h = sha256(concat(fileSalt, utf8('|' + token)));
    for (let r = 1; r < 128; r++) h = sha256(h);
    const tag = sha256(concat(h, utf8('|TAG'))).subarray(0, 8);
    for (let i = 0; i < count; i++) {
      const entry = packed.subarray(18 + i * 40, 18 + i * 40 + 40);
      if (!entry.subarray(0, 8).equals(tag)) continue;
      const dataKey = Buffer.alloc(32);
      for (let k = 0; k < 32; k++) dataKey[k] = entry[8 + k] ^ h[k];
      const testKey = sha256(concat(utf8('TIQ_DATA_V3|'), fileSalt, dataKey));
      const expMac = sha256(concat(testKey, fileSalt, cipher)).subarray(0, 16);
      if (!expMac.equals(mac)) continue;
      const plain = Buffer.alloc(cipher.length);
      for (let blk = 0; blk * 32 < cipher.length; blk++) {
        const ctr = Buffer.alloc(4);
        ctr.writeUInt32BE(blk, 0);
        const stream = sha256(concat(testKey, ctr));
        for (let j = 0; j < 32 && blk * 32 + j < cipher.length; j++) {
          plain[blk * 32 + j] = cipher[blk * 32 + j] ^ stream[j];
        }
      }
      return JSON.parse(plain.toString('utf8'));
    }
  }
  throw new Error('stage1 decrypt failed');
}

function aesGcmDecrypt(key, iv, aad, cipherWithTag) {
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
  d.setAAD(aad);
  d.setAuthTag(cipherWithTag.subarray(cipherWithTag.length - 16));
  return Buffer.concat([
    d.update(cipherWithTag.subarray(0, cipherWithTag.length - 16)),
    d.final(),
  ]);
}

export function decryptStage3(envB64, passcode) {
  const raw = b64d(envB64);
  if (raw[0] !== 3) throw new Error('bad stage3 version byte');
  const salt = raw.subarray(1, 17);
  const iv = raw.subarray(17, 29);
  const cipher = raw.subarray(29);
  const key = crypto.pbkdf2Sync(utf8('TIQ_PASS_V1|' + passcode), salt, 15000, 32, 'sha256');
  return JSON.parse(
    aesGcmDecrypt(key, iv, concat(utf8('TIQ-PASS-V1'), salt), cipher).toString('utf8')
  );
}

export function decryptStage2Logbook(envB64, scopeId, lat, lon) {
  const raw = b64d(envB64);
  if (raw[0] !== 4) throw new Error('bad stage2 logbook version byte');
  const salt = raw.subarray(1, 17);
  const iv = raw.subarray(17, 29);
  const cipher = raw.subarray(29);
  const seed =
    'TIQ-GEO-KEY-V1|' +
    String(scopeId).trim().toUpperCase() +
    '|' +
    Number(lat).toFixed(6) +
    '|' +
    Number(lon).toFixed(6);
  const key = sha256(utf8(seed));
  return JSON.parse(
    aesGcmDecrypt(key, iv, concat(utf8('TIQ-GEO-V2|'), salt), cipher).toString('utf8')
  );
}

export function decryptStage2Region(envB64, enumerateRegionCells, lat, lon, radius) {
  const raw = b64d(envB64);
  if (raw[0] !== 2) throw new Error('bad stage2 region version byte');
  const salt = raw.subarray(1, 17);
  const iv = raw.subarray(17, 29);
  const count = (raw[29] << 8) | raw[30];
  const tableEnd = 31 + count * 40;
  const cipher = raw.subarray(tableEnd);
  const aad = concat(utf8('TIQ-GEO-V1'), salt);
  for (const cell of enumerateRegionCells(lat, lon, radius)) {
    const derived = crypto.pbkdf2Sync(
      utf8('TIQ_LOC_V1|' + cell.gx + ',' + cell.gy),
      salt,
      1000,
      40,
      'sha256'
    );
    for (let i = 0; i < count; i++) {
      const entry = raw.subarray(31 + i * 40, 31 + i * 40 + 40);
      if (!entry.subarray(0, 8).equals(derived.subarray(0, 8))) continue;
      const key = Buffer.alloc(32);
      for (let k = 0; k < 32; k++) key[k] = entry[8 + k] ^ derived[8 + k];
      try {
        return JSON.parse(aesGcmDecrypt(key, iv, aad, cipher).toString('utf8'));
      } catch {
        // decoy entry
      }
    }
  }
  throw new Error('region decrypt failed');
}
