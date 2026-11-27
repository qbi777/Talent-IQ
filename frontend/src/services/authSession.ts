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

// Pure in-memory active session (never persisted as an auth token)
let memoryUser: AdminUser | null = null;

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
  return memoryUser;
}

export function clearAuthSession(): void {
  memoryUser = null;
}

export async function checkAuthStatus(): Promise<AuthStatusResponse> {
  return {
    authenticated: Boolean(memoryUser),
    user: memoryUser,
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
    memoryUser = user;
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
  memoryUser = user;
  return user;
}

export function logoutAdmin(): void {
  clearAuthSession();
}
