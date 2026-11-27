import type {
  Exam,
  ExamStatistics,
  ExamStatus,
  LogbookEntry,
  PublicExam,
  Submission,
} from '../types';
import { buildCsvContent } from './evaluationEngine';
import { fetchExamLogbookState } from './googleSheetsService';
import {
  encodeImageFileForStaticStore,
  staticStore,
} from './staticStore';

export interface AdminExamSummary extends Exam {
  submissionCount: number;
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
  deleteExam: async (id: string): Promise<{ ok: boolean }> => {
    staticStore.deleteExam(id);
    return { ok: true };
  },
  uploadImage: async (file: File): Promise<{ imageUrl: string; imageName: string }> =>
    encodeImageFileForStaticStore(file),
  getResults: async (
    examId: string
  ): Promise<{ exam: Exam; submissions: Submission[]; statistics: ExamStatistics }> =>
    staticStore.getExamResults(examId),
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
    sheetFound = true
  ) => staticStore.mergeRemoteSheetSubmissions(examId, rows, sheetFound),
  reconcileWithLogbook: async (entries: LogbookEntry[]) =>
    staticStore.reconcileExamsWithLogbook(entries),
  hydrateExamFromDriveConfig: async (
    entry: Parameters<typeof staticStore.hydrateExamFromDriveConfig>[0],
    configPayload?: Parameters<typeof staticStore.hydrateExamFromDriveConfig>[1]
  ) => staticStore.hydrateExamFromDriveConfig(entry, configPayload),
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
  title: string;
  subject: string;
  description: string;
  durationMinutes: number;
  totalMarks: number;
  questionCount: number;
}

export interface PublicOverview {
  openExams: PublicOverviewExam[];
  stats: {
    totalExams: number;
    openExamCount: number;
    totalSubmissions: number;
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
