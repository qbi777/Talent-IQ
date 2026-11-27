import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarClock,
  FileCode2,
  FileDown,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  Trash2,
} from 'lucide-react';
import { adminApi } from '../services/api';
import { downloadExamJson, downloadExamPaperHtml } from '../services/exportBundle';
import {
  buildSubSheetName,
  ensureDepartmentSubSheet,
  getDepartmentSheetConfig,
  saveDepartmentSheetConfig,
  syncExamToDriveAndLogbook,
} from '../services/googleSheetsService';
import { downloadEncryptedOfflineExamHtml } from '../services/offlineExamBuilder';
import type { DistributionType, Exam, Question, QuestionType } from '../types';
import { ShareExamModal } from './ShareExamModal';
import { StudentRosterManager } from './StudentRosterManager';

interface ExamEditorProps {
  exam: Exam;
  onExamUpdated: (updated: Exam) => void;
  onBack: () => void;
  onOpenResults: (examId: string) => void;
}

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: 'Single Choice',
  multiple_choice: 'Multiple Choice',
  true_false: 'True / False',
  short_answer: 'Short Answer',
  descriptive: 'Descriptive',
};

function createBlankQuestion(type: QuestionType, order: number): Question {
  const optA = { id: crypto.randomUUID(), text: type === 'true_false' ? 'True' : 'Option A' };
  const optB = { id: crypto.randomUUID(), text: type === 'true_false' ? 'False' : 'Option B' };
  const optC = { id: crypto.randomUUID(), text: 'Option C' };
  const optD = { id: crypto.randomUUID(), text: 'Option D' };

  const options =
    type === 'true_false'
      ? [optA, optB]
      : type === 'short_answer' || type === 'descriptive'
        ? []
        : [optA, optB, optC, optD];

  return {
    id: crypto.randomUUID(),
    type,
    prompt: '',
    options,
    correctOptionIds: options.length > 0 ? [options[0].id] : [],
    correctTextAnswer: '',
    gradingRubric: '',
    marks: type === 'descriptive' ? 5 : 2,
    negativeMarks: 0,
    explanation: '',
    order,
  };
}

