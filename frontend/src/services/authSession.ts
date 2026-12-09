export interface AdminUser {
  uid: string;
  facultyId: string;
  email: string;
  name: string;
  department: string;
  role: 'super_admin' | 'faculty';
}

export interface AuthStatusResponse {
  authenticated: boolean;
  user: AdminUser | null;
}

interface FacultySheetRow {
  facultyId: string;
  facultyName: string;
  passcode: string;
  department: string;
  email: string;
}

const FACULTY_SHEET_ID = '1sW69YfiTmE1v8ow88XO-jkR2mps0Danz2TNtkGTq7XI';
const FACULTY_SHEET_CSV_URL = `https://docs.google.com/spreadsheets/d/${FACULTY_SHEET_ID}/gviz/tq?tqx=out:csv`;

// Salted PBKDF2-SHA256 verifier for Super Admin access (zero plaintext credentials stored)
const SUPER_ADMIN_EMAIL_SHA256 =
  'ab338079a1d801beea3c4dca867d95046e2dafe68b0d1aad64302b06721c8dd6';
const SUPER_ADMIN_SALT_HEX = '1084c54d7f378080f790500c11decb7d';
const SUPER_ADMIN_PBKDF2_HEX =
  '6462b8727d6ca0a719e2ff0f8c8ae7545475a38030a0893ff16f9269e68419c3';

const SESSION_TTL_MS = 30 * 60 * 1000;
const SESSION_STORAGE_KEY = 'talentiq_admin_session_v1';
const SESSION_CACHE_NAME = 'talentiq-session-cache-v1';
const SESSION_CACHE_URL = '/__talentiq_admin_session__';
const TAB_HANDOFF_HASH_KEY = 'tiq_auth';
const TAB_HANDOFF_CHANNEL = 'talentiq_tab_handoff_v1';

interface CachedAdminSession {
  user: AdminUser;
  expiresAt: number;
}

let memoryUser: AdminUser | null = null;
let memoryExpiresAt = 0;
let handoffResponderInitialized = false;

function isValidAdminUser(candidate: unknown): candidate is AdminUser {
  if (!candidate || typeof candidate !== 'object') return false;
  const u = candidate as Record<string, unknown>;
  return (
    typeof u.uid === 'string' &&
    u.uid.length > 0 &&
    typeof u.facultyId === 'string' &&
    typeof u.email === 'string' &&
    typeof u.name === 'string' &&
    typeof u.department === 'string' &&
    (u.role === 'super_admin' || u.role === 'faculty')
  );
}

function encodeBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

async function writeCacheStorageSession(payload: CachedAdminSession): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(SESSION_CACHE_NAME);
    const res = new Response(JSON.stringify(payload), {
      headers: { 'Content-Type': 'application/json' },
    });
    await cache.put(SESSION_CACHE_URL, res);
  } catch {
    // Ignore restricted storage contexts
  }
}

async function readCacheStorageSession(): Promise<CachedAdminSession | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(SESSION_CACHE_NAME);
    const match = await cache.match(SESSION_CACHE_URL);
    if (!match) return null;
    const parsed = (await match.json()) as Partial<CachedAdminSession> | null;
    if (
      parsed &&
      isValidAdminUser(parsed.user) &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > Date.now()
    ) {
      return { user: parsed.user, expiresAt: parsed.expiresAt };
    }
    await cache.delete(SESSION_CACHE_URL);
  } catch {
    // Ignore restricted cache contexts
  }
  return null;
}

async function clearCacheStorageSession(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(SESSION_CACHE_NAME);
    await cache.delete(SESSION_CACHE_URL);
  } catch {
    // ignore
  }
}

function persistSession(user: AdminUser, customExpiresAt?: number): void {
  const now = Date.now();
  const expiresAt =
    typeof customExpiresAt === 'number' && customExpiresAt > now
      ? Math.min(customExpiresAt, now + SESSION_TTL_MS)
      : now + SESSION_TTL_MS;
  memoryUser = user;
  memoryExpiresAt = expiresAt;
  const payload: CachedAdminSession = { user, expiresAt };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota / private mode
    }
    void writeCacheStorageSession(payload);
  }
}

function readLocalStorageSession(): CachedAdminSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedAdminSession> | null;
    if (
      parsed &&
      isValidAdminUser(parsed.user) &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > Date.now()
    ) {
      return { user: parsed.user, expiresAt: parsed.expiresAt };
    }
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore malformed storage
  }
  return null;
}

