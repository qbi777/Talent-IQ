import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  FileSpreadsheet,
  History,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import type { AllowedStudent } from '../../../types';
import { ConfirmModal } from '../../../shared/components/modals/ConfirmModal';
import { adminApi } from '../../../services/api';
import {
  filterHistoricalStudentSuggestions,
  type HistoricalStudentSuggestion,
  type RankedStudentSuggestion,
} from '../utils/studentSuggestions';

interface StudentRosterManagerProps {
  students: AllowedStudent[];
  onChange: (students: AllowedStudent[]) => void;
  compact?: boolean;
  isLiveQuiz?: boolean;
  knownStudents?: HistoricalStudentSuggestion[];
}

export interface DuplicateStudentRecord {
  id: string;
  source: 'file_import' | 'manual_entry';
  fileName?: string;
  rowNumber?: number;
  duplicateReason: 'already_in_roster' | 'duplicate_in_same_file';
  earlierRowNumber?: number;
  removedStudent: {
    name: string;
    registerNumber: string;
    email: string;
    phoneNumber: string;
    clanName?: string;
  };
  keptStudent: {
    id: string;
    name: string;
    registerNumber: string;
    email: string;
    phoneNumber: string;
    clanName?: string;
  };
}

const NAME_HEADERS = new Set([
  'name',
  'full name',
  'fullname',
  'student name',
  'studentname',
  'candidate name',
  'candidatename',
]);

const REG_HEADERS = new Set([
  'register number',
  'registernumber',
  'register no',
  'registerno',
  'reg no',
  'regno',
  'reg number',
  'regnumber',
  'roll number',
  'rollnumber',
  'roll no',
  'rollno',
  'student id',
  'studentid',
  'id',
]);

const EMAIL_HEADERS = new Set([
  'email',
  'email address',
  'emailaddress',
  'e-mail',
  'mail',
  'student email',
  'studentemail',
]);

const PHONE_HEADERS = new Set([
  'phone number',
  'phonenumber',
  'phone',
  'phone no',
  'phoneno',
  'mobile',
  'mobile number',
  'mobilenumber',
  'mobile no',
  'mobileno',
  'contact',
  'contact number',
  'contactnumber',
]);

const CLAN_HEADERS = new Set([
  'clan name',
  'clanname',
  'clan',
  'team',
  'team name',
  'teamname',
  'house',
  'house name',
  'squad',
  'group',
  'group name',
]);

function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function normalizePhoneDisplay(phone: string): string {
  return phone.trim().replace(/\s+/g, ' ');
}

