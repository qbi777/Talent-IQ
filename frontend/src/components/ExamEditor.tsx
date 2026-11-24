import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FolderUp,
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { adminApi, facultyApi } from '../services/api';
import { clearAccessToken, getAccessToken } from '../services/firebaseAuth';
import { saveExamBundleToDriveAndSheets, WorkspaceAuthError } from '../services/googleWorkspace';
import type { Exam, Question, QuestionType } from '../types';
import { AIQuestionModal } from './AIQuestionModal';
import { ConfirmModal } from './ConfirmModal';

interface ExamEditorProps {
  exam: Exam;
  hasDriveToken: boolean;
  onReconnectDrive: () => Promise<string | null>;
  onExamUpdated: (updated: Exam) => void;
  onBack: () => void;
  onOpenResults: (examId: string) => void;
  role?: 'admin' | 'faculty';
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
  hasDriveToken,
  onReconnectDrive,
  onExamUpdated,
  onBack,
  onOpenResults,
  role = 'admin',
}) => {
  const [exam, setExam] = useState<Exam>(initialExam);
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingDrive, setIsSavingDrive] = useState(false);
  const [isTogglingStatus, setIsTogglingStatus] = useState(false);
  const [uploadingQuestionId, setUploadingQuestionId] = useState<string | null>(null);
  const [showAIModal, setShowAIModal] = useState(false);
  const [showDriveOverwriteConfirm, setShowDriveOverwriteConfirm] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [settingsExpanded, setSettingsExpanded] = useState(initialExam.questions.length === 0);

  const shareUrl = `${window.location.origin}/exam/${exam.slug}`;
  const totalMarks = exam.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);

  const persistExam = async (examToSave: Exam = exam): Promise<Exam> => {
    setIsSaving(true);
    setFeedback(null);
    try {
      const api = role === 'faculty' ? facultyApi : adminApi;
      const { exam: saved } = await api.updateExam(examToSave.id, {
        title: examToSave.title,
        subject: examToSave.subject,
        description: examToSave.description,
        instructions: examToSave.instructions,
        durationMinutes: examToSave.durationMinutes,
        passingPercentage: examToSave.passingPercentage,
        shuffleQuestions: examToSave.shuffleQuestions,
        showResultToStudent: examToSave.showResultToStudent,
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

  const obtainDriveTokenSynchronously = async (): Promise<string | null> => {
    const existing = getAccessToken();
    if (existing) return existing;
    return onReconnectDrive();
  };

  const syncBundleToDriveWithToken = async (targetExam: Exam, token: string): Promise<Exam> => {
    const workspaceMeta = await saveExamBundleToDriveAndSheets(token, targetExam);
    const { exam: syncedExam } = await adminApi.updateWorkspaceMetadata(targetExam.id, {
      driveRootFolderId: workspaceMeta.driveRootFolderId,
      driveExamFolderId: workspaceMeta.driveExamFolderId,
      driveExamFolderUrl: workspaceMeta.driveExamFolderUrl,
      driveImagesFolderId: workspaceMeta.driveImagesFolderId,
      drivePaperJsonFileId: workspaceMeta.drivePaperJsonFileId,
      drivePaperDocFileId: workspaceMeta.drivePaperDocFileId,
      drivePaperDocUrl: workspaceMeta.drivePaperDocUrl,
      driveLastSavedAt: workspaceMeta.driveLastSavedAt,
      spreadsheetId: workspaceMeta.spreadsheetId,
      spreadsheetUrl: workspaceMeta.spreadsheetUrl,
      questions: workspaceMeta.updatedQuestions,
    });
    setExam(syncedExam);
    onExamUpdated(syncedExam);
    return syncedExam;
  };

  const executeSaveToDrive = async () => {
    setShowDriveOverwriteConfirm(false);
    setIsSavingDrive(true);
    setFeedback(null);
    try {
      // Obtain OAuth token FIRST before any async persist so popup isn't blocked
      const token = await obtainDriveTokenSynchronously();
      if (!token) {
        throw new Error('Google Drive permission is required to save question papers and sheets.');
      }
      const savedExam = await persistExam(exam);
      await syncBundleToDriveWithToken(savedExam, token);
      setFeedback({
        type: 'success',
        message: 'Question paper, images, and results spreadsheet saved to Google Drive.',
      });
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        clearAccessToken();
        setFeedback({
          type: 'error',
          message: err.message,
        });
      } else {
        setFeedback({
          type: 'error',
          message: err instanceof Error ? err.message : 'Failed to save to Google Drive.',
        });
      }
    } finally {
      setIsSavingDrive(false);
    }
  };

  const handleSavePaperClick = async () => {
    if (exam.drivePaperJsonFileId || exam.drivePaperDocFileId) {
      setShowDriveOverwriteConfirm(true);
      return;
    }
    await executeSaveToDrive();
  };

  const handleToggleExamStatus = async (targetStatus: 'open' | 'closed' | 'draft') => {
    setIsTogglingStatus(true);
    setFeedback(null);
    try {
      // If opening for the first time and not yet archived to Drive, acquire Drive token synchronously first
      const needsInitialDriveArchive =
        targetStatus === 'open' && (!exam.driveExamFolderId || !exam.spreadsheetId);
      const token = needsInitialDriveArchive ? await obtainDriveTokenSynchronously() : getAccessToken();

      const savedExam = await persistExam(exam);
      if (needsInitialDriveArchive && token) {
        await syncBundleToDriveWithToken(savedExam, token);
      }

      const { exam: updated } = await adminApi.updateExamStatus(exam.id, targetStatus);
      setExam((prev) => ({ ...prev, ...updated }));
      onExamUpdated({ ...savedExam, ...updated });
      setFeedback({
        type: 'success',
        message:
          targetStatus === 'open'
            ? 'Examination is now OPEN and saved to Google Drive. Students can attend using the shared link.'
            : 'Examination has been CLOSED to new student attempts.',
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

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setFeedback({ type: 'error', message: `Copy failed. Link: ${shareUrl}` });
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
              ? [q.correctOptionIds[0] && opts.some((o) => o.id === q.correctOptionIds[0]) ? q.correctOptionIds[0] : opts[0].id]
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
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });

      const api = role === 'faculty' ? facultyApi : adminApi;
      const uploaded = await api.uploadImage(file.name, file.type, base64Data);      updateQuestion(questionId, {
        imageUrl: uploaded.imageUrl,
        imageName: uploaded.imageName,
        driveImageFileId: undefined,
        driveImageUrl: undefined,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to upload question image.',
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
              await persistExam();
              setFeedback({
                type: 'success',
                message:
                  'Draft saved locally. Click "Save to Drive & Sheets" or "Publish & Open Exam" to archive in Google Drive.',
              });
            }}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5 text-[#6E6E73]" />}
            Save Draft
          </button>

          <button
            type="button"
            onClick={handleSavePaperClick}
            disabled={isSavingDrive}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/25 bg-[#0071E3]/[0.06] px-4 py-2 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/10 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {isSavingDrive ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0071E3]" />
            ) : (
              <FolderUp className="h-3.5 w-3.5 text-[#0071E3]" />
            )}
            {hasDriveToken ? 'Save to Drive & Sheets' : 'Connect & Save to Drive'}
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

      {/* Publishing Link & Google Workspace Status Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="apple-card-static p-5 space-y-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#1D1D1F]">
              Student Examination Link
            </h2>
            <p className="text-xs text-[#6E6E73] mt-0.5">
              {exam.status === 'open'
                ? 'Status: Open · Students can attend immediately without signing in'
                : exam.status === 'closed'
                  ? 'Status: Closed · Link displays a closed notice to students'
                  : 'Status: Draft · Publish & Open Exam to allow student submissions'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              className="flex-1 rounded-xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 font-mono text-xs text-[#1D1D1F]"
            />
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5 text-[#248A3D]" /> : <Copy className="h-3.5 w-3.5 text-[#6E6E73]" />}
              {copiedLink ? 'Copied' : 'Copy Link'}
            </button>
            <a
              href={shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#6E6E73]" />
              Open
            </a>
          </div>
        </div>

        <div className="apple-card-static p-5 space-y-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#1D1D1F]">
              Google Drive &amp; Sheets Sync
            </h2>
            <p className="text-xs text-[#6E6E73] mt-0.5">
              {exam.driveLastSavedAt
                ? `Last saved to Drive on ${new Date(exam.driveLastSavedAt).toLocaleString()}`
                : 'Not yet archived to Google Drive'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            {exam.driveExamFolderUrl ? (
              <a
                href={exam.driveExamFolderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#0071E3] hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Drive Folder
              </a>
            ) : (
              <span className="text-[#86868B]">Drive folder created on save</span>
            )}
            <span aria-hidden="true" className="text-[#D2D2D7]">
              ·
            </span>
            {exam.drivePaperDocUrl ? (
              <a
                href={exam.drivePaperDocUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#0071E3] hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Question Paper Doc
              </a>
            ) : (
              <span className="text-[#86868B]">Question Paper Doc pending</span>
            )}
            <span aria-hidden="true" className="text-[#D2D2D7]">
              ·
            </span>
            {exam.spreadsheetUrl ? (
              <a
                href={exam.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#248A3D] hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Results Sheet
              </a>
            ) : (
              <span className="text-[#86868B]">Results Spreadsheet pending</span>
            )}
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
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
              <div>
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Subject / Department
                </label>
                <input
                  type="text"
                  value={exam.subject}
                  onChange={(e) => setExam({ ...exam, subject: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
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
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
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
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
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

            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-sm text-[#1D1D1F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={exam.showResultToStudent}
                  onChange={(e) => setExam({ ...exam, showResultToStudent: e.target.checked })}
                  className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                />
                Show objective score summary to student after submission
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Question Creation Toolbar */}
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

        <button
          type="button"
          onClick={() => setShowAIModal(true)}
          className="inline-flex items-center gap-2 rounded-full bg-[#1D1D1F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3A3A3C] transition-colors whitespace-nowrap shrink-0"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Generate with AI
        </button>
      </div>

      {/* Question Cards List */}
      {exam.questions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/[0.15] bg-white px-6 py-16 text-center space-y-4">
          <p className="font-display text-base font-semibold text-[#1D1D1F]">
            No questions in this examination yet
          </p>
          <p className="text-sm text-[#6E6E73] max-w-md mx-auto">
            Add single-choice, multiple-choice, true/false, image-based, short answer, or descriptive
            questions manually, or generate a full set with AI.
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
            <button
              type="button"
              onClick={() => setShowAIModal(true)}
              className="inline-flex items-center gap-2 rounded-full border border-black/[0.12] bg-white px-5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
            >
              <Sparkles className="h-4 w-4 text-[#0071E3]" />
              Generate Questions with AI
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {exam.questions.map((question, qIdx) => (
            <div
              key={question.id}
              className="apple-card-static p-6 space-y-5"
            >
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
                          {question.driveImageFileId ? 'Saved in Drive' : question.imageName}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(question.id, {
                              imageUrl: undefined,
                              imageName: undefined,
                              driveImageFileId: undefined,
                              driveImageUrl: undefined,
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
                            PNG, JPG, WebP, SVG
                          </span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/*"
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
                  Answer Explanation (Saved in Drive Paper &amp; Results Review)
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

      <AIQuestionModal
        isOpen={showAIModal}
        defaultTopic={exam.subject !== 'General Assessment' ? `${exam.title} - ${exam.subject}` : exam.title}
        onClose={() => setShowAIModal(false)}
        onInsertQuestions={(newQuestions) => {
          setExam((prev) => ({
            ...prev,
            questions: [
              ...prev.questions,
              ...newQuestions.map((q, idx) => ({
                ...q,
                order: prev.questions.length + idx + 1,
              })),
            ],
          }));
        }}
      />

      <ConfirmModal
        isOpen={showDriveOverwriteConfirm}
        title="Update Question Paper in Google Drive?"
        description={`This will overwrite the existing question paper files for "${exam.title}" in your Google Drive folder and upload any newly attached images.`}
        details={[
          `Update Google Doc: Question Paper - ${exam.title}`,
          `Update JSON Backup: Question Paper - ${exam.title}.json`,
          `Ensure Results Spreadsheet exists: Results - ${exam.title}`,
        ]}
        confirmLabel="Update Drive Files"
        isLoading={isSavingDrive}
        onConfirm={executeSaveToDrive}
        onCancel={() => setShowDriveOverwriteConfirm(false)}
      />
    </div>
  );
};