function consumeUrlHandoffSession(): CachedAdminSession | null {
  if (typeof window === 'undefined') return null;
  const rawHash = window.location.hash || '';
  if (!rawHash || !rawHash.includes(`${TAB_HANDOFF_HASH_KEY}=`)) return null;

  const hashBody = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  const hashParams = new URLSearchParams(hashBody);
  const token = hashParams.get(TAB_HANDOFF_HASH_KEY);
  if (!token) return null;

  hashParams.delete(TAB_HANDOFF_HASH_KEY);
  const remainingHash = hashParams.toString();
  const cleanUrl = `${window.location.pathname}${window.location.search}${remainingHash ? `#${remainingHash}` : ''}`;
  window.history.replaceState(null, '', cleanUrl);

  try {
    const decoded = JSON.parse(decodeBase64Url(token)) as {
      u?: unknown;
      exp?: unknown;
    };
    const now = Date.now();
    if (
      decoded &&
      isValidAdminUser(decoded.u) &&
      typeof decoded.exp === 'number' &&
      decoded.exp > now &&
      decoded.exp <= now + SESSION_TTL_MS + 60_000
    ) {
      return { user: decoded.u, expiresAt: decoded.exp };
    }
  } catch {
    // ignore invalid handoff payload
  }
  return null;
}

export function buildTabHandoffHash(): string {
  const active = getCurrentAdmin();
  if (!active) return '';
  const now = Date.now();
  const expiresAt = Math.max(now + 60_000, Math.min(memoryExpiresAt || now + SESSION_TTL_MS, now + SESSION_TTL_MS));
  const encoded = encodeBase64Url(JSON.stringify({ u: active, exp: expiresAt }));
  return `#${TAB_HANDOFF_HASH_KEY}=${encoded}`;
}

export function touchAuthSession(): void {
  const active = getCurrentAdmin();
  if (!active) return;
  persistSession(active, Date.now() + SESSION_TTL_MS);
}

function ensureTabHandoffResponder(): void {
  if (handoffResponderInitialized || typeof window === 'undefined') {
    return;
  }
  handoffResponderInitialized = true;

  window.addEventListener('storage', (event: StorageEvent) => {
    if (event.key !== SESSION_STORAGE_KEY) return;
    if (!event.newValue) {
      memoryUser = null;
      memoryExpiresAt = 0;
      return;
    }
    const next = readLocalStorageSession();
    if (next) {
      memoryUser = next.user;
      memoryExpiresAt = next.expiresAt;
    }
  });

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel(TAB_HANDOFF_CHANNEL);
      channel.addEventListener('message', (event: MessageEvent) => {
        const msg = event.data as { type?: string; nonce?: string } | null;
        const active = getCurrentAdmin();
        if (!msg || msg.type !== 'REQUEST_ADMIN_SESSION' || !msg.nonce || !active) {
          return;
        }
        channel.postMessage({
          type: 'ADMIN_SESSION_HANDOFF',
          nonce: msg.nonce,
          user: active,
          expiresAt: memoryExpiresAt || Date.now() + SESSION_TTL_MS,
        });
      });
    } catch {
      // Ignore environments restricting BroadcastChannel
    }
  }
}

if (typeof window !== 'undefined') {
  ensureTabHandoffResponder();
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length, 1);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

async function sha256Hex(value: string): Promise<string> {
  const encoder = new TextEncoder();
  const digest = await window.crypto.subtle.digest('SHA-256', encoder.encode(value));
  return toHex(new Uint8Array(digest));
}

