import type { AllowedStudent, Exam, Submission } from '../../../types';

export interface SheetDirectoryStudentRecord {
  name: string;
  registerNumber: string;
  email: string;
  phoneNumber?: string;
  clanName?: string;
  sourceLabel: string;
  examDate?: string;
  lastSeenAt: number;
}

export interface HistoricalStudentSuggestion {
  key: string;
  name: string;
  registerNumber: string;
  email: string;
  phoneNumber: string;
  clanName?: string;
  sourceLabel: string;
  examDate?: string;
  lastSeenAt: number;
  sourcesCount: number;
}

export interface RankedStudentSuggestion extends HistoricalStudentSuggestion {
  alreadyInRoster: boolean;
}

function canonicalizeReg(val: string | undefined | null): string {
  return String(val || '')
    .trim()
    .replace(/[\s_-]+/g, '')
    .toLowerCase();
}

function normalizeEmail(val: string | undefined | null): string {
  return String(val || '').trim().toLowerCase();
}

function normalizeText(val: string | undefined | null): string {
  return String(val || '').trim().replace(/\s+/g, ' ');
}

function parseTimestampMs(val: string | undefined | null): number {
  if (!val) return 0;
  const parsed = Date.parse(val);
  return Number.isFinite(parsed) ? parsed : 0;
}

interface MutableEntry {
  key: string;
  name: string;
  registerNumber: string;
  email: string;
  phoneNumber: string;
  clanName?: string;
  sourceLabel: string;
  examDate?: string;
  lastSeenAt: number;
  sources: Set<string>;
}

interface RawCandidateRecord {
  name: string;
  registerNumber: string;
  email: string;
  phoneNumber: string;
  clanName?: string;
  sourceLabel: string;
  sourceKey: string;
  examDate?: string;
  lastSeenAt: number;
}