export const ExamEditor: React.FC<ExamEditorProps> = ({
  exam: initialExam,
  onExamUpdated,
  onBack,
  onOpenResults,
}) => {
  const [exam, setExam] = useState<Exam>(initialExam);
  const [isSaving, setIsSaving] = useState(false);
  const [isTogglingStatus, setIsTogglingStatus] = useState(false);
  const [uploadingQuestionId, setUploadingQuestionId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [settingsExpanded, setSettingsExpanded] = useState(initialExam.questions.length === 0);
  const [sheetConfigExpanded, setSheetConfigExpanded] = useState(false);
  const [rosterExpanded, setRosterExpanded] = useState(false);
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [isSyncingDriveLogbook, setIsSyncingDriveLogbook] = useState(false);
  const [isExportingOfflineHtml, setIsExportingOfflineHtml] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);

  const totalMarks = exam.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
  const resolvedDeptConfig = getDepartmentSheetConfig(exam.department);
  const effectiveDepartment = exam.department || resolvedDeptConfig.department;
  const effectiveFacultyId = exam.facultyId || 'FAC01';
  const effectiveDate = exam.examDate || new Date().toISOString().slice(0, 10);
  const effectiveStart = exam.windowStart || '09:00';
  const effectiveEnd = exam.windowEnd || '11:00';
  const computedSubSheetName = buildSubSheetName({
    examTitle: exam.title,
    examDate: effectiveDate,
    windowStart: effectiveStart,
    windowEnd: effectiveEnd,
    facultyId: effectiveFacultyId,
  });

  const persistExam = async (examToSave: Exam = exam): Promise<Exam> => {
    setIsSaving(true);
    setFeedback(null);
    try {
      const targetDepartment =
        (examToSave.department || resolvedDeptConfig.department).trim() ||
        resolvedDeptConfig.department;
      const targetFaculty = (examToSave.facultyId || 'FAC01').trim() || 'FAC01';
      const targetDate = (examToSave.examDate || effectiveDate).trim() || effectiveDate;
      const targetStart = (examToSave.windowStart || effectiveStart).trim() || effectiveStart;
      const targetEnd = (examToSave.windowEnd || effectiveEnd).trim() || effectiveEnd;
      const targetSubSheet = buildSubSheetName({
        examTitle: examToSave.title,
        examDate: targetDate,
        windowStart: targetStart,
        windowEnd: targetEnd,
        facultyId: targetFaculty,
      });

      const { exam: saved } = await adminApi.updateExam(examToSave.id, {
        testCode: examToSave.testCode,
        title: examToSave.title,
        subject: examToSave.subject,
        description: examToSave.description,
        instructions: examToSave.instructions,
        durationMinutes: examToSave.durationMinutes,
        passingPercentage: examToSave.passingPercentage,
        distributionType: 'html',
        shuffleQuestions: examToSave.shuffleQuestions,
        randomizeOptions: examToSave.randomizeOptions ?? true,
        showResultToStudent: examToSave.showResultToStudent,
        showTopicToStudent: examToSave.showTopicToStudent ?? true,
        examDate: targetDate,
        windowStart: targetStart,
        windowEnd: targetEnd,
        department: targetDepartment,
        facultyId: targetFaculty,
        subSheetName: targetSubSheet,
        spreadsheetId: examToSave.spreadsheetId || resolvedDeptConfig.spreadsheetId,
        scriptUrl: examToSave.scriptUrl || resolvedDeptConfig.scriptUrl,
        deploymentId: examToSave.deploymentId || resolvedDeptConfig.deploymentId,
        subSheetSyncStatus: examToSave.subSheetSyncStatus,
        subSheetSyncMessage: examToSave.subSheetSyncMessage,
        driveFolderId: examToSave.driveFolderId,
        driveFolderUrl: examToSave.driveFolderUrl,
        googleDocName: examToSave.googleDocName,
        googleDocId: examToSave.googleDocId,
        googleDocUrl: examToSave.googleDocUrl,
        configFileId: examToSave.configFileId,
        logbookSyncedAt: examToSave.logbookSyncedAt,
        allowedStudents: examToSave.allowedStudents || [],
        questions: examToSave.questions,
      });
      setExam(saved);
      onExamUpdated(saved);
      return saved;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save examination.';
      setFeedback({ type: 'error', message: msg });
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSyncSubSheet = async () => {
    setIsSyncingSheet(true);
    setFeedback(null);
    try {
      const saved = await persistExam(exam);
      const dept = saved.department || effectiveDepartment;
      const spreadsheetId = saved.spreadsheetId || resolvedDeptConfig.spreadsheetId;
      const scriptUrl = saved.scriptUrl || resolvedDeptConfig.scriptUrl;
      const deploymentId = saved.deploymentId || resolvedDeptConfig.deploymentId;

      saveDepartmentSheetConfig({
        department: dept,
        spreadsheetId,
        deploymentId,
        scriptUrl,
      });

      const qOrder = saved.questions.map((_, i) => `Q${String(i + 1).padStart(2, '0')}`);
      const syncResult = await ensureDepartmentSubSheet({
        department: dept,
        spreadsheetId,
        scriptUrl,
        examTitle: saved.title,
        examDate: saved.examDate || effectiveDate,
        windowStart: saved.windowStart || effectiveStart,
        windowEnd: saved.windowEnd || effectiveEnd,
        facultyId: saved.facultyId || effectiveFacultyId,
        subSheetName: saved.subSheetName || computedSubSheetName,
        questionIds: qOrder,
      });

      const { exam: updated } = await adminApi.updateExam(saved.id, {
        subSheetName: syncResult.subSheetName,
        subSheetSyncStatus: syncResult.status,
        subSheetSyncMessage: syncResult.message,
      });
      setExam(updated);
      onExamUpdated(updated);
      setFeedback({
        type: syncResult.status === 'error' ? 'error' : 'success',
        message: syncResult.message,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to sync sub-DataBase.',
      });
    } finally {
      setIsSyncingSheet(false);
    }
  };

  const handleSyncDriveAndLogbook = async () => {
    setIsSyncingDriveLogbook(true);
    setFeedback(null);
    try {
      const saved = await persistExam(exam);
      const res = await syncExamToDriveAndLogbook(saved);
      const { exam: updated } = await adminApi.updateExam(saved.id, {
        subSheetName: res.tabName,
        driveFolderId: res.driveFolderId || saved.driveFolderId,
        driveFolderUrl: res.driveFolderUrl || saved.driveFolderUrl,
        googleDocName: res.googleDocName || saved.googleDocName,
        googleDocId: res.googleDocId || saved.googleDocId,
        googleDocUrl: res.googleDocUrl || saved.googleDocUrl,
        configFileId: res.configFileId || saved.configFileId,
        logbookSyncedAt: res.logbookSyncedAt,
      });
      setExam(updated);
      onExamUpdated(updated);
      setFeedback({
        type: res.ok ? 'success' : 'error',
        message: res.message,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to sync Drive & Logbook.',
      });
    } finally {
      setIsSyncingDriveLogbook(false);
    }
  };

  const handleDownloadOfflineExamHtml = async () => {
    setIsExportingOfflineHtml(true);
    setFeedback(null);
    try {
      const saved = await persistExam(exam);
      let latestExam = saved;
      let driveSyncNote = '';
      let hasDocWarning = false;

      if (navigator.onLine) {
        const driveRes = await syncExamToDriveAndLogbook(saved);
        if (driveRes.ok) {
          const { exam: synced } = await adminApi.updateExam(saved.id, {
            subSheetName: driveRes.tabName,
            driveFolderId: driveRes.driveFolderId || saved.driveFolderId,
            driveFolderUrl: driveRes.driveFolderUrl || saved.driveFolderUrl,
            googleDocName: driveRes.googleDocName || saved.googleDocName,
            googleDocId: driveRes.googleDocId || saved.googleDocId,
            googleDocUrl: driveRes.googleDocUrl || saved.googleDocUrl,
            configFileId: driveRes.configFileId || saved.configFileId,
            logbookSyncedAt: driveRes.logbookSyncedAt,
          });
          latestExam = synced;
          setExam(synced);
          onExamUpdated(synced);
          hasDocWarning = Boolean(driveRes.docError);
          driveSyncNote = ` · ${driveRes.message}`;
        }
      }

      const nonSingleObjectiveCount = latestExam.questions.filter(
        (q) =>
          q.type === 'short_answer' ||
          q.type === 'descriptive' ||
          (q.type === 'multiple_choice' && q.correctOptionIds.length > 1)
      ).length;

      const { filename, subSheetName } = await downloadEncryptedOfflineExamHtml(latestExam);
      const extraNote =
        nonSingleObjectiveCount > 0
          ? ` Note: ${nonSingleObjectiveCount} descriptive/multi-answer question(s) were mapped to single-choice format for the offline runner.`
          : '';
      setFeedback({
        type: hasDocWarning ? 'error' : 'success',
        message: `Generated encrypted offline exam "${filename}" locked to ${latestExam.examDate || effectiveDate} (${latestExam.windowStart || effectiveStart}–${latestExam.windowEnd || effectiveEnd}) → ${subSheetName}.${extraNote}${driveSyncNote}`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to generate encrypted offline exam HTML.',
      });
    } finally {
      setIsExportingOfflineHtml(false);
    }
  };

  const handleToggleExamStatus = async (targetStatus: 'open' | 'closed' | 'draft') => {
    setIsTogglingStatus(true);
    setFeedback(null);
    try {
      const savedExam = await persistExam(exam);
      const { exam: updated } = await adminApi.updateExamStatus(exam.id, targetStatus);
      const merged: Exam = { ...savedExam, ...updated };
      setExam(merged);
      onExamUpdated(merged);

      let syncNote = '';
      if (targetStatus === 'open') {
        const driveRes = await syncExamToDriveAndLogbook(merged);
        if (driveRes.ok) {
          const { exam: synced } = await adminApi.updateExam(merged.id, {
            subSheetName: driveRes.tabName,
            driveFolderId: driveRes.driveFolderId || merged.driveFolderId,
            driveFolderUrl: driveRes.driveFolderUrl || merged.driveFolderUrl,
            googleDocName: driveRes.googleDocName || merged.googleDocName,
            googleDocId: driveRes.googleDocId || merged.googleDocId,
            googleDocUrl: driveRes.googleDocUrl || merged.googleDocUrl,
            configFileId: driveRes.configFileId || merged.configFileId,
            logbookSyncedAt: driveRes.logbookSyncedAt,
          });
          setExam(synced);
          onExamUpdated(synced);
          syncNote = ` · ${driveRes.message}`;
        }
      }

      setFeedback({
        type: 'success',
        message:
          targetStatus === 'open'
            ? `Examination is now OPEN${syncNote}`
            : 'Examination has been CLOSED to new candidate attempts.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to update examination status.',
      });
    } finally {
      setIsTogglingStatus(false);
    }
  };

  const addQuestion = (type: QuestionType) => {
    setExam((prev) => ({
      ...prev,
      questions: [...prev.questions, createBlankQuestion(type, prev.questions.length + 1)],
    }));
  };

  const updateQuestion = (questionId: string, patch: Partial<Question>) => {
    setExam((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.id === questionId ? { ...q, ...patch } : q)),
    }));
  };

  const changeQuestionType = (questionId: string, newType: QuestionType) => {
    setExam((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => {
        if (q.id !== questionId || q.type === newType) return q;
        if (newType === 'true_false') {
          const opts = [
            { id: crypto.randomUUID(), text: 'True' },
            { id: crypto.randomUUID(), text: 'False' },
          ];
          return { ...q, type: newType, options: opts, correctOptionIds: [opts[0].id] };
        }
        if (newType === 'short_answer' || newType === 'descriptive') {
          return {
            ...q,
            type: newType,
            options: [],
            correctOptionIds: [],
            negativeMarks: 0,
          };
        }
        const opts =
          q.options.length >= 2 && q.type !== 'true_false'
            ? q.options
            : [
                { id: crypto.randomUUID(), text: 'Option A' },
                { id: crypto.randomUUID(), text: 'Option B' },
                { id: crypto.randomUUID(), text: 'Option C' },
                { id: crypto.randomUUID(), text: 'Option D' },
              ];
        return {
          ...q,
          type: newType,
          options: opts,
          correctOptionIds:
            newType === 'single_choice'
              ? [
                  q.correctOptionIds[0] && opts.some((o) => o.id === q.correctOptionIds[0])
                    ? q.correctOptionIds[0]
                    : opts[0].id,
                ]
              : q.correctOptionIds.filter((id) => opts.some((o) => o.id === id)),
        };
      }),
    }));
  };

  const removeQuestion = (questionId: string) => {
    setExam((prev) => ({
      ...prev,
      questions: prev.questions
        .filter((q) => q.id !== questionId)
        .map((q, idx) => ({ ...q, order: idx + 1 })),
    }));
  };

  const moveQuestion = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= exam.questions.length) return;
    setExam((prev) => {
      const copy = [...prev.questions];
      const temp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = temp;
      return {
        ...prev,
        questions: copy.map((q, i) => ({ ...q, order: i + 1 })),
      };
    });
  };

  const handleUploadImage = async (questionId: string, file: File) => {
    setUploadingQuestionId(questionId);
    setFeedback(null);
    try {
      const uploaded = await adminApi.uploadImage(file);
      updateQuestion(questionId, {
        imageUrl: uploaded.imageUrl,
        imageName: uploaded.imageName,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to attach question image.',
      });
    } finally {
      setUploadingQuestionId(null);
    }
  };

  const toggleOptionCorrect = (question: Question, optionId: string) => {
    if (question.type === 'single_choice' || question.type === 'true_false') {
      updateQuestion(question.id, { correctOptionIds: [optionId] });
    } else if (question.type === 'multiple_choice') {
      const exists = question.correctOptionIds.includes(optionId);
      const next = exists
        ? question.correctOptionIds.filter((id) => id !== optionId)
        : [...question.correctOptionIds, optionId];
      updateQuestion(question.id, { correctOptionIds: next });
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 space-y-6">
      {/* Contextual Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-black/[0.08] pb-6">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Examinations
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#1D1D1F]">
              {exam.title || 'Untitled Examination'}
            </h1>
            <span className="text-xs text-[#6E6E73]">
              {exam.subject} · <span className="tabular-nums">{exam.questions.length}</span> questions ·{' '}
              <span className="tabular-nums">{totalMarks}</span> marks ·{' '}
              <span className="tabular-nums">{exam.durationMinutes}</span> min
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const saved = await persistExam();
              const driveRes = await syncExamToDriveAndLogbook(saved);
              if (driveRes.ok) {
                const { exam: synced } = await adminApi.updateExam(saved.id, {
                  subSheetName: driveRes.tabName,
                  driveFolderId: driveRes.driveFolderId || saved.driveFolderId,
                  driveFolderUrl: driveRes.driveFolderUrl || saved.driveFolderUrl,
                  googleDocName: driveRes.googleDocName || saved.googleDocName,
                  googleDocId: driveRes.googleDocId || saved.googleDocId,
                  googleDocUrl: driveRes.googleDocUrl || saved.googleDocUrl,
                  configFileId: driveRes.configFileId || saved.configFileId,
                  logbookSyncedAt: driveRes.logbookSyncedAt,
                });
                setExam(synced);
                onExamUpdated(synced);
                setFeedback({
                  type: driveRes.docError ? 'error' : 'success',
                  message: `Saved locally & ${driveRes.message}`,
                });
              } else {
                setFeedback({
                  type: 'success',
                  message: `Saved locally (${driveRes.message})`,
                });
              }
            }}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5 text-[#6E6E73]" />}
            Save &amp; Sync DataBase
          </button>

          {exam.status !== 'open' ? (
            <button
              type="button"
              onClick={() => handleToggleExamStatus('open')}
              disabled={isTogglingStatus}
              className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Globe className="h-3.5 w-3.5" />
              Publish &amp; Open Exam
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleToggleExamStatus('closed')}
              disabled={isTogglingStatus}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3A3A3C] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Lock className="h-3.5 w-3.5" />
              Close Exam
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/25 bg-[#0071E3]/[0.07] px-4 py-2 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/15 transition-colors whitespace-nowrap shrink-0"
          >
            <Mail className="h-3.5 w-3.5" />
            Share &amp; Email
          </button>

          <button
            type="button"
            onClick={() => onOpenResults(exam.id)}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#248A3D]" />
            Results
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-[#248A3D]/20 bg-[#EBF9EE] text-[#1E6F31]'
              : 'border-[#D70015]/20 bg-[#FFECEE] text-[#D70015]'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Publishing Link & Standalone Export Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="apple-card-static p-5 space-y-2.5 bg-[#F5F5F7]/70">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-[#1D1D1F]">
              Examination Link Access Restricted
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFECEE] px-2.5 py-0.5 text-[11px] font-semibold text-[#D70015]">
              <Lock className="h-3 w-3" />
              Disabled
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[#6E6E73]">
            Portable student examination links are currently restricted. Distribute this examination
            using the <strong className="text-[#1D1D1F]">Encrypted Offline Exam (index.html)</strong>{' '}
            file with embedded Base64 question images on the right.
          </p>
        </div>

        <div className="apple-card-static p-5 space-y-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#1D1D1F]">
              Offline Encrypted Runner &amp; Paper Exports
            </h2>
            <p className="text-xs text-[#6E6E73] mt-0.5">
              Window: <span className="font-mono font-semibold text-[#1D1D1F]">{effectiveDate}</span>{' '}
              ({effectiveStart}–{effectiveEnd}) · Tab:{' '}
              <span className="font-mono font-semibold text-[#1E6F31]">{computedSubSheetName}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadOfflineExamHtml}
              disabled={isExportingOfflineHtml}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#248A3D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E7533] transition-colors disabled:opacity-60"
            >
              {isExportingOfflineHtml ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileCode2 className="h-3.5 w-3.5" />
              )}
              Download Encrypted Offline Exam (index.html)
            </button>
            <button
              type="button"
              onClick={() => downloadExamPaperHtml(exam)}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
            >
              <FileText className="h-3.5 w-3.5 text-[#0071E3]" />
              Printable HTML
            </button>
            <button
              type="button"
              onClick={() => downloadExamJson(exam)}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
            >
              <FileDown className="h-3.5 w-3.5 text-[#6E6E73]" />
              JSON Backup
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Exam Metadata & Configuration */}
      <div className="apple-card-static overflow-hidden">
        <button
          type="button"
          onClick={() => setSettingsExpanded((v) => !v)}
          className="flex w-full items-center justify-between px-6 py-4 text-left hover:bg-[#FBFBFD] transition-colors"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-[#1D1D1F]">
              Examination Configuration &amp; Instructions
            </h2>
            <p className="text-xs text-[#6E6E73] mt-0.5">
              Title, subject, duration ({exam.durationMinutes} min), passing threshold ({exam.passingPercentage}%), and student rules
            </p>
          </div>
          <span className="text-xs font-semibold text-[#0071E3]">
            {settingsExpanded ? 'Hide Details' : 'Edit Details'}
          </span>
        </button>

        {settingsExpanded && (
          <div className="border-t border-black/[0.06] px-6 py-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
              <div className="md:col-span-1">
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Test Code
                </label>
                <input
                  type="text"
                  value={exam.testCode || ''}
                  onChange={(e) => setExam({ ...exam, testCode: e.target.value })}
                  placeholder="TIQ-2026-014"
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Examination Title
                </label>
                <input
                  type="text"
                  value={exam.title}
                  onChange={(e) => setExam({ ...exam, title: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>
              <div className="md:col-span-1">
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Subject / Course
                </label>
                <input
                  type="text"
                  value={exam.subject}
                  onChange={(e) => setExam({ ...exam, subject: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>
              <div className="md:col-span-1">
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Distribution
                </label>
                <select
                  value="html"
                  onChange={(e) =>
                    setExam({ ...exam, distributionType: e.target.value as DistributionType })
                  }
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs font-semibold text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                >
                  <option value="html">HTML File Only</option>
                  <option value="both" disabled>
                    Link + HTML (Restricted)
                  </option>
                  <option value="link" disabled>
                    Exam Link Only (Restricted)
                  </option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={exam.durationMinutes}
                    onChange={(e) =>
                      setExam({ ...exam, durationMinutes: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Pass %
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={exam.passingPercentage}
                    onChange={(e) =>
                      setExam({
                        ...exam,
                        passingPercentage: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={exam.description}
                  onChange={(e) => setExam({ ...exam, description: e.target.value })}
                  placeholder="Brief overview displayed on the student examination welcome screen..."
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Candidate Instructions
                </label>
                <textarea
                  rows={2}
                  value={exam.instructions}
                  onChange={(e) => setExam({ ...exam, instructions: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>
            </div>

            {/* Schedule Window & Google Sheet Routing */}
            <div className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/75 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-[#0071E3]" />
                  <h3 className="text-xs font-semibold text-[#1D1D1F]">
                    Offline Unlock Window (a, b, c) &amp; Department DataBase Routing (d, e)
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSheetConfigExpanded((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3] hover:underline"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    {sheetConfigExpanded ? 'Hide Script URLs' : 'Edit DataBase / Apps Script'}
                  </button>
                  <button
                    type="button"
                    onClick={handleSyncSubSheet}
                    disabled={isSyncingSheet}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#248A3D]/30 bg-[#EBF9EE] px-3 py-1 text-xs font-semibold text-[#1E6F31] hover:bg-[#DCF4E1] transition-colors disabled:opacity-60"
                  >
                    {isSyncingSheet ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3 w-3" />
                    )}
                    Create / Verify Sub-DataBase
                  </button>
                  <button
                    type="button"
                    onClick={handleSyncDriveAndLogbook}
                    disabled={isSyncingDriveLogbook}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/30 bg-[#0071E3]/[0.08] px-3 py-1 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/15 transition-colors disabled:opacity-60"
                  >
                    {isSyncingDriveLogbook ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <FolderOpen className="h-3 w-3" />
                    )}
                    Sync MCQstore Doc &amp; Logbook
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                    Exam Date (c)
                  </label>
                  <input
                    type="date"
                    value={effectiveDate}
                    onChange={(e) => setExam({ ...exam, examDate: e.target.value })}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                    Start Time (a)
                  </label>
                  <input
                    type="time"
                    value={effectiveStart}
                    onChange={(e) => setExam({ ...exam, windowStart: e.target.value })}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                    End Time (b)
                  </label>
                  <input
                    type="time"
                    value={effectiveEnd}
                    onChange={(e) => setExam({ ...exam, windowEnd: e.target.value })}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                    Department DataBase (d)
                  </label>
                  <input
                    type="text"
                    value={effectiveDepartment}
                    onChange={(e) => setExam({ ...exam, department: e.target.value })}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                    Faculty ID
                  </label>
                  <input
                    type="text"
                    value={effectiveFacultyId}
                    onChange={(e) => setExam({ ...exam, facultyId: e.target.value })}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-black/[0.08] bg-white px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-medium text-[#86868B]">
                    Target Sub-DataBase Name (e) inside &ldquo;{effectiveDepartment}&rdquo;
                  </span>
                  <p className="font-mono font-semibold text-[#1E6F31] break-all">
                    {computedSubSheetName}
                  </p>
                  {exam.googleDocId && (
                    <p className="text-[11px] text-[#0071E3]">
                      Drive Doc ID:{' '}
                      <a
                        href={exam.googleDocUrl || `https://docs.google.com/document/d/${exam.googleDocId}/edit`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono underline"
                      >
                        {exam.googleDocId}
                      </a>
                      {exam.configFileId ? ` · Config ID: ${exam.configFileId}` : ''}
                    </p>
                  )}
                </div>
                {exam.subSheetSyncMessage && (
                  <span className="text-[11px] text-[#6E6E73] max-w-md">
                    {exam.subSheetSyncMessage}
                  </span>
                )}
              </div>

              {sheetConfigExpanded && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-t border-black/[0.08] pt-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                      DataBase ID
                    </label>
                    <input
                      type="text"
                      value={exam.spreadsheetId ?? resolvedDeptConfig.spreadsheetId}
                      onChange={(e) => setExam({ ...exam, spreadsheetId: e.target.value })}
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                      Deployment ID
                    </label>
                    <input
                      type="text"
                      value={exam.deploymentId ?? resolvedDeptConfig.deploymentId}
                      onChange={(e) => setExam({ ...exam, deploymentId: e.target.value })}
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                      Apps Script URL (`scriptUrl`)
                    </label>
                    <input
                      type="url"
                      value={exam.scriptUrl ?? resolvedDeptConfig.scriptUrl}
                      onChange={(e) => setExam({ ...exam, scriptUrl: e.target.value })}
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-sm text-[#1D1D1F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={exam.shuffleQuestions}
                  onChange={(e) => setExam({ ...exam, shuffleQuestions: e.target.checked })}
                  className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                />
                Randomize question order
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-[#1D1D1F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={exam.randomizeOptions ?? true}
                  onChange={(e) => setExam({ ...exam, randomizeOptions: e.target.checked })}
                  className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                />
                Randomize option order
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-[#1D1D1F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={exam.showTopicToStudent ?? true}
                  onChange={(e) => setExam({ ...exam, showTopicToStudent: e.target.checked })}
                  className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                />
                Show Question Type label to students during test
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-[#1D1D1F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={exam.showResultToStudent}
                  onChange={(e) => setExam({ ...exam, showResultToStudent: e.target.checked })}
                  className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                />
                Show objective score summary to student after local submission
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Authorized Students Roster */}
      <div className="apple-card-static overflow-hidden">
        <button
          type="button"
          onClick={() => setRosterExpanded((v) => !v)}
          className="flex w-full items-center justify-between px-6 py-4 text-left hover:bg-[#FBFBFD] transition-colors"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-[#1D1D1F]">
              Authorized Students Roster ({exam.allowedStudents?.length ?? 0})
            </h2>
            <p className="text-xs text-[#6E6E73] mt-0.5">
              {exam.allowedStudents && exam.allowedStudents.length > 0
                ? `${exam.allowedStudents.length} registered student(s) — candidates must enter matching Name, Register No., Email, and Phone Number`
                : 'Add students manually or import from Excel / CSV to restrict who can attend'}
            </p>
          </div>
          <span className="text-xs font-semibold text-[#0071E3]">
            {rosterExpanded ? 'Hide Roster' : 'Manage Students'}
          </span>
        </button>

        {rosterExpanded && (
          <div className="border-t border-black/[0.06] px-6 py-5">
            <StudentRosterManager
              students={exam.allowedStudents || []}
              onChange={(next) => setExam((prev) => ({ ...prev, allowedStudents: next }))}
            />
          </div>
        )}
      </div>

      {/* Question Creation Toolbar (Zero AI / Zero Cloud Billing) */}
      <div className="apple-card-static flex flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#86868B] mr-1">Add Question:</span>
          {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => addQuestion(type)}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-medium text-[#1D1D1F] hover:bg-[#EBEBF0] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5 text-[#6E6E73]" />
              {QUESTION_TYPE_LABELS[type]}
            </button>
          ))}
        </div>
      </div>

      {/* Question Cards List */}
      {exam.questions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/[0.15] bg-white px-6 py-16 text-center space-y-4">
          <p className="font-display text-base font-semibold text-[#1D1D1F]">
            No questions in this examination yet
          </p>
          <p className="text-sm text-[#6E6E73] max-w-md mx-auto">
            Add single-choice, multiple-choice, true/false, image-based, short answer, or descriptive
            questions using the buttons above.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => addQuestion('single_choice')}
              className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-all active:scale-[0.985]"
            >
              <Plus className="h-4 w-4" />
              Add First Question
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {exam.questions.map((question, qIdx) => (
            <div key={question.id} className="apple-card-static p-6 space-y-5">
              {/* Question Header Row */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.06] pb-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-sm font-semibold text-[#1D1D1F] tabular-nums">
                    Q{qIdx + 1}
                  </span>
                  <select
                    value={question.type}
                    onChange={(e) => changeQuestionType(question.id, e.target.value as QuestionType)}
                    className="rounded-full border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  >
                    {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((t) => (
                      <option key={t} value={t}>
                        {QUESTION_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    list="tiq-question-type-presets"
                    value={question.topic || ''}
                    onChange={(e) => updateQuestion(question.id, { topic: e.target.value })}
                    placeholder={`Question Type (${exam.subject || 'Logical Reasoning'})`}
                    className="w-56 rounded-full border border-black/[0.08] bg-white px-3 py-1 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    aria-label={`Question Type for question ${qIdx + 1}`}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#6E6E73]">
                    Marks
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={question.marks}
                      onChange={(e) =>
                        updateQuestion(question.id, { marks: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-16 rounded-xl border border-black/[0.1] bg-white px-2.5 py-1 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </label>

                  {(question.type === 'single_choice' ||
                    question.type === 'multiple_choice' ||
                    question.type === 'true_false') && (
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#6E6E73]">
                      Negative
                      <input
                        type="number"
                        min={0}
                        step={0.25}
                        value={question.negativeMarks}
                        onChange={(e) =>
                          updateQuestion(question.id, {
                            negativeMarks: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-16 rounded-xl border border-black/[0.1] bg-white px-2.5 py-1 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                      />
                    </label>
                  )}

                  <div className="flex items-center gap-1 border-l border-black/[0.08] pl-3">
                    <button
                      type="button"
                      onClick={() => moveQuestion(qIdx, -1)}
                      disabled={qIdx === 0}
                      className="rounded-full p-1.5 text-[#86868B] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] disabled:opacity-30"
                      aria-label="Move question up"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveQuestion(qIdx, 1)}
                      disabled={qIdx === exam.questions.length - 1}
                      className="rounded-full p-1.5 text-[#86868B] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] disabled:opacity-30"
                      aria-label="Move question down"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeQuestion(question.id)}
                      className="rounded-full p-1.5 text-[#86868B] hover:bg-[#FFECEE] hover:text-[#D70015]"
                      aria-label="Delete question"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Question Prompt & Optional Image */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-8 space-y-2.5">
                  <label className="block text-xs font-semibold text-[#1D1D1F]">
                    Question Prompt
                  </label>
                  <textarea
                    rows={3}
                    value={question.prompt}
                    onChange={(e) => updateQuestion(question.id, { prompt: e.target.value })}
                    placeholder="Enter the question statement clearly..."
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                  />
                </div>

                {/* Question Image Upload Slot */}
                <div className="lg:col-span-4 space-y-2">
                  <span className="block text-xs font-semibold text-[#1D1D1F]">
                    Question Image (Optional)
                  </span>
                  {question.imageUrl ? (
                    <div className="rounded-2xl bg-[#F5F5F7] p-2.5 space-y-2">
                      <img
                        src={question.imageUrl}
                        alt={question.imageName || `Question ${qIdx + 1} diagram`}
                        className="h-28 w-full rounded-xl object-contain bg-white"
                      />
                      <div className="flex items-center justify-between gap-2 text-xs px-1">
                        <span className="truncate text-[#6E6E73]">
                          {question.imageName || 'diagram'}
                          {/^data:image\//i.test(question.imageUrl) ? ' · Base64 URI ready' : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(question.id, {
                              imageUrl: undefined,
                              imageName: undefined,
                            })
                          }
                          className="font-semibold text-[#D70015] hover:underline shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="flex h-28 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-black/[0.15] bg-[#F5F5F7]/70 px-4 text-center hover:bg-[#EBEBF0]/70 transition-colors">
                      {uploadingQuestionId === question.id ? (
                        <Loader2 className="h-5 w-5 animate-spin text-[#0071E3]" />
                      ) : (
                        <>
                          <ImagePlus className="h-5 w-5 text-[#86868B] mb-1.5" />
                          <span className="text-xs font-medium text-[#1D1D1F]">
                            Attach Diagram or Photo
                          </span>
                          <span className="text-[11px] text-[#86868B] mt-0.5">
                            PNG, JPG, WebP, GIF
                          </span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadImage(question.id, file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Answer Key Configuration */}
              {question.type === 'single_choice' ||
              question.type === 'multiple_choice' ||
              question.type === 'true_false' ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1D1D1F]">
                      Answer Options —{' '}
                      {question.type === 'multiple_choice'
                        ? 'check all correct answers'
                        : 'select the single correct answer'}
                    </span>
                    {question.type !== 'true_false' && (
                      <button
                        type="button"
                        onClick={() =>
                          updateQuestion(question.id, {
                            options: [
                              ...question.options,
                              {
                                id: crypto.randomUUID(),
                                text: `Option ${String.fromCharCode(65 + question.options.length)}`,
                              },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3] hover:underline"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Option
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {question.options.map((opt, optIdx) => {
                      const isCorrect = question.correctOptionIds.includes(opt.id);
                      return (
                        <div
                          key={opt.id}
                          className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${
                            isCorrect
                              ? 'border-[#248A3D]/40 bg-[#EBF9EE]/70'
                              : 'border-black/[0.08] bg-white'
                          }`}
                        >
                          <input
                            type={question.type === 'multiple_choice' ? 'checkbox' : 'radio'}
                            name={`correct-${question.id}`}
                            checked={isCorrect}
                            onChange={() => toggleOptionCorrect(question, opt.id)}
                            className="h-4 w-4 text-[#248A3D] focus:ring-[#248A3D] cursor-pointer"
                            aria-label={`Mark option ${optIdx + 1} as correct`}
                          />
                          <input
                            type="text"
                            value={opt.text}
                            readOnly={question.type === 'true_false'}
                            onChange={(e) => {
                              const nextOpts = question.options.map((item) =>
                                item.id === opt.id ? { ...item, text: e.target.value } : item
                              );
                              updateQuestion(question.id, { options: nextOpts });
                            }}
                            className="flex-1 bg-transparent text-sm text-[#1D1D1F] focus:outline-none"
                          />
                          {question.type !== 'true_false' && question.options.length > 2 && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextOpts = question.options.filter((o) => o.id !== opt.id);
                                const nextCorrect = question.correctOptionIds.filter(
                                  (id) => id !== opt.id
                                );
                                updateQuestion(question.id, {
                                  options: nextOpts,
                                  correctOptionIds: nextCorrect,
                                });
                              }}
                              className="text-[#86868B] hover:text-[#D70015]"
                              aria-label="Remove option"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {question.type === 'short_answer' && (
                    <div>
                      <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                        Exact Reference Answer (Optional Auto-Match)
                      </label>
                      <input
                        type="text"
                        value={question.correctTextAnswer || ''}
                        onChange={(e) =>
                          updateQuestion(question.id, { correctTextAnswer: e.target.value })
                        }
                        placeholder="If provided, exact case-insensitive matches auto-score; others queue for manual review"
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                      />
                    </div>
                  )}
                  <div className={question.type === 'descriptive' ? 'md:col-span-2' : ''}>
                    <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                      Evaluation Rubric / Expected Key Points
                    </label>
                    <textarea
                      rows={2}
                      value={question.gradingRubric || ''}
                      onChange={(e) =>
                        updateQuestion(question.id, { gradingRubric: e.target.value })
                      }
                      placeholder="Key concepts or marking guide displayed to the Super Admin during manual evaluation..."
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Explanation */}
              <div>
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Answer Explanation (Included in Paper Exports &amp; Results Review)
                </label>
                <input
                  type="text"
                  value={question.explanation || ''}
                  onChange={(e) => updateQuestion(question.id, { explanation: e.target.value })}
                  placeholder="Optional explanation for why the correct answer holds..."
                  className="w-full rounded-xl border border-black/[0.08] bg-[#F5F5F7]/70 px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <datalist id="tiq-question-type-presets">
        <option value="Logical Reasoning" />
        <option value="Quantitative Aptitude" />
        <option value="Verbal Ability" />
        <option value="Technical Knowledge" />
        <option value="General Awareness" />
        <option value="Problem Solving" />
        <option value="Data Interpretation" />
      </datalist>

      <ShareExamModal
        exam={exam}
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        onExamUpdated={(updated) => {
          setExam(updated);
          onExamUpdated(updated);
        }}
      />
    </div>
  );
};