async function derivePbkdf2Hash(secret: string, salt: Uint8Array): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const saltBuffer = new Uint8Array(salt).buffer;
  const bits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return new Uint8Array(bits);
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((v) => v.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      if (row.some((v) => v.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell);
  if (row.some((v) => v.trim() !== '')) rows.push(row);
  return rows;
}

function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

async function fetchFacultyDirectory(timeoutMs = 10000): Promise<FacultySheetRow[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = `${FACULTY_SHEET_CSV_URL}&t=${Date.now()}`;
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(
        `Unable to reach the Faculty Directory Google DataBase (status ${res.status}). Confirm the database is shared as "Anyone with the link can view".`
      );
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const csvText = await res.text();
    const trimmed = csvText.trimStart();

    if (
      contentType.includes('text/html') ||
      trimmed.startsWith('<!DOCTYPE') ||
      trimmed.startsWith('<html')
    ) {
      throw new Error(
        'The Google DataBase returned a sign-in page instead of database rows. Please set the Google DataBase sharing to "Anyone with the link can view".'
      );
    }

    const matrix = parseCsvRows(csvText);
    if (matrix.length < 2) {
      throw new Error('The Faculty Directory Google DataBase contains no data rows.');
    }

    const headers = matrix[0].map(normalizeHeader);
    const idCol = headers.findIndex(
      (h) => h === 'faculty id' || h === 'facultyid' || h === 'id'
    );
    const nameCol = headers.findIndex(
      (h) => h === 'faculty name' || h === 'facultyname' || h === 'name'
    );
    const passCol = headers.findIndex(
      (h) => h === 'passcode' || h === 'password' || h === 'pass code'
    );
    const deptCol = headers.findIndex(
      (h) => h === 'department' || h === 'dept'
    );
    const emailCol = headers.findIndex(
      (h) => h === 'email id' || h === 'emailid' || h === 'email' || h === 'mail'
    );

    if (idCol === -1 || passCol === -1 || emailCol === -1) {
      throw new Error(
        'Google DataBase columns must include Faculty ID, Passcode, and Email ID.'
      );
    }

    return matrix.slice(1).map((cols) => ({
      facultyId: (cols[idCol] || '').trim(),
      facultyName: nameCol >= 0 ? (cols[nameCol] || '').trim() : '',
      passcode: cols[passCol] || '',
      department: deptCol >= 0 ? (cols[deptCol] || '').trim() : '',
      email: (cols[emailCol] || '').trim(),
    }));
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Timed out while verifying credentials against the Google DataBase.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

async function verifySuperAdminCredentials(
  cleanEmail: string,
  cleanFacultyId: string,
  passcode: string
): Promise<boolean> {
  const salt = fromHex(SUPER_ADMIN_SALT_HEX);
  const expected = fromHex(SUPER_ADMIN_PBKDF2_HEX);
  const derived = await derivePbkdf2Hash(
    `${cleanEmail}|${cleanFacultyId}|${passcode}`,
    salt
  );
  return constantTimeEqual(derived, expected);
}

export function getCurrentAdmin(): AdminUser | null {
  if (memoryUser && memoryExpiresAt > Date.now()) {
    return memoryUser;
  }
  const stored = readLocalStorageSession();
  if (stored) {
    memoryUser = stored.user;
    memoryExpiresAt = stored.expiresAt;
    return memoryUser;
  }
  memoryUser = null;
  memoryExpiresAt = 0;
  return null;
}

export function clearAuthSession(): void {
  memoryUser = null;
  memoryExpiresAt = 0;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    void clearCacheStorageSession();
  }
}

export async function checkAuthStatus(): Promise<AuthStatusResponse> {
  // 1. Check ephemeral cross-partition handoff token in URL hash (#tiq_auth=...) and strip it cleanly
  const urlHandoff = consumeUrlHandoffSession();
  if (urlHandoff) {
    persistSession(urlHandoff.user, urlHandoff.expiresAt);
    ensureTabHandoffResponder();
    return {
      authenticated: true,
      user: urlHandoff.user,
    };
  }

  // 2. Check active in-memory session with TTL
  if (memoryUser && memoryExpiresAt > Date.now()) {
    touchAuthSession();
    return {
      authenticated: true,
      user: memoryUser,
    };
  }

  // 3. Check 30-minute cached session in localStorage
  const localCached = readLocalStorageSession();
  if (localCached) {
    persistSession(localCached.user, Date.now() + SESSION_TTL_MS);
    ensureTabHandoffResponder();
    return {
      authenticated: true,
      user: localCached.user,
    };
  }

  // 4. Check browser Cache Storage fallback
  const cacheStored = await readCacheStorageSession();
  if (cacheStored) {
    persistSession(cacheStored.user, Date.now() + SESSION_TTL_MS);
    ensureTabHandoffResponder();
    return {
      authenticated: true,
      user: cacheStored.user,
    };
  }

  // 5. Check same-partition BroadcastChannel handoff (?handoff=1)
  if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('handoff') === '1') {
      const handedOff = await new Promise<CachedAdminSession | null>((resolve) => {
        let settled = false;
        let channel: BroadcastChannel | null = null;
        const nonce = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const finish = (s: CachedAdminSession | null) => {
          if (settled) return;
          settled = true;
          try {
            channel?.close();
          } catch {
            // ignore
          }
          resolve(s);
        };
        const timer = window.setTimeout(() => finish(null), 420);
        try {
          channel = new BroadcastChannel(TAB_HANDOFF_CHANNEL);
          channel.addEventListener('message', (event: MessageEvent) => {
            const msg = event.data as {
              type?: string;
              nonce?: string;
              user?: AdminUser | null;
              expiresAt?: number;
            } | null;
            if (
              msg &&
              msg.type === 'ADMIN_SESSION_HANDOFF' &&
              msg.nonce === nonce &&
              isValidAdminUser(msg.user)
            ) {
              window.clearTimeout(timer);
              finish({
                user: msg.user,
                expiresAt:
                  typeof msg.expiresAt === 'number' && msg.expiresAt > Date.now()
                    ? msg.expiresAt
                    : Date.now() + SESSION_TTL_MS,
              });
            }
          });
          channel.postMessage({ type: 'REQUEST_ADMIN_SESSION', nonce });
        } catch {
          window.clearTimeout(timer);
          finish(null);
        }
      });

      if (handedOff) {
        persistSession(handedOff.user, Date.now() + SESSION_TTL_MS);
        ensureTabHandoffResponder();
        return {
          authenticated: true,
          user: handedOff.user,
        };
      }
    }
  }

  memoryUser = null;
  memoryExpiresAt = 0;
  return {
    authenticated: false,
    user: null,
  };
}

