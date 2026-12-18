import type {
  Exam,
  ExamStatistics,
  ExamStatus,
  LogbookEntry,
  PublicExam,
  SessionMode,
  Submission,
} from '../types';
import { buildCsvContent } from './evaluationEngine';
import {
  fetchExamLogbookState,
  fetchSheetSubmissionsForExam,
} from './integrations/googleSheetsService';
import {
  encodeImageFileForStaticStore,
  staticStore,
} from './storage/staticStore';
import type { HistoricalStudentSuggestion } from '../features/students/utils/studentSuggestions';

export interface AdminExamSummary extends Exam {
  submissionCount: number;
  liveParticipantCount?: number;
  pendingManualCount: number;
}

export const adminApi = {
  listExams: async (): Promise<{ exams: AdminExamSummary[] }> => ({
    exams: staticStore.listAdminExams(),
  }),
  createExam: async (data: Partial<Exam>): Promise<{ exam: Exam }> => ({
    exam: staticStore.createExam(data),
  }),
  getExam: async (id: string): Promise<{ exam: Exam }> => ({
    exam: staticStore.getAdminExam(id),
  }),
  updateExam: async (id: string, data: Partial<Exam>): Promise<{ exam: Exam }> => ({
    exam: staticStore.updateExam(id, data),
  }),
  updateExamStatus: async (id: string, status: ExamStatus): Promise<{ exam: Exam }> => ({
    exam: staticStore.updateExamStatus(id, status),
  }),
  deleteExam: async (
    id: string,
    options?: { deleteChildSlots?: boolean }
  ): Promise<{ ok: boolean; deletedExams: Exam[]; detachedSlots: number }> => {
    const result = staticStore.deleteExam(id, options);
    return { ok: true, ...result };
  },
  createSlotFromPaper: async (
    paperId: string,
    slotConfig: Parameters<typeof staticStore.createSlotFromPaper>[1]
  ): Promise<{ exam: Exam }> => ({
    exam: staticStore.createSlotFromPaper(paperId, slotConfig),
  }),
  createLiveQuizFromPaper: async (
    sourceId: string,
    quizConfig: Parameters<typeof staticStore.createLiveQuizFromPaper>[1]
  ): Promise<{ exam: Exam }> => ({
    exam: staticStore.createLiveQuizFromPaper(sourceId, quizConfig),
  }),
  syncSlotFromMaster: async (slotId: string): Promise<{ exam: Exam }> => ({
    exam: staticStore.syncSlotFromMaster(slotId),
  }),
  uploadImage: async (file: File): Promise<{ imageUrl: string; imageName: string }> =>
    encodeImageFileForStaticStore(file),
  getResults: async (
    examId: string
  ): Promise<{ exam: Exam; submissions: Submission[]; statistics: ExamStatistics }> =>
    staticStore.getExamResults(examId),
  getLiveQuizParticipants: async (
    examId: string
  ): Promise<{ exam: Exam; participants: Submission[] }> =>
    staticStore.getLiveQuizParticipants(examId),
  evaluateSubmission: async (
    submissionId: string,
    grades: Record<string, { marksAwarded: number; evaluatorNote?: string }>
  ): Promise<{ submission: Submission; statistics: ExamStatistics }> =>
    staticStore.evaluateSubmission(submissionId, grades),
  importRemoteSubmission: async (
    examId: string,
    rawPayload: unknown
  ): Promise<{ submission: Submission; statistics: ExamStatistics }> =>
    staticStore.importRemoteSubmission(examId, rawPayload),
  mergeSheetSubmissions: async (
    examId: string,
    rows: Parameters<typeof staticStore.mergeRemoteSheetSubmissions>[1],
    sheetFound = true,
    rosterRows?: Parameters<typeof staticStore.mergeRemoteSheetSubmissions>[3]
  ) => staticStore.mergeRemoteSheetSubmissions(examId, rows, sheetFound, rosterRows),
  listHistoricalStudents: async (): Promise<HistoricalStudentSuggestion[]> =>
    staticStore.listHistoricalStudents(),
  syncHistoricalStudentDirectory: async (): Promise<HistoricalStudentSuggestion[]> => {
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      const exams = staticStore
        .listAdminExams()
        .filter((ex) => Boolean(ex.subSheetName || ex.spreadsheetId))
        .sort((a, b) => {
          const aScore =
            ((a.logbookEligibleStudents || 0) > 0 ? 2 : 0) +
            ((a.logbookAttended || 0) > 0 ? 2 : 0);
          const bScore =
            ((b.logbookEligibleStudents || 0) > 0 ? 2 : 0) +
            ((b.logbookAttended || 0) > 0 ? 2 : 0);
          if (bScore !== aScore) return bScore - aScore;
          return (b.examDate || b.updatedAt || '').localeCompare(a.examDate || a.updatedAt || '');
        })
        .slice(0, 8);

      for (let i = 0; i < exams.length; i += 2) {
        const batch = exams.slice(i, i + 2);
        await Promise.allSettled(
          batch.map(async (ex) => {
            const res = await fetchSheetSubmissionsForExam(ex);
            if (res.ok) {
              staticStore.mergeRemoteSheetSubmissions(
                ex.id,
                res.rows,
                res.found,
                res.rosterRows
              );
            }
          })
        );
      }
    }
    return staticStore.listHistoricalStudents();
  },
  reconcileWithLogbook: async (entries: LogbookEntry[]) =>
    staticStore.reconcileExamsWithLogbook(entries),
  hydrateExamFromDriveConfig: async (
    entry: Parameters<typeof staticStore.hydrateExamFromDriveConfig>[0],
    configPayload?: Parameters<typeof staticStore.hydrateExamFromDriveConfig>[1],
    options?: Parameters<typeof staticStore.hydrateExamFromDriveConfig>[2]
  ) => staticStore.hydrateExamFromDriveConfig(entry, configPayload, options),
  downloadCsv: async (examId: string, slug: string): Promise<void> => {
    const { exam, submissions } = staticStore.getExamResults(examId);
    const csv = buildCsvContent(exam, submissions);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-results.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};

