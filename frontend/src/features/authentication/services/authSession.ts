import type { AdminUser, AuthStatusResponse } from '../types';

// Re-exported so existing imports from the auth service keep working.
export type { AdminUser, AuthStatusResponse } from '../types';

const PLAYGROUND_FACULTY_ID = 'DM01';
const PLAYGROUND_EMAIL = 'dm01@workplus.com';
const PLAYGROUND_PASSCODE = '12345';
const PLAYGROUND_NAME = 'Demo Faculty';
const PLAYGROUND_DEPARTMENT = 'DemoDepartmentName01';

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
    u.facultyId.trim().toUpperCase() === PLAYGROUND_FACULTY_ID &&
    typeof u.email === 'string' &&
    u.email.trim().toLowerCase() === PLAYGROUND_EMAIL &&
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

export function getCurrentAdmin(): AdminUser | null {
  if (memoryUser && memoryExpiresAt > Date.now() && isValidAdminUser(memoryUser)) {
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
  if (memoryUser && memoryExpiresAt > Date.now() && isValidAdminUser(memoryUser)) {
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
  const cleanFacultyId = facultyId.trim().toUpperCase();

  if (!cleanFacultyId) {
    throw new Error('Please enter your Faculty ID.');
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid Email ID.');
  }
  if (!passcode) {
    throw new Error('Please enter your Passcode.');
  }

  const idMatch = constantTimeStringEqual(cleanFacultyId, PLAYGROUND_FACULTY_ID);
  const emailMatch = constantTimeStringEqual(cleanEmail, PLAYGROUND_EMAIL);
  const passcodeMatch = constantTimeStringEqual(passcode.trim(), PLAYGROUND_PASSCODE);

  if (!idMatch || !emailMatch || !passcodeMatch) {
    throw new Error(
      'Invalid credentials. Playground access is locked strictly to Faculty ID DM01 (dm01@workplus.com).'
    );
  }

  const user: AdminUser = {
    uid: `playground-${PLAYGROUND_FACULTY_ID.toLowerCase()}`,
    facultyId: PLAYGROUND_FACULTY_ID,
    email: PLAYGROUND_EMAIL,
    name: PLAYGROUND_NAME,
    department: PLAYGROUND_DEPARTMENT,
    role: 'faculty',
  };
  persistSession(user);
  ensureTabHandoffResponder();
  return user;
}

export function logoutAdmin(): void {
  clearAuthSession();
}
