import type { QuestionResponseRecord } from './question';

export type EvaluationStatus = 'auto_graded' | 'pending_manual' | 'evaluated';

export interface Submission {
  id: string;
  examId: string;
  testCode?: string;
  studentName: string;
  registerNumber: string;
  studentEmail?: string;
  studentPhone?: string;
  clanName?: string;
  status: 'in_progress' | 'submitted';
  liveStatus?: 'in_progress' | 'submitted';
  syncSeq?: number;
  lastSyncedAt?: string;
  evaluationStatus: EvaluationStatus;
  syncStatus?: 'confirmed' | 'pending_sync' | 'local_only';
  syncedAt?: string;
  startedAt: string;
  submittedAt?: string;
  totalTimeSpentSeconds: number;
  answers: Record<string, QuestionResponseRecord>;
  totalMarksObtained: number;
  maxMarks: number;
  percentage: number;
  passed: boolean;
  source?: 'local' | 'remote_import' | 'sheet_sync';
  deviceName?: string;
  browserName?: string;
  proctoringStatus?: string;
  sheetRank?: string;
}
