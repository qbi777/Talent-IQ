import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import type { AllowedStudent } from '../types';

interface StudentRosterManagerProps {
  students: AllowedStudent[];
  onChange: (students: AllowedStudent[]) => void;
  compact?: boolean;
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
}) => {
  const [name, setName] = useState('');
  const [registerNumber, setRegisterNumber] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [importStatus, setImportStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.registerNumber.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.phoneNumber.toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const handleAddSingleStudent = () => {
    const cleanName = name.trim();
    const cleanReg = registerNumber.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = normalizePhoneDisplay(phoneNumber);

    if (!cleanName || !cleanReg || !cleanEmail || !cleanPhone) {
      setFormError('Enter Full Name, Register Number, Email, and Phone Number.');
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      setFormError('Enter a valid email address.');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 6) {
      setFormError('Enter a valid phone number.');
      return;
    }

    const regExists = students.some(
      (s) => s.registerNumber.trim().toLowerCase() === cleanReg.toLowerCase()
    );
    if (regExists) {
      setFormError(`Register Number "${cleanReg}" is already in this exam's roster.`);
      return;
    }

    const next: AllowedStudent = {
      id: crypto.randomUUID(),
      name: cleanName,
      registerNumber: cleanReg,
      email: cleanEmail,
      phoneNumber: cleanPhone,
    };

    onChange([...students, next]);
    setName('');
    setRegisterNumber('');
    setEmail('');
    setPhoneNumber('');
    setFormError(null);
    setImportStatus(null);
  };

  const handleRemoveStudent = (id: string) => {
    onChange(students.filter((s) => s.id !== id));
  };

  const handleClearAll = () => {
    onChange([]);
    setImportStatus(null);
    setFormError(null);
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

      const missingCols: string[] = [];
      if (nameCol === -1) missingCols.push('Name');
      if (regCol === -1) missingCols.push('Register Number');
      if (emailCol === -1) missingCols.push('Email');
      if (phoneCol === -1) missingCols.push('Phone Number');

      if (missingCols.length > 0) {
        setImportStatus({
          type: 'error',
          message: `Missing required column header(s): ${missingCols.join(', ')}. Row 1 must include Name, Register Number, Email, and Phone Number.`,
        });
        return;
      }

      const existingRegMap = new Set(
        students.map((s) => s.registerNumber.trim().toLowerCase())
      );
      const imported: AllowedStudent[] = [];
      let skippedDuplicates = 0;
      let skippedInvalid = 0;

      for (let i = 1; i < rows.length; i++) {
        const row = rows[i] || [];
        const rawName = String(row[nameCol] ?? '').trim();
        const rawReg = String(row[regCol] ?? '').trim();
        const rawEmail = String(row[emailCol] ?? '').trim().toLowerCase();
        const rawPhone = normalizePhoneDisplay(String(row[phoneCol] ?? ''));

        if (!rawName && !rawReg && !rawEmail && !rawPhone) {
          continue;
        }

        if (!rawName || !rawReg || !rawEmail || !rawPhone || !isValidEmail(rawEmail)) {
          skippedInvalid++;
          continue;
        }

        const regKey = rawReg.toLowerCase();
        if (existingRegMap.has(regKey)) {
          skippedDuplicates++;
          continue;
        }

        existingRegMap.add(regKey);
        imported.push({
          id: crypto.randomUUID(),
          name: rawName,
          registerNumber: rawReg,
          email: rawEmail,
          phoneNumber: rawPhone,
        });
      }

      if (imported.length === 0) {
        setImportStatus({
          type: 'error',
          message:
            skippedDuplicates > 0 && skippedInvalid === 0
              ? `All ${skippedDuplicates} row(s) already exist in the roster.`
              : `No valid student rows were added (${skippedInvalid} invalid/incomplete, ${skippedDuplicates} duplicate). Check that all 4 columns have valid values.`,
        });
        return;
      }

      onChange([...students, ...imported]);

      const notes: string[] = [];
      if (skippedDuplicates > 0) notes.push(`${skippedDuplicates} duplicate skipped`);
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
      'Name,Register Number,Email,Phone Number',
      'Aarav Sharma,REG2026-001,aarav.sharma@university.edu,+91 9876543210',
      'Meera Krishnan,REG2026-002,meera.krishnan@university.edu,+91 9123456780',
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
      ['Name', 'Register Number', 'Email', 'Phone Number'],
      ['Aarav Sharma', 'REG2026-001', 'aarav.sharma@university.edu', '+91 9876543210'],
      ['Meera Krishnan', 'REG2026-002', 'meera.krishnan@university.edu', '+91 9123456780'],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students');
    XLSX.writeFile(wb, 'talent-iq-students-template.xlsx');
  };

  const handleFieldKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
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
        <p className="text-xs font-semibold text-[#1D1D1F]">Add Student Manually</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <input
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setFormError(null);
            }}
            onKeyDown={handleFieldKeyDown}
            placeholder="Full Name"
            aria-label="Student Full Name"
            className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-3 focus:ring-[#0071E3]/15"
          />
          <input
            type="text"
            value={registerNumber}
            onChange={(e) => {
              setRegisterNumber(e.target.value);
              setFormError(null);
            }}
            onKeyDown={handleFieldKeyDown}
            placeholder="Register Number"
            aria-label="Student Register Number"
            className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-3 focus:ring-[#0071E3]/15"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setFormError(null);
            }}
            onKeyDown={handleFieldKeyDown}
            placeholder="Email Address"
            aria-label="Student Email"
            className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-3 focus:ring-[#0071E3]/15"
          />
          <div className="flex gap-2">
            <input
              type="tel"
              value={phoneNumber}
              onChange={(e) => {
                setPhoneNumber(e.target.value);
                setFormError(null);
              }}
              onKeyDown={handleFieldKeyDown}
              placeholder="Phone Number"
              aria-label="Student Phone Number"
              className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-3 focus:ring-[#0071E3]/15"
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
              <strong className="text-[#1D1D1F]">Row 1 Headers (Required):</strong>{' '}
              <span className="font-mono text-[#1D1D1F]">Name</span>,{' '}
              <span className="font-mono text-[#1D1D1F]">Register Number</span>,{' '}
              <span className="font-mono text-[#1D1D1F]">Email</span>,{' '}
              <span className="font-mono text-[#1D1D1F]">Phone Number</span> (case-insensitive).
            </li>
            <li>
              <strong className="text-[#1D1D1F]">Row 2+ Student Rows:</strong> Every row must
              include all 4 fields with a valid email. Duplicate register numbers are skipped.
            </li>
            <li>
              <strong className="text-[#1D1D1F]">Exam Access Lock:</strong> Candidates must enter
              the exact matching details from this table to start the exam.
            </li>
          </ul>
        </div>
      </div>

      {importStatus && (
        <div
          role="status"
          className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
            importStatus.type === 'success'
              ? 'border-[#248A3D]/20 bg-[#EBF9EE] text-[#1E6F31]'
              : 'border-[#D70015]/20 bg-[#FFECEE] text-[#D70015]'
          }`}
        >
          {importStatus.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#248A3D]" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-[#D70015]" />
          )}
          <span>{importStatus.message}</span>
        </div>
      )}

      {/* Added Students List */}
      {students.length > 0 && (
        <div className="rounded-2xl border border-black/[0.08] bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] bg-[#FBFBFD] px-4 py-2.5">
            <span className="text-xs font-semibold text-[#1D1D1F] tabular-nums">
              Registered Candidates ({students.length})
            </span>

            <div className="flex items-center gap-2.5">
              {students.length > 4 && (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter students..."
                    className="w-44 rounded-full border border-black/[0.1] bg-white pl-8 pr-3 py-1 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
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
    </div>
  );
};