export async function loginAdmin(
  email: string,
  passcode: string,
  facultyId: string
): Promise<AdminUser> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanFacultyId = facultyId.trim();

  if (!cleanFacultyId) {
    throw new Error('Please enter your Faculty ID.');
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid Email ID.');
  }
  if (!passcode) {
    throw new Error('Please enter your Passcode.');
  }

  // Check Super Admin salted PBKDF2-SHA256 verifier first (supports ID 777)
  const isDirectSuperAdmin = await verifySuperAdminCredentials(
    cleanEmail,
    cleanFacultyId,
    passcode
  );

  if (isDirectSuperAdmin) {
    let resolvedName = 'Super Admin';
    let resolvedDept = 'Super Administration';
    try {
      const rows = await fetchFacultyDirectory(3500);
      const profileRow = rows.find((r) => r.email.toLowerCase() === cleanEmail);
      if (profileRow) {
        if (profileRow.facultyName) resolvedName = profileRow.facultyName;
        if (profileRow.department) resolvedDept = profileRow.department;
      }
    } catch {
      // Non-blocking profile enrichment if offline
    }

    const user: AdminUser = {
      uid: `super-admin-${cleanFacultyId}`,
      facultyId: cleanFacultyId,
      email: cleanEmail,
      name: resolvedName,
      department: resolvedDept,
      role: 'super_admin',
    };
    persistSession(user);
    ensureTabHandoffResponder();
    return user;
  }

  // Otherwise verify live against the Google Sheet Faculty Directory
  const rows = await fetchFacultyDirectory();
  const matched = rows.find(
    (row) =>
      row.facultyId.toLowerCase() === cleanFacultyId.toLowerCase() &&
      row.email.toLowerCase() === cleanEmail &&
      constantTimeStringEqual(passcode, row.passcode.trim())
  );

  if (!matched) {
    throw new Error(
      'No matching Faculty ID, Email ID, and Passcode found in the directory.'
    );
  }

  const emailDigest = await sha256Hex(cleanEmail);
  const role: 'super_admin' | 'faculty' =
    emailDigest === SUPER_ADMIN_EMAIL_SHA256 ? 'super_admin' : 'faculty';

  const user: AdminUser = {
    uid: `faculty-${matched.facultyId}`,
    facultyId: matched.facultyId,
    email: matched.email.toLowerCase(),
    name: matched.facultyName || matched.email,
    department: matched.department || (role === 'super_admin' ? 'Administration' : 'Faculty'),
    role,
  };
  persistSession(user);
  ensureTabHandoffResponder();
  return user;
}

export function logoutAdmin(): void {
  clearAuthSession();
}