export const StudentRosterManager: React.FC<StudentRosterManagerProps> = ({
  students,
  onChange,
  compact = false,
  isLiveQuiz = false,
  knownStudents,
}) => {
  const [name, setName] = useState('');
  const [registerNumber, setRegisterNumber] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [clanName, setClanName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [historicalStudents, setHistoricalStudents] = useState<HistoricalStudentSuggestion[]>(
    () => knownStudents || []
  );
  const [isSyncingSheetHistory, setIsSyncingSheetHistory] = useState(false);
  const [activeSuggestField, setActiveSuggestField] = useState<
    'name' | 'registerNumber' | 'email' | null
  >(null);
  const [suggestionOpen, setSuggestionOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const [popoverCoords, setPopoverCoords] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
    placement: 'bottom' | 'top';
  } | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [importStatus, setImportStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [duplicateRecords, setDuplicateRecords] = useState<DuplicateStudentRecord[]>([]);
  const [showDuplicateDetails, setShowDuplicateDetails] = useState(false);
  const [duplicateSearchQuery, setDuplicateSearchQuery] = useState('');
  const [studentPendingDelete, setStudentPendingDelete] = useState<AllowedStudent | null>(null);
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const regInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const suggestionMenuRef = useRef<HTMLDivElement>(null);

  const reloadLocalHistoricalStudents = useCallback(async () => {
    if (knownStudents) {
      setHistoricalStudents(knownStudents);
      return;
    }
    try {
      const list = await adminApi.listHistoricalStudents();
      setHistoricalStudents(list);
    } catch {
      // Ignore storage read failures gracefully
    }
  }, [knownStudents]);

  useEffect(() => {
    reloadLocalHistoricalStudents();
  }, [reloadLocalHistoricalStudents, students.length]);

  const handleSyncFromSheetHistory = async () => {
    if (isSyncingSheetHistory) return;
    setIsSyncingSheetHistory(true);
    try {
      const refreshed = await adminApi.syncHistoricalStudentDirectory();
      setHistoricalStudents(refreshed);
    } finally {
      setIsSyncingSheetHistory(false);
    }
  };

  const filteredSuggestions = useMemo(() => {
    if (!activeSuggestField) return [];
    return filterHistoricalStudentSuggestions(
      historicalStudents,
      {
        name,
        registerNumber,
        email,
        activeField: activeSuggestField,
      },
      students,
      10
    );
  }, [activeSuggestField, historicalStudents, name, registerNumber, email, students]);

  const updatePopoverPosition = useCallback(() => {
    const anchorEl =
      activeSuggestField === 'registerNumber'
        ? regInputRef.current
        : activeSuggestField === 'email'
          ? emailInputRef.current
          : nameInputRef.current;
    if (!anchorEl) return;

    const rect = anchorEl.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const desiredWidth = Math.min(Math.max(rect.width, 400), viewportW - 24);
    const left = Math.max(12, Math.min(rect.left, viewportW - desiredWidth - 12));
    const spaceBelow = viewportH - rect.bottom - 16;
    const spaceAbove = rect.top - 16;

    if (spaceBelow < 220 && spaceAbove > spaceBelow) {
      const maxHeight = Math.min(320, Math.max(160, spaceAbove));
      setPopoverCoords({
        top: Math.max(12, rect.top - 6),
        left,
        width: desiredWidth,
        maxHeight,
        placement: 'top',
      });
    } else {
      const maxHeight = Math.min(320, Math.max(160, spaceBelow));
      setPopoverCoords({
        top: rect.bottom + 6,
        left,
        width: desiredWidth,
        maxHeight,
        placement: 'bottom',
      });
    }
  }, [activeSuggestField]);

  useEffect(() => {
    if (!suggestionOpen || filteredSuggestions.length === 0) {
      setPopoverCoords(null);
      return;
    }
    updatePopoverPosition();

    const handleReposition = () => updatePopoverPosition();
    const handleOutsideMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        nameInputRef.current?.contains(target) ||
        regInputRef.current?.contains(target) ||
        emailInputRef.current?.contains(target) ||
        suggestionMenuRef.current?.contains(target)
      ) {
        return;
      }
      setSuggestionOpen(false);
      setHighlightedIdx(-1);
    };

    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    document.addEventListener('mousedown', handleOutsideMouseDown);
    return () => {
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
      document.removeEventListener('mousedown', handleOutsideMouseDown);
    };
  }, [suggestionOpen, filteredSuggestions.length, updatePopoverPosition]);

  useEffect(() => {
    setHighlightedIdx(filteredSuggestions.length > 0 ? 0 : -1);
  }, [name, registerNumber, email, activeSuggestField, filteredSuggestions.length]);

  const clanSummaryCount = useMemo(() => {
    const unique = new Set(
      students.map((s) => (s.clanName || '').trim().toLowerCase()).filter(Boolean)
    );
    return unique.size;
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.registerNumber.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.phoneNumber.toLowerCase().includes(q) ||
        (s.clanName || '').toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const filteredDuplicates = useMemo(() => {
    const q = duplicateSearchQuery.trim().toLowerCase();
    if (!q) return duplicateRecords;
    return duplicateRecords.filter(
      (d) =>
        d.removedStudent.name.toLowerCase().includes(q) ||
        d.removedStudent.registerNumber.toLowerCase().includes(q) ||
        d.removedStudent.email.toLowerCase().includes(q) ||
        d.removedStudent.phoneNumber.toLowerCase().includes(q) ||
        (d.removedStudent.clanName || '').toLowerCase().includes(q) ||
        d.keptStudent.name.toLowerCase().includes(q) ||
        d.keptStudent.email.toLowerCase().includes(q)
    );
  }, [duplicateRecords, duplicateSearchQuery]);

  const handleAddSingleStudent = () => {
    const cleanName = name.trim();
    const cleanReg = registerNumber.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = normalizePhoneDisplay(phoneNumber);
    const cleanClan = clanName.trim().replace(/\s+/g, ' ');

    if (!cleanName || !cleanReg || !cleanEmail) {
      setFormError('Enter Full Name, Register Number, and Email.');
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      setFormError('Enter a valid email address.');
      return;
    }
    if (cleanPhone && cleanPhone.replace(/\D/g, '').length < 6) {
      setFormError('Enter a valid phone number (or leave Phone Number blank).');
      return;
    }

    const existingMatch = students.find(
      (s) => s.registerNumber.trim().toLowerCase() === cleanReg.toLowerCase()
    );
    if (existingMatch) {
      const dupRecord: DuplicateStudentRecord = {
        id: crypto.randomUUID(),
        source: 'manual_entry',
        duplicateReason: 'already_in_roster',
        removedStudent: {
          name: cleanName,
          registerNumber: cleanReg,
          email: cleanEmail,
          phoneNumber: cleanPhone,
          ...(cleanClan ? { clanName: cleanClan } : {}),
        },
        keptStudent: {
          id: existingMatch.id,
          name: existingMatch.name,
          registerNumber: existingMatch.registerNumber,
          email: existingMatch.email,
          phoneNumber: existingMatch.phoneNumber,
          ...(existingMatch.clanName ? { clanName: existingMatch.clanName } : {}),
        },
      };
      setDuplicateRecords((prev) => [dupRecord, ...prev]);
      setShowDuplicateDetails(true);
      setFormError(
        `Duplicate removed: Register Number "${cleanReg}" is already assigned to "${existingMatch.name}" in this roster. Review duplicate student details below.`
      );
      return;
    }

    const next: AllowedStudent = {
      id: crypto.randomUUID(),
      name: cleanName,
      registerNumber: cleanReg,
      email: cleanEmail,
      phoneNumber: cleanPhone,
      ...(cleanClan ? { clanName: cleanClan } : {}),
    };

    onChange([...students, next]);
    setName('');
    setRegisterNumber('');
    setEmail('');
    setPhoneNumber('');
    setClanName('');
    setFormError(null);
    setImportStatus(null);
    setSuggestionOpen(false);
    setHighlightedIdx(-1);
  };

  const handleApplySuggestion = (item: RankedStudentSuggestion) => {
    setName(item.name);
    setRegisterNumber(item.registerNumber);
    setEmail(item.email);
    setPhoneNumber(item.phoneNumber || '');
    setClanName(item.clanName || '');
    setFormError(null);
    setSuggestionOpen(false);
    setHighlightedIdx(-1);

    if (!item.registerNumber) {
      window.setTimeout(() => regInputRef.current?.focus(), 0);
    } else if (!item.email || !isValidEmail(item.email)) {
      window.setTimeout(() => emailInputRef.current?.focus(), 0);
    }
  };

  const handleQuickAddSuggestion = (item: RankedStudentSuggestion) => {
    if (item.alreadyInRoster) return;
    const cleanName = item.name.trim();
    const cleanReg = item.registerNumber.trim();
    const cleanEmail = item.email.trim().toLowerCase();
    const cleanPhone = normalizePhoneDisplay(item.phoneNumber || '');
    const cleanClan = (item.clanName || '').trim().replace(/\s+/g, ' ');

    if (!cleanName || !cleanReg || !cleanEmail || !isValidEmail(cleanEmail)) {
      handleApplySuggestion(item);
      setFormError('Complete Name, Register Number, and valid Email before adding.');
      return;
    }

    const next: AllowedStudent = {
      id: crypto.randomUUID(),
      name: cleanName,
      registerNumber: cleanReg,
      email: cleanEmail,
      phoneNumber: cleanPhone,
      ...(cleanClan ? { clanName: cleanClan } : {}),
    };

    onChange([...students, next]);
    setName('');
    setRegisterNumber('');
    setEmail('');
    setPhoneNumber('');
    setClanName('');
    setFormError(null);
    setImportStatus(null);
    setSuggestionOpen(false);
    setHighlightedIdx(-1);
    window.setTimeout(() => nameInputRef.current?.focus(), 0);
  };

  const handleRemoveStudent = (id: string) => {
    const target = students.find((s) => s.id === id);
    if (!target) return;
    setStudentPendingDelete(target);
  };

  const handleConfirmRemoveStudent = () => {
    if (!studentPendingDelete) return;
    onChange(students.filter((s) => s.id !== studentPendingDelete.id));
    setStudentPendingDelete(null);
  };

  const handleClearAll = () => {
    setShowClearAllConfirm(true);
  };

  const handleConfirmClearAll = () => {
    onChange([]);
    setDuplicateRecords([]);
    setShowDuplicateDetails(false);
    setImportStatus(null);
    setFormError(null);
    setShowClearAllConfirm(false);
  };

  const handleUseDuplicateInstead = (record: DuplicateStudentRecord) => {
    const updatedRoster = students.map((s) => {
      if (
        s.id === record.keptStudent.id ||
        s.registerNumber.trim().toLowerCase() ===
          record.removedStudent.registerNumber.trim().toLowerCase()
      ) {
        return {
          ...s,
          name: record.removedStudent.name,
          registerNumber: record.removedStudent.registerNumber,
          email: record.removedStudent.email,
          phoneNumber: record.removedStudent.phoneNumber,
          ...(record.removedStudent.clanName
            ? { clanName: record.removedStudent.clanName }
            : { clanName: undefined }),
        };
      }
      return s;
    });

    onChange(updatedRoster);
    setDuplicateRecords((prev) => prev.filter((item) => item.id !== record.id));
    setImportStatus({
      type: 'success',
      message: `Updated roster record for "${record.removedStudent.registerNumber}" with "${record.removedStudent.name}"'s details.`,
    });
  };

  const handleDismissDuplicate = (id: string) => {
    setDuplicateRecords((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDownloadDuplicatesCsv = () => {
    if (duplicateRecords.length === 0) return;
    const escapeCsv = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;
    const header = [
      'Source',
      'Row Number',
      'Duplicate Reason',
      'Removed Student Name',
      'Register Number',
      'Removed Student Email',
      'Removed Student Phone',
      'Removed Student Clan',
      'Kept Roster Student Name',
      'Kept Roster Email',
      'Kept Roster Phone',
      'Kept Roster Clan',
    ].join(',');

    const lines = duplicateRecords.map((d) =>
      [
        escapeCsv(d.source === 'file_import' ? d.fileName || 'File Import' : 'Manual Entry'),
        escapeCsv(d.rowNumber ? `Row ${d.rowNumber}` : 'Manual'),
        escapeCsv(
          d.duplicateReason === 'already_in_roster'
            ? 'Already in Roster'
            : `Duplicate Row in File${d.earlierRowNumber ? ` (First seen at Row ${d.earlierRowNumber})` : ''}`
        ),
        escapeCsv(d.removedStudent.name),
        escapeCsv(d.removedStudent.registerNumber),
        escapeCsv(d.removedStudent.email),
        escapeCsv(d.removedStudent.phoneNumber),
        escapeCsv(d.removedStudent.clanName || ''),
        escapeCsv(d.keptStudent.name),
        escapeCsv(d.keptStudent.email),
        escapeCsv(d.keptStudent.phoneNumber),
        escapeCsv(d.keptStudent.clanName || ''),
      ].join(',')
    );

    const csv = [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'removed-duplicate-students.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const processImportedFile = async (file: File) => {
    setImportStatus(null);
    setFormError(null);

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      setImportStatus({
        type: 'error',
        message: 'Unsupported file type. Upload an Excel (.xlsx, .xls) or CSV (.csv) file.',
      });
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', raw: false });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setImportStatus({
          type: 'error',
          message: 'The uploaded workbook has no tabs.',
        });
        return;
      }

      const sheet = workbook.Sheets[firstSheetName];
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: '',
        blankrows: false,
      });

      if (rows.length < 2) {
        setImportStatus({
          type: 'error',
          message:
            'The file must contain a header row (Row 1) and at least one student row starting at Row 2.',
        });
        return;
      }

      const rawHeaders = (rows[0] || []).map((cell) => normalizeHeader(String(cell ?? '')));
      const nameCol = rawHeaders.findIndex((h) => NAME_HEADERS.has(h));
      const regCol = rawHeaders.findIndex((h) => REG_HEADERS.has(h));
      const emailCol = rawHeaders.findIndex((h) => EMAIL_HEADERS.has(h));
      const phoneCol = rawHeaders.findIndex((h) => PHONE_HEADERS.has(h));
      const clanCol = rawHeaders.findIndex((h) => CLAN_HEADERS.has(h));

      const missingCols: string[] = [];
      if (nameCol === -1) missingCols.push('Name');
      if (regCol === -1) missingCols.push('Register Number');
      if (emailCol === -1) missingCols.push('Email');

      if (missingCols.length > 0) {
        setImportStatus({
          type: 'error',
          message: `Missing required column header(s): ${missingCols.join(', ')}. Row 1 must include Name, Register Number, and Email (optional: Phone Number, Clan Name).`,
        });
        return;
      }

      const existingRegLookup = new Map<
        string,
        {
          student: AllowedStudent;
          origin: 'existing_roster' | 'earlier_file_row';
          rowNumber?: number;
        }
      >();
      students.forEach((s) => {
        existingRegLookup.set(s.registerNumber.trim().toLowerCase(), {
          student: s,
          origin: 'existing_roster',
        });
      });

      const imported: AllowedStudent[] = [];
      const detectedDuplicates: DuplicateStudentRecord[] = [];
      let skippedDuplicates = 0;
      let skippedInvalid = 0;

      for (let i = 1; i < rows.length; i++) {
        const row = rows[i] || [];
        const rawName = String(row[nameCol] ?? '').trim();
        const rawReg = String(row[regCol] ?? '').trim();
        const rawEmail = String(row[emailCol] ?? '').trim().toLowerCase();
        const rawPhone =
          phoneCol >= 0 ? normalizePhoneDisplay(String(row[phoneCol] ?? '')) : '';
        const rawClan = clanCol >= 0 ? String(row[clanCol] ?? '').trim().replace(/\s+/g, ' ') : '';

        if (!rawName && !rawReg && !rawEmail && !rawPhone) {
          continue;
        }

        if (!rawName || !rawReg || !rawEmail || !isValidEmail(rawEmail)) {
          skippedInvalid++;
          continue;
        }

        const regKey = rawReg.toLowerCase();
        const existingEntry = existingRegLookup.get(regKey);
        if (existingEntry) {
          skippedDuplicates++;
          detectedDuplicates.push({
            id: crypto.randomUUID(),
            source: 'file_import',
            fileName: file.name,
            rowNumber: i + 1,
            duplicateReason:
              existingEntry.origin === 'existing_roster'
                ? 'already_in_roster'
                : 'duplicate_in_same_file',
            earlierRowNumber: existingEntry.rowNumber,
            removedStudent: {
              name: rawName,
              registerNumber: rawReg,
              email: rawEmail,
              phoneNumber: rawPhone,
              ...(rawClan ? { clanName: rawClan } : {}),
            },
            keptStudent: {
              id: existingEntry.student.id,
              name: existingEntry.student.name,
              registerNumber: existingEntry.student.registerNumber,
              email: existingEntry.student.email,
              phoneNumber: existingEntry.student.phoneNumber,
              ...(existingEntry.student.clanName
                ? { clanName: existingEntry.student.clanName }
                : {}),
            },
          });
          continue;
        }

        const newStudent: AllowedStudent = {
          id: crypto.randomUUID(),
          name: rawName,
          registerNumber: rawReg,
          email: rawEmail,
          phoneNumber: rawPhone,
          ...(rawClan ? { clanName: rawClan } : {}),
        };
        existingRegLookup.set(regKey, {
          student: newStudent,
          origin: 'earlier_file_row',
          rowNumber: i + 1,
        });
        imported.push(newStudent);
      }

      if (detectedDuplicates.length > 0) {
        setDuplicateRecords((prev) => [...detectedDuplicates, ...prev]);
        setShowDuplicateDetails(true);
      }

      if (imported.length === 0) {
        setImportStatus({
          type: 'error',
          message:
            skippedDuplicates > 0 && skippedInvalid === 0
              ? `All ${skippedDuplicates} row(s) from "${file.name}" were removed as duplicates because their Register Numbers already exist in the roster.`
              : `No valid student rows were added (${skippedInvalid} invalid/incomplete, ${skippedDuplicates} duplicate). Check that all 4 columns have valid values.`,
        });
        return;
      }

      onChange([...students, ...imported]);

      const notes: string[] = [];
      if (skippedDuplicates > 0) notes.push(`${skippedDuplicates} duplicate removed`);
      if (skippedInvalid > 0) notes.push(`${skippedInvalid} incomplete/invalid skipped`);
      setImportStatus({
        type: 'success',
        message: `Added ${imported.length} student${imported.length === 1 ? '' : 's'} from "${file.name}"${notes.length > 0 ? ` (${notes.join(', ')})` : ''}.`,
      });
    } catch {
      setImportStatus({
        type: 'error',
        message: 'Could not read that file. Verify it is a valid .xlsx, .xls, or .csv file.',
      });
    }
  };

  const handleDownloadSampleCsv = () => {
    const csv = [
      'Name,Register Number,Email,Phone Number,Clan Name',
      'Aarav Sharma,REG2026-001,aarav.sharma@university.edu,+91 9876543210,Falcon',
      'Meera Krishnan,REG2026-002,meera.krishnan@university.edu,+91 9123456780,Phoenix',
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'talent-iq-students-template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadSampleExcel = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['Name', 'Register Number', 'Email', 'Phone Number', 'Clan Name'],
      ['Aarav Sharma', 'REG2026-001', 'aarav.sharma@university.edu', '+91 9876543210', 'Falcon'],
      ['Meera Krishnan', 'REG2026-002', 'meera.krishnan@university.edu', '+91 9123456780', 'Phoenix'],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students');
    XLSX.writeFile(wb, 'talent-iq-students-template.xlsx');
  };

  const handleFieldKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    field?: 'name' | 'registerNumber' | 'email'
  ) => {
    if (field && suggestionOpen && filteredSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIdx((prev) =>
          prev < filteredSuggestions.length - 1 ? prev + 1 : 0
        );
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIdx((prev) =>
          prev > 0 ? prev - 1 : filteredSuggestions.length - 1
        );
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSuggestionOpen(false);
        setHighlightedIdx(-1);
        return;
      }
      if (e.key === 'Enter' && highlightedIdx >= 0 && filteredSuggestions[highlightedIdx]) {
        e.preventDefault();
        handleApplySuggestion(filteredSuggestions[highlightedIdx]);
        return;
      }
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddSingleStudent();
    }
  };

  return (
    <div className="space-y-4">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0071E3]/10 text-[#0071E3]">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-[#1D1D1F]">
              Authorized Students for This Exam
            </h3>
            <p className="text-xs text-[#6E6E73]">
              {students.length > 0
                ? `${students.length} student${students.length === 1 ? '' : 's'} registered — only candidates matching these exact details can attend.`
                : 'Add students manually or drop an Excel/CSV file to restrict exam access to listed candidates.'}
            </p>
          </div>
        </div>

        {students.length > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF9EE] px-3 py-1 text-[11px] font-semibold text-[#1E6F31] tabular-nums">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#248A3D]" />
            Verified Roster Active ({students.length})
          </span>
        )}
      </div>

      {/* Add Individual Student Row */}
      <div className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[#1D1D1F]">Add Student Manually</span>
            {historicalStudents.length > 0 && (
              <>
                <span aria-hidden="true" className="text-[#86868B]">
                  ·
                </span>
                <span className="text-[11px] text-[#6E6E73] tabular-nums">
                  {historicalStudents.length} historical student record
                  {historicalStudents.length === 1 ? '' : 's'} ready for autofill
                </span>
              </>
            )}
          </div>
          {typeof navigator === 'undefined' || navigator.onLine ? (
            <button
              type="button"
              onClick={handleSyncFromSheetHistory}
              disabled={isSyncingSheetHistory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1D1D1F] hover:border-[#0071E3]/40 hover:text-[#0071E3] disabled:opacity-60 transition-colors"
              title="Pull latest student names and IDs from your Google Sheets"
            >
              {isSyncingSheetHistory ? (
                <Loader2 className="h-3 w-3 animate-spin text-[#0071E3]" />
              ) : (
                <RefreshCw className="h-3 w-3 text-[#0071E3]" />
              )}
              {isSyncingSheetHistory ? 'Syncing Sheet…' : 'Sync Sheet History'}
            </button>
          ) : null}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative">
            <input
              ref={nameInputRef}
              type="text"
              value={name}
              autoComplete="off"
              onFocus={() => {
                setActiveSuggestField('name');
                if (historicalStudents.length > 0) setSuggestionOpen(true);
              }}
              onChange={(e) => {
                setName(e.target.value);
                setFormError(null);
                setActiveSuggestField('name');
                if (historicalStudents.length > 0) setSuggestionOpen(true);
              }}
              onKeyDown={(e) => handleFieldKeyDown(e, 'name')}
              placeholder="Full Name (type for suggestions)"
              aria-label="Student Full Name"
              aria-expanded={suggestionOpen && activeSuggestField === 'name'}
              aria-autocomplete="list"
              className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-3 focus:ring-[#0071E3]/15"
            />
          </div>
          <input
            ref={regInputRef}
            type="text"
            value={registerNumber}
            autoComplete="off"
            onFocus={() => {
              setActiveSuggestField('registerNumber');
              if (registerNumber.trim() && historicalStudents.length > 0) {
                setSuggestionOpen(true);
              }
            }}
            onChange={(e) => {
              setRegisterNumber(e.target.value);
              setFormError(null);
              setActiveSuggestField('registerNumber');
              if (historicalStudents.length > 0) setSuggestionOpen(true);
            }}
            onKeyDown={(e) => handleFieldKeyDown(e, 'registerNumber')}
            placeholder="Register Number"
            aria-label="Student Register Number"
            aria-expanded={suggestionOpen && activeSuggestField === 'registerNumber'}
            aria-autocomplete="list"
            className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-3 focus:ring-[#0071E3]/15"
          />
          <input
            ref={emailInputRef}
            type="email"
            value={email}
            autoComplete="off"
            onFocus={() => {
              setActiveSuggestField('email');
              if (email.trim() && historicalStudents.length > 0) {
                setSuggestionOpen(true);
              }
            }}
            onChange={(e) => {
              setEmail(e.target.value);
              setFormError(null);
              setActiveSuggestField('email');
              if (historicalStudents.length > 0) setSuggestionOpen(true);
            }}
            onKeyDown={(e) => handleFieldKeyDown(e, 'email')}
            placeholder="Email Address"
            aria-label="Student Email"
            aria-expanded={suggestionOpen && activeSuggestField === 'email'}
            aria-autocomplete="list"
            className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-3 focus:ring-[#0071E3]/15"
          />
          <input
            type="tel"
            value={phoneNumber}
            onChange={(e) => {
              setPhoneNumber(e.target.value);
              setFormError(null);
            }}
            onKeyDown={(e) => handleFieldKeyDown(e)}
            placeholder="Phone Number (Optional)"
            aria-label="Student Phone Number (Optional)"
            className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-3 focus:ring-[#0071E3]/15"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={clanName}
              onChange={(e) => {
                setClanName(e.target.value);
                setFormError(null);
              }}
              onKeyDown={(e) => handleFieldKeyDown(e)}
              placeholder={isLiveQuiz ? 'Clan Name (e.g. Falcon)' : 'Clan Name (Optional)'}
              aria-label="Student Clan Name"
              className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-3 focus:ring-[#0071E3]/15"
            />
            <button
              type="button"
              onClick={handleAddSingleStudent}
              className="inline-flex items-center gap-1 rounded-xl bg-[#1D1D1F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3A3A3C] transition-colors shrink-0 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </div>

        {formError && (
          <p className="flex items-center gap-1.5 text-xs text-[#D70015]">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {formError}
          </p>
        )}
      </div>

      {/* Drag & Drop Excel / CSV Import + Clear Formatting Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
            const droppedFile = e.dataTransfer.files?.[0];
            if (droppedFile) {
              processImportedFile(droppedFile);
            }
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`lg:col-span-6 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-6 text-center transition-all ${
            isDragging
              ? 'border-[#0071E3] bg-[#0071E3]/[0.06]'
              : 'border-black/[0.14] bg-white/80 hover:border-[#0071E3]/60 hover:bg-[#F5F5F7]/70'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              const selected = e.target.files?.[0];
              if (selected) processImportedFile(selected);
              e.target.value = '';
            }}
          />
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0071E3]/10 text-[#0071E3] mb-2.5">
            <Upload className="h-5 w-5" />
          </div>
          <p className="text-xs font-semibold text-[#1D1D1F]">
            Drop Excel or CSV file here, or click to browse
          </p>
          <p className="text-[11px] text-[#6E6E73] mt-1">
            Supports <span className="font-mono font-medium">.xlsx</span>,{' '}
            <span className="font-mono font-medium">.xls</span>, and{' '}
            <span className="font-mono font-medium">.csv</span> files
          </p>
        </div>

        {/* File Format Rules Card */}
        <div className="lg:col-span-6 rounded-2xl border border-black/[0.08] bg-white/85 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#248A3D]" />
              Excel / CSV File Rules
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className="inline-flex items-center gap-1 rounded-full border border-black/[0.1] bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-medium text-[#1D1D1F] hover:bg-[#EBEBF0] transition-colors"
              >
                <Download className="h-3 w-3" />
                Sample CSV
              </button>
              <button
                type="button"
                onClick={handleDownloadSampleExcel}
                className="inline-flex items-center gap-1 rounded-full border border-[#0071E3]/25 bg-[#0071E3]/[0.06] px-2.5 py-1 text-[11px] font-medium text-[#0071E3] hover:bg-[#0071E3]/10 transition-colors"
              >
                <Download className="h-3 w-3" />
                Sample Excel
              </button>
            </div>
          </div>

          <ul className="space-y-1 text-[11px] leading-relaxed text-[#6E6E73]">
            <li>
              <strong className="text-[#1D1D1F]">Row 1 Headers:</strong>{' '}
              <span className="font-mono text-[#1D1D1F]">Name</span>,{' '}
              <span className="font-mono text-[#1D1D1F]">Register Number</span>,{' '}
              <span className="font-mono text-[#1D1D1F]">Email</span>, plus optional{' '}
              <span className="font-mono text-[#1D1D1F]">Phone Number</span> &amp;{' '}
              <span className="font-mono text-[#1D1D1F]">Clan Name</span> (used in Live Quiz Leaderboards).
            </li>
            <li>
              <strong className="text-[#1D1D1F]">Row 2+ Student Rows:</strong> Every row must
              include Name, Register Number, and a valid Email. Duplicate register numbers are automatically removed and logged below so you can inspect their details.
            </li>
            <li>
              <strong className="text-[#1D1D1F]">Access Lock:</strong> Candidates must enter
              matching details from this roster to unlock the session.
            </li>
          </ul>
        </div>
      </div>

      {importStatus && (
        <div
          role="status"
          className={`rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
            importStatus.type === 'success'
              ? 'border-[#248A3D]/20 bg-[#EBF9EE] text-[#1E6F31]'
              : 'border-[#D70015]/20 bg-[#FFECEE] text-[#D70015]'
          }`}
        >
          <div className="flex items-center gap-2">
            {importStatus.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#248A3D]" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-[#D70015]" />
            )}
            <span>{importStatus.message}</span>
          </div>
          {duplicateRecords.length > 0 && (
            <button
              type="button"
              onClick={() => setShowDuplicateDetails((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#B25000]/30 bg-[#FFF8EE] px-2.5 py-1 text-[11px] font-semibold text-[#9A4400] hover:bg-[#FFEED6] transition-colors shrink-0"
            >
              <Eye className="h-3.5 w-3.5" />
              {showDuplicateDetails
                ? 'Hide Duplicate Student Details'
                : `View Duplicate Student Details (${duplicateRecords.length})`}
            </button>
          )}
        </div>
      )}

      {/* Removed Duplicate Student Details Inspector */}
      {duplicateRecords.length > 0 && (
        <div className="rounded-2xl border border-[#F5A623]/40 bg-[#FFFDF9] overflow-hidden shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F5A623]/25 bg-[#FFF7E8] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F5A623]/20 text-[#9A4400] shrink-0">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[#1D1D1F]">
                    Removed Duplicate Student Data ({duplicateRecords.length})
                  </span>
                  <span className="rounded-md bg-[#9A4400]/10 px-2 py-0.5 text-[10px] font-semibold text-[#9A4400] tabular-nums">
                    Skipped During Add
                  </span>
                </div>
                <p className="text-[11px] text-[#6E6E73]">
                  These student entries shared a Register Number with an existing record and were removed from the adding process. Inspect their full details or replace the kept roster entry.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadDuplicatesCsv}
                className="inline-flex items-center gap-1 rounded-lg border border-black/[0.12] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
              >
                <Download className="h-3 w-3" />
                Export Duplicates CSV
              </button>
              <button
                type="button"
                onClick={() => setShowDuplicateDetails((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#9A4400]/25 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#9A4400] hover:bg-[#FFF3DC] transition-colors"
              >
                <Eye className="h-3.5 w-3.5" />
                {showDuplicateDetails ? 'Hide Details' : `See Duplicate Details (${duplicateRecords.length})`}
                {showDuplicateDetails ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDuplicateRecords([]);
                  setShowDuplicateDetails(false);
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-[#6E6E73] hover:bg-black/[0.05] hover:text-[#1D1D1F] transition-colors"
                title="Clear duplicate student log"
              >
                <X className="h-3.5 w-3.5" />
                Clear Log
              </button>
            </div>
          </div>

          {showDuplicateDetails && (
            <div className="p-3.5 space-y-3">
              {duplicateRecords.length > 3 && (
                <div className="flex items-center justify-between gap-2">
                  <div className="relative flex-1 max-w-xs">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
                    <input
                      type="text"
                      value={duplicateSearchQuery}
                      onChange={(e) => setDuplicateSearchQuery(e.target.value)}
                      placeholder="Search duplicate name, reg no, email..."
                      className="w-full rounded-lg border border-black/[0.12] bg-white pl-8 pr-3 py-1.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>
                  <span className="text-[11px] text-[#6E6E73] tabular-nums">
                    Showing {filteredDuplicates.length} of {duplicateRecords.length} removed duplicate{duplicateRecords.length === 1 ? '' : 's'}
                  </span>
                </div>
              )}

              <div className={`overflow-auto rounded-xl border border-black/[0.08] bg-white ${compact ? 'max-h-56' : 'max-h-72'}`}>
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-black/[0.06] bg-[#F5F5F7] text-[11px] font-semibold text-[#6E6E73]">
                    <tr>
                      <th className="px-3 py-2">Source & Reason</th>
                      <th className="px-3 py-2">Register No.</th>
                      <th className="px-3 py-2">Removed Duplicate Student Detail</th>
                      <th className="px-3 py-2">Kept Student Detail in Roster</th>
                      <th className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06]">
                    {filteredDuplicates.map((dup) => {
                      const nameDiff =
                        dup.removedStudent.name.trim().toLowerCase() !==
                        dup.keptStudent.name.trim().toLowerCase();
                      const emailDiff =
                        dup.removedStudent.email.trim().toLowerCase() !==
                        dup.keptStudent.email.trim().toLowerCase();
                      const phoneDiff =
                        dup.removedStudent.phoneNumber.trim() !==
                        dup.keptStudent.phoneNumber.trim();
                      const clanDiff =
                        (dup.removedStudent.clanName || '').trim().toLowerCase() !==
                        (dup.keptStudent.clanName || '').trim().toLowerCase();
                      const isIdentical = !nameDiff && !emailDiff && !phoneDiff && !clanDiff;

                      return (
                        <tr key={dup.id} className="hover:bg-[#FFFDF7] align-top">
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <div className="font-semibold text-[#1D1D1F]">
                              {dup.source === 'file_import'
                                ? `${dup.rowNumber ? `Row ${dup.rowNumber}` : 'File Row'}${dup.fileName ? ` · ${dup.fileName}` : ''}`
                                : 'Manual Entry'}
                            </div>
                            <span
                              className={`mt-1 inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                dup.duplicateReason === 'already_in_roster'
                                  ? 'bg-[#FFECEE] text-[#D70015]'
                                  : 'bg-[#FFF3DC] text-[#9A4400]'
                              }`}
                            >
                              {dup.duplicateReason === 'already_in_roster'
                                ? 'Already in Roster'
                                : `Duplicate Row in File${dup.earlierRowNumber ? ` (Row ${dup.earlierRowNumber})` : ''}`}
                            </span>
                          </td>

                          <td className="px-3 py-2.5 font-mono font-semibold text-[#1D1D1F] whitespace-nowrap">
                            {dup.removedStudent.registerNumber}
                          </td>

                          <td className="px-3 py-2.5">
                            <div className="space-y-0.5">
                              <div className="font-semibold text-[#1D1D1F] flex items-center gap-1.5">
                                <span>{dup.removedStudent.name}</span>
                                {nameDiff && (
                                  <span className="rounded bg-[#FFF3DC] px-1.5 py-0.2 text-[10px] font-medium text-[#9A4400]">
                                    Diff Name
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#6E6E73] flex flex-wrap items-center gap-1.5">
                                <span>{dup.removedStudent.email}</span>
                                {emailDiff && (
                                  <span className="rounded bg-[#FFF3DC] px-1.5 py-0.2 text-[10px] font-medium text-[#9A4400]">
                                    Diff Email
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-[11px] text-[#6E6E73] flex flex-wrap items-center gap-1.5">
                                <span>{dup.removedStudent.phoneNumber}</span>
                                {phoneDiff && (
                                  <span className="rounded bg-[#FFF3DC] px-1.5 py-0.2 font-sans text-[10px] font-medium text-[#9A4400]">
                                    Diff Phone
                                  </span>
                                )}
                              </div>
                              {(dup.removedStudent.clanName || clanDiff) && (
                                <div className="text-[11px] text-[#0071E3] font-medium">
                                  Clan: {dup.removedStudent.clanName || '—'}
                                </div>
                              )}
                            </div>
                          </td>

                          <td className="px-3 py-2.5">
                            <div className="space-y-0.5">
                              <div className="font-medium text-[#1D1D1F] flex items-center gap-1.5">
                                <span>{dup.keptStudent.name}</span>
                                {isIdentical && (
                                  <span className="rounded bg-[#EBF9EE] px-1.5 py-0.5 text-[10px] font-semibold text-[#1E6F31]">
                                    Exact Same Data
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#6E6E73]">
                                {dup.keptStudent.email}
                              </div>
                              <div className="font-mono text-[11px] text-[#6E6E73]">
                                {dup.keptStudent.phoneNumber}
                              </div>
                              {dup.keptStudent.clanName && (
                                <div className="text-[11px] text-[#0071E3] font-medium">
                                  Clan: {dup.keptStudent.clanName}
                                </div>
                              )}
                            </div>
                          </td>

                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {!isIdentical && (
                                <button
                                  type="button"
                                  onClick={() => handleUseDuplicateInstead(dup)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#0071E3]/30 bg-[#0071E3]/[0.08] px-2.5 py-1 text-[11px] font-semibold text-[#0071E3] hover:bg-[#0071E3]/15 transition-colors"
                                  title="Replace kept roster student details with this duplicate entry's details"
                                >
                                  <ArrowRightLeft className="h-3 w-3" />
                                  Use This Detail
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDismissDuplicate(dup.id)}
                                className="rounded-lg p-1 text-[#86868B] hover:bg-black/[0.06] hover:text-[#1D1D1F] transition-colors"
                                aria-label="Dismiss duplicate entry"
                                title="Dismiss from duplicate log"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Added Students List */}
      {students.length > 0 && (
        <div className="rounded-2xl border border-black/[0.08] bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] bg-[#FBFBFD] px-4 py-2.5">
            <span className="text-xs font-semibold text-[#1D1D1F] tabular-nums">
              Registered Candidates ({students.length}
              {clanSummaryCount > 0 ? ` · ${clanSummaryCount} Clan${clanSummaryCount === 1 ? '' : 's'}` : ''})
            </span>

            <div className="flex items-center gap-2.5">
              {students.length > 4 && (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter students or clan..."
                    className="w-48 rounded-full border border-black/[0.1] bg-white pl-8 pr-3 py-1 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
              )}
              <button
                type="button"
                onClick={handleClearAll}
                className="text-xs font-medium text-[#D70015] hover:underline"
              >
                Clear All
              </button>
            </div>
          </div>

          <div className={`overflow-auto ${compact ? 'max-h-48' : 'max-h-72'}`}>
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-black/[0.06] bg-[#F5F5F7] text-[11px] font-semibold text-[#6E6E73]">
                <tr>
                  <th className="px-3.5 py-2">#</th>
                  <th className="px-3.5 py-2">Name</th>
                  <th className="px-3.5 py-2">Register Number</th>
                  <th className="px-3.5 py-2">Clan Name</th>
                  <th className="px-3.5 py-2">Email</th>
                  <th className="px-3.5 py-2">Phone Number</th>
                  <th className="px-3.5 py-2 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {filteredStudents.map((student, idx) => (
                  <tr key={student.id} className="hover:bg-[#F5F5F7]/50">
                    <td className="px-3.5 py-2 font-mono text-[#86868B] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-3.5 py-2 font-medium text-[#1D1D1F]">{student.name}</td>
                    <td className="px-3.5 py-2 font-mono text-[#1D1D1F]">
                      {student.registerNumber}
                    </td>
                    <td className="px-3.5 py-2 text-[#1D1D1F]">
                      {student.clanName ? (
                        <span className="font-medium text-[#0071E3]">{student.clanName}</span>
                      ) : (
                        <span className="text-[#86868B]">—</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2 text-[#6E6E73]">{student.email}</td>
                    <td className="px-3.5 py-2 font-mono text-[#6E6E73]">
                      {student.phoneNumber}
                    </td>
                    <td className="px-3.5 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoveStudent(student.id)}
                        className="rounded-full p-1 text-[#86868B] hover:bg-[#FFECEE] hover:text-[#D70015] transition-colors"
                        aria-label={`Remove ${student.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {studentPendingDelete && (
        <ConfirmModal
          isOpen={Boolean(studentPendingDelete)}
          title={`Delete Student "${studentPendingDelete.name}" from Roster?`}
          description="This removes this candidate from the authorized roster for this session/paper."
          details={[
            `Student Name: ${studentPendingDelete.name}`,
            `Register Number: ${studentPendingDelete.registerNumber}`,
            `Email: ${studentPendingDelete.email}`,
            `Phone Number: ${studentPendingDelete.phoneNumber}`,
          ]}
          typedConfirmation={{
            expectedValue: studentPendingDelete.registerNumber || studentPendingDelete.name,
            label:
              'Step 1 (Guidance): Write the student Register Number shown below to confirm removal:',
          }}
          acceptConfirmationLabel={`I consciously accept to remove "${studentPendingDelete.name}" (${studentPendingDelete.registerNumber}) from this roster.`}
          confirmLabel="Delete Student"
          variant="danger"
          onConfirm={handleConfirmRemoveStudent}
          onCancel={() => setStudentPendingDelete(null)}
        />
      )}

      {showClearAllConfirm && (
        <ConfirmModal
          isOpen={showClearAllConfirm}
          title={`Clear All ${students.length} Student(s) from Roster?`}
          description="This permanently removes all registered students from this exam's authorized candidate list."
          details={[
            `${students.length} registered student(s) will be removed`,
            ...(clanSummaryCount > 0 ? [`${clanSummaryCount} Clan group(s) will be cleared`] : []),
          ]}
          typedConfirmation={{
            expectedValue: 'CLEAR ROSTER',
            label: 'Step 1 (Guidance): Write "CLEAR ROSTER" below to confirm clearing all students:',
          }}
          acceptConfirmationLabel={`I consciously accept to clear all ${students.length} student(s) from this exam's roster.`}
          confirmLabel="Clear All Students"
          variant="danger"
          onConfirm={handleConfirmClearAll}
          onCancel={() => setShowClearAllConfirm(false)}
        />
      )}

      {suggestionOpen &&
        popoverCoords &&
        filteredSuggestions.length > 0 &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={suggestionMenuRef}
            role="listbox"
            aria-label="Student suggestions from previous sheets"
            style={{
              position: 'fixed',
              top: popoverCoords.placement === 'bottom' ? popoverCoords.top : undefined,
              bottom:
                popoverCoords.placement === 'top'
                  ? window.innerHeight - popoverCoords.top
                  : undefined,
              left: popoverCoords.left,
              width: popoverCoords.width,
              maxHeight: popoverCoords.maxHeight,
              zIndex: 95,
            }}
            className="flex flex-col overflow-hidden rounded-2xl border border-black/[0.12] bg-white shadow-[0_18px_42px_-12px_rgba(0,0,0,0.22)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] bg-[#FBFBFD] px-3.5 py-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1D1D1F]">
                <History className="h-3.5 w-3.5 text-[#0071E3]" />
                <span>Suggestions from Sheet &amp; Past Exams</span>
              </div>
              <span className="text-[11px] text-[#6E6E73] tabular-nums">
                {filteredSuggestions.length} match{filteredSuggestions.length === 1 ? '' : 'es'}
              </span>
            </div>

            <div className="overflow-y-auto divide-y divide-black/[0.05]">
              {filteredSuggestions.map((item, idx) => {
                const isHighlighted = idx === highlightedIdx;
                const canQuickAdd =
                  !item.alreadyInRoster &&
                  Boolean(item.name.trim()) &&
                  Boolean(item.registerNumber.trim()) &&
                  isValidEmail(item.email);

                return (
                  <div
                    key={item.key}
                    role="option"
                    aria-selected={isHighlighted}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleApplySuggestion(item);
                    }}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer transition-colors ${
                      isHighlighted ? 'bg-[#0071E3]/[0.08]' : 'hover:bg-[#F5F5F7]/80'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="truncate text-xs font-semibold text-[#1D1D1F]">
                          {item.name}
                        </span>
                        {item.registerNumber && (
                          <span className="font-mono text-[11px] font-semibold text-[#0071E3] tabular-nums">
                            {item.registerNumber}
                          </span>
                        )}
                        {item.alreadyInRoster && (
                          <span className="text-[11px] font-medium text-[#248A3D]">
                            · Already in roster
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#6E6E73]">
                        <span className="truncate">
                          {item.email || 'No email on record'}
                        </span>
                        {item.phoneNumber && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{item.phoneNumber}</span>
                          </>
                        )}
                        {item.clanName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-[#1D1D1F]">Clan: {item.clanName}</span>
                          </>
                        )}
                      </div>

                      <div className="truncate text-[10px] text-[#86868B] tabular-nums">
                        {item.sourceLabel}
                        {item.examDate ? ` · ${item.examDate}` : ''}
                        {item.sourcesCount > 1 ? ` · ${item.sourcesCount} records` : ''}
                      </div>
                    </div>

                    {canQuickAdd ? (
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleQuickAddSuggestion(item);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#0071E3]/25 bg-[#0071E3]/[0.08] px-2.5 py-1.5 text-[11px] font-semibold text-[#0071E3] hover:bg-[#0071E3] hover:text-white transition-colors shrink-0 whitespace-nowrap"
                        title="Add student to this exam roster immediately"
                      >
                        <Plus className="h-3 w-3" />
                        Add
                      </button>
                    ) : !item.alreadyInRoster ? (
                      <span className="text-[11px] font-medium text-[#0071E3] shrink-0 whitespace-nowrap">
                        Fill
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