export function buildHistoricalStudentSuggestions(params: {
  exams: Exam[];
  submissions: Submission[];
  sheetDirectory?: SheetDirectoryStudentRecord[];
}): HistoricalStudentSuggestion[] {
  const { exams, submissions, sheetDirectory = [] } = params;
  const examById = new Map<string, Exam>(exams.map((ex) => [ex.id, ex]));
  const rawRecords: RawCandidateRecord[] = [];

  for (const ex of exams) {
    if (!Array.isArray(ex.allowedStudents) || ex.allowedStudents.length === 0) continue;
    const sourceLabel = ex.slotName ? `${ex.title} · ${ex.slotName}` : ex.title;
    const lastSeenAt = Math.max(
      parseTimestampMs(ex.updatedAt),
      parseTimestampMs(ex.examDate),
      parseTimestampMs(ex.createdAt)
    );
    for (const st of ex.allowedStudents) {
      const name = normalizeText(st.name);
      const registerNumber = normalizeText(st.registerNumber);
      const email = normalizeEmail(st.email);
      const phoneNumber = normalizeText(st.phoneNumber);
      const clanName = normalizeText(st.clanName);
      if (!name && !registerNumber && !email) continue;
      rawRecords.push({
        name,
        registerNumber,
        email,
        phoneNumber,
        ...(clanName ? { clanName } : {}),
        sourceLabel: sourceLabel || 'Previous Exam Roster',
        sourceKey: `exam:${ex.id}`,
        examDate: ex.examDate,
        lastSeenAt,
      });
    }
  }

  for (const sub of submissions) {
    const name = normalizeText(sub.studentName);
    const registerNumber = normalizeText(sub.registerNumber);
    const email = normalizeEmail(sub.studentEmail);
    const clanName = normalizeText(sub.clanName);
    if (!name && !registerNumber && !email) continue;

    const parentExam = examById.get(sub.examId);
    const sourceLabel = parentExam
      ? parentExam.slotName
        ? `${parentExam.title} · ${parentExam.slotName}`
        : parentExam.title
      : sub.testCode
        ? `Sheet (${sub.testCode})`
        : 'Google Sheet Submission';
    const lastSeenAt = Math.max(
      parseTimestampMs(sub.submittedAt),
      parseTimestampMs(sub.lastSyncedAt),
      parseTimestampMs(sub.syncedAt),
      parseTimestampMs(sub.startedAt),
      parentExam ? parseTimestampMs(parentExam.examDate) : 0
    );

    rawRecords.push({
      name,
      registerNumber,
      email,
      phoneNumber: '',
      ...(clanName ? { clanName } : {}),
      sourceLabel,
      sourceKey: `sub:${sub.examId || sub.testCode || sourceLabel}`,
      examDate: parentExam?.examDate,
      lastSeenAt,
    });
  }

  for (const dir of sheetDirectory) {
    const name = normalizeText(dir.name);
    const registerNumber = normalizeText(dir.registerNumber);
    const email = normalizeEmail(dir.email);
    const phoneNumber = normalizeText(dir.phoneNumber);
    const clanName = normalizeText(dir.clanName);
    if (!name && !registerNumber && !email) continue;

    rawRecords.push({
      name,
      registerNumber,
      email,
      phoneNumber,
      ...(clanName ? { clanName } : {}),
      sourceLabel: normalizeText(dir.sourceLabel) || 'Google Sheet',
      sourceKey: `sheet:${dir.sourceLabel || 'default'}`,
      examDate: dir.examDate,
      lastSeenAt: Number.isFinite(dir.lastSeenAt) ? dir.lastSeenAt : 0,
    });
  }

  // Process oldest-to-newest so newer non-empty fields win while older non-empty fields (like phone) are preserved
  rawRecords.sort((a, b) => a.lastSeenAt - b.lastSeenAt);

  const entries = new Map<string, MutableEntry>();
  const keyByCanonReg = new Map<string, string>();
  const keyByEmail = new Map<string, string>();
  const keyByNameOnly = new Map<string, string>();

  for (const rec of rawRecords) {
    const canonReg = canonicalizeReg(rec.registerNumber);
    const cleanEmail = rec.email;
    const lowerName = rec.name.toLowerCase();

    let matchKey = canonReg ? keyByCanonReg.get(canonReg) : undefined;
    if (!matchKey && cleanEmail) {
      const emailCandidateKey = keyByEmail.get(cleanEmail);
      if (emailCandidateKey) {
        const emailCandidate = entries.get(emailCandidateKey);
        const existingCanon = emailCandidate ? canonicalizeReg(emailCandidate.registerNumber) : '';
        if (!canonReg || !existingCanon || existingCanon === canonReg) {
          matchKey = emailCandidateKey;
        }
      }
    }
    if (!matchKey && !canonReg && !cleanEmail && lowerName) {
      matchKey = keyByNameOnly.get(lowerName);
    }

    if (!matchKey) {
      const key =
        (canonReg && `reg:${canonReg}`) ||
        (cleanEmail && `mail:${cleanEmail}`) ||
        `name:${lowerName || entries.size}`;
      const created: MutableEntry = {
        key,
        name: rec.name || rec.registerNumber || rec.email,
        registerNumber: rec.registerNumber,
        email: rec.email,
        phoneNumber: rec.phoneNumber,
        ...(rec.clanName ? { clanName: rec.clanName } : {}),
        sourceLabel: rec.sourceLabel,
        examDate: rec.examDate,
        lastSeenAt: rec.lastSeenAt,
        sources: new Set([rec.sourceKey]),
      };
      entries.set(key, created);
      if (canonReg) keyByCanonReg.set(canonReg, key);
      if (cleanEmail) keyByEmail.set(cleanEmail, key);
      if (!canonReg && !cleanEmail && lowerName) keyByNameOnly.set(lowerName, key);
      continue;
    }

    const target = entries.get(matchKey)!;
    target.sources.add(rec.sourceKey);

    const isNewer = rec.lastSeenAt >= target.lastSeenAt;
    if (rec.name && (isNewer || !target.name || target.name === target.registerNumber)) {
      target.name = rec.name;
    }
    if (rec.registerNumber && (isNewer || !target.registerNumber)) {
      target.registerNumber = rec.registerNumber;
    }
    if (rec.email && (isNewer || !target.email)) {
      target.email = rec.email;
    }
    if (rec.phoneNumber && (isNewer || !target.phoneNumber)) {
      target.phoneNumber = rec.phoneNumber;
    }
    if (rec.clanName && (isNewer || !target.clanName)) {
      target.clanName = rec.clanName;
    }
    if (isNewer) {
      target.lastSeenAt = rec.lastSeenAt;
      if (rec.sourceLabel) target.sourceLabel = rec.sourceLabel;
      if (rec.examDate) target.examDate = rec.examDate;
    }

    if (canonReg && !keyByCanonReg.has(canonReg)) keyByCanonReg.set(canonReg, matchKey);
    if (cleanEmail && !keyByEmail.has(cleanEmail)) keyByEmail.set(cleanEmail, matchKey);
  }

  return Array.from(entries.values())
    .map((entry) => ({
      key: entry.key,
      name: entry.name,
      registerNumber: entry.registerNumber,
      email: entry.email,
      phoneNumber: entry.phoneNumber,
      ...(entry.clanName ? { clanName: entry.clanName } : {}),
      sourceLabel: entry.sourceLabel,
      examDate: entry.examDate,
      lastSeenAt: entry.lastSeenAt,
      sourcesCount: entry.sources.size,
    }))
    .sort((a, b) => {
      if (b.lastSeenAt !== a.lastSeenAt) return b.lastSeenAt - a.lastSeenAt;
      if (b.sourcesCount !== a.sourcesCount) return b.sourcesCount - a.sourcesCount;
      return a.name.localeCompare(b.name);
    });
}