export interface PublicOverviewExam {
  id: string;
  slug: string;
  testCode?: string;
  title: string;
  subject: string;
  description: string;
  durationMinutes: number;
  totalMarks: number;
  questionCount: number;
  paperRole?: 'paper' | 'slot';
  sessionMode?: SessionMode;
  slotName?: string;
  parentPaperTitle?: string;
  examDate?: string;
  scheduleWindow?: string;
}

export interface PublicOverview {
  openExams: PublicOverviewExam[];
  examPapers?: PublicOverviewExam[];
  examSessions?: PublicOverviewExam[];
  stats: {
    totalExams: number;
    openExamCount: number;
    totalSubmissions: number;
    totalPapers?: number;
    totalSessions?: number;
  };
}

export const publicApi = {
  getOverview: async (): Promise<PublicOverview> => {
    if (navigator.onLine) {
      const logbook = await fetchExamLogbookState();
      if (logbook.ok) {
        return staticStore.getPublicOverviewFromLogbook(logbook.entries);
      }
    }
    return staticStore.getPublicOverview();
  },
  getExamBySlug: async (slug: string): Promise<{ exam: PublicExam }> => ({
    exam: await staticStore.resolvePublicExamBySlug(slug),
  }),
  startExam: async (
    slug: string,
    studentName: string,
    registerNumber: string,
    studentEmail?: string,
    studentPhone?: string
  ): Promise<{ submission: Submission; resumed: boolean }> =>
    staticStore.startStudentAttempt(slug, studentName, registerNumber, studentEmail, studentPhone),
  getSubmission: async (submissionId: string): Promise<{ submission: Submission }> => ({
    submission: staticStore.getSubmissionById(submissionId),
  }),
  autosave: async (
    submissionId: string,
    answers: Record<
      string,
      {
        selectedOptionIds?: string[];
        textAnswer?: string;
        timeSpentSeconds?: number;
        flagged?: boolean;
      }
    >
  ): Promise<{ ok: boolean; savedAt: string }> =>
    staticStore.autosaveSubmission(submissionId, answers),
  submitExam: async (
    submissionId: string,
    answers: Record<
      string,
      {
        selectedOptionIds?: string[];
        textAnswer?: string;
        timeSpentSeconds?: number;
        flagged?: boolean;
      }
    >
  ) => staticStore.submitStudentAttempt(submissionId, answers),
  markSyncStatus: (
    submissionId: string,
    syncStatus: 'confirmed' | 'pending_sync' | 'local_only'
  ): void => {
    staticStore.markSubmissionSyncStatus(submissionId, syncStatus);
  },
  getLocalSnapshot: () => staticStore.getAllLocalData(),
};
