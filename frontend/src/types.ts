export type QuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'short_answer'
  | 'descriptive';

export type ExamStatus = 'draft' | 'open' | 'closed';

export type EvaluationStatus = 'auto_graded' | 'pending_manual' | 'evaluated';

export interface QuestionOption {
  id: string;
  text: string;
}

export interface Question {
  id: string;
  type: QuestionType;
  prompt: string;
  imageUrl?: string;
  imageName?: string;
  driveImageFileId?: string;
  driveImageUrl?: string;
  options: QuestionOption[];
  correctOptionIds: string[];
  correctTextAnswer?: string;
  gradingRubric?: string;
  marks: number;
  negativeMarks: number;
  explanation?: string;
  order: number;
}

export interface PublicQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  imageUrl?: string;
  imageName?: string;
  options: QuestionOption[];
  marks: number;
  negativeMarks: number;
  order: number;
}

export interface Exam {
  id: string;
  slug: string;
  title: string;
  subject: string;
  description: string;
  instructions: string;
  durationMinutes: number;
  passingPercentage: number;
  status: ExamStatus;
  shuffleQuestions: boolean;
  showResultToStudent: boolean;
  questions: Question[];
  totalMarks: number;
  createdByEmail: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  // Google Drive & Sheets metadata
  driveRootFolderId?: string;
  driveExamFolderId?: string;
  driveExamFolderUrl?: string;
  driveImagesFolderId?: string;
  drivePaperJsonFileId?: string;
  drivePaperDocFileId?: string;
  drivePaperDocUrl?: string;
  driveLastSavedAt?: string;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  sheetsLastSyncedAt?: string;
}

export interface PublicExam {
  id: string;
  slug: string;
  title: string;
  subject: string;
  description: string;
  instructions: string;
  durationMinutes: number;
  passingPercentage: number;
  status: ExamStatus;
  showResultToStudent: boolean;
  questions: PublicQuestion[];
  totalMarks: number;
}

export interface QuestionResponseRecord {
  questionId: string;
  selectedOptionIds: string[];
  textAnswer: string;
  timeSpentSeconds: number;
  flagged: boolean;
  marksAwarded: number | null;
  isCorrect: boolean | null;
  evaluationState: 'auto_correct' | 'auto_incorrect' | 'unanswered' | 'pending_manual' | 'manual_graded';
  evaluatorNote?: string;
}

export interface Submission {
  id: string;
  examId: string;
  studentName: string;
  registerNumber: string;
  status: 'in_progress' | 'submitted';
  evaluationStatus: EvaluationStatus;
  startedAt: string;
  submittedAt?: string;
  totalTimeSpentSeconds: number;
  answers: Record<string, QuestionResponseRecord>;
  totalMarksObtained: number;
  maxMarks: number;
  percentage: number;
  passed: boolean;
  syncedToSheet: boolean;
  lastSyncedAt?: string;
}

export interface ExamStatistics {
  totalSubmissions: number;
  pendingManualCount: number;
  averageMarks: number;
  averagePercentage: number;
  highestMarks: number;
  lowestMarks: number;
  passRate: number;
  averageDurationSeconds: number;
  scoreDistribution: Array<{ label: string; count: number }>;
  questionStats: Array<{
    questionId: string;
    order: number;
    type: QuestionType;
    prompt: string;
    maxMarks: number;
    averageMarks: number;
    accuracyPercent: number;
    averageTimeSeconds: number;
    attemptCount: number;
  }>;
}