export function filterHistoricalStudentSuggestions(
  suggestions: HistoricalStudentSuggestion[],
  query: {
    name?: string;
    registerNumber?: string;
    email?: string;
    activeField: 'name' | 'registerNumber' | 'email';
  },
  currentRoster: AllowedStudent[],
  limit = 10
): RankedStudentSuggestion[] {
  if (suggestions.length === 0) return [];

  const rosterCanonRegs = new Set(
    currentRoster.map((s) => canonicalizeReg(s.registerNumber)).filter(Boolean)
  );
  const rosterEmails = new Set(
    currentRoster.map((s) => normalizeEmail(s.email)).filter(Boolean)
  );

  const activeRaw =
    query.activeField === 'registerNumber'
      ? query.registerNumber || ''
      : query.activeField === 'email'
        ? query.email || ''
        : query.name || '';
  const q = activeRaw.trim().toLowerCase();
  const qWords = q.split(/\s+/).filter(Boolean);

  const scored: Array<{
    item: RankedStudentSuggestion;
    score: number;
  }> = [];

  for (const s of suggestions) {
    const canonReg = canonicalizeReg(s.registerNumber);
    const cleanEmail = normalizeEmail(s.email);
    const alreadyInRoster = Boolean(
      (canonReg && rosterCanonRegs.has(canonReg)) ||
        (cleanEmail && rosterEmails.has(cleanEmail))
    );

    if (!q) {
      scored.push({
        item: { ...s, alreadyInRoster },
        score: alreadyInRoster ? 10 : 50,
      });
      continue;
    }

    const nameLow = s.name.toLowerCase();
    const regLow = s.registerNumber.toLowerCase();
    const emailLow = s.email.toLowerCase();
    const clanLow = (s.clanName || '').toLowerCase();

    const primaryVal =
      query.activeField === 'registerNumber'
        ? regLow
        : query.activeField === 'email'
          ? emailLow
          : nameLow;

    let matchScore = 0;
    if (primaryVal.startsWith(q)) {
      matchScore = 100;
    } else if (
      query.activeField === 'name' &&
      nameLow.split(/\s+/).some((word) => word.startsWith(q))
    ) {
      matchScore = 90;
    } else if (primaryVal.includes(q)) {
      matchScore = 75;
    } else if (regLow.startsWith(q) || nameLow.startsWith(q) || emailLow.startsWith(q)) {
      matchScore = 65;
    } else if (
      regLow.includes(q) ||
      nameLow.includes(q) ||
      emailLow.includes(q) ||
      clanLow.includes(q)
    ) {
      matchScore = 50;
    } else if (qWords.length > 1) {
      const combined = `${nameLow} ${regLow} ${emailLow} ${clanLow}`;
      if (qWords.every((w) => combined.includes(w))) {
        matchScore = 40;
      }
    }

    if (matchScore === 0) continue;

    // Slight boost if not already in roster so unadded students stay above already-rostered matches
    const finalScore = matchScore + (alreadyInRoster ? 0 : 25);
    scored.push({
      item: { ...s, alreadyInRoster },
      score: finalScore,
    });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.item.lastSeenAt !== a.item.lastSeenAt) return b.item.lastSeenAt - a.item.lastSeenAt;
    if (b.item.sourcesCount !== a.item.sourcesCount) {
      return b.item.sourcesCount - a.item.sourcesCount;
    }
    return a.item.name.localeCompare(b.item.name);
  });

  return scored.slice(0, Math.max(1, limit)).map((entry) => entry.item);
}
