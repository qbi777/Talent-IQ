export type QuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'short_answer'
  | 'descriptive';

export type ExamStatus = 'draft' | 'open' | 'closed';

export type DistributionType = 'link' | 'html' | 'both';

export type EvaluationStatus = 'auto_graded' | 'pending_manual' | 'evaluated';

export interface QuestionOption {
  id: string;
  text: string;
}

export interface Question {
  id: string;
  type: QuestionType;
  topic?: string;
  prompt: string;
  imageUrl?: string;
  imageName?: string;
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
  topic?: string;
  prompt: string;
  imageUrl?: string;
  imageName?: string;
  options: QuestionOption[];
  marks: number;
  negativeMarks: number;
  order: number;
}

export interface AllowedStudent {
  id: string;
  name: string;
  registerNumber: string;
  email: string;
  phoneNumber: string;
}

export interface Exam {
  id: string;
  slug: string;
  testCode?: string;
  title: string;
  subject: string;
  description: string;
  instructions: string;
  durationMinutes: number;
  passingPercentage: number;
  status: ExamStatus;
  distributionType?: DistributionType;
  shuffleQuestions: boolean;
  randomizeOptions?: boolean;
  showResultToStudent: boolean;
  showTopicToStudent?: boolean;
  examDate?: string;
  windowStart?: string;
  windowEnd?: string;
  department?: string;
  facultyId?: string;
  subSheetName?: string;
  spreadsheetId?: string;
  scriptUrl?: string;
  deploymentId?: string;
  subSheetSyncStatus?: 'created' | 'auto_on_submit' | 'pending' | 'error';
  subSheetSyncMessage?: string;
  driveFolderId?: string;
  driveFolderUrl?: string;
  googleDocName?: string;
  googleDocId?: string;
  googleDocUrl?: string;
  configFileId?: string;
  logbookSyncedAt?: string;
  allowedStudents?: AllowedStudent[];
  questions: Question[];
  totalMarks: number;
  createdByEmail: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface PublicExam {
  id: string;
  slug: string;
  testCode?: string;
  title: string;
  subject: string;
  description: string;
  instructions: string;
  durationMinutes: number;
  passingPercentage: number;
  status: ExamStatus;
  distributionType?: DistributionType;
  shuffleQuestions?: boolean;
  randomizeOptions?: boolean;
  showResultToStudent: boolean;
  showTopicToStudent?: boolean;
  examDate?: string;
  windowStart?: string;
  windowEnd?: string;
  department?: string;
  subSheetName?: string;
  spreadsheetId?: string;
  scriptUrl?: string;
  requiresRosterMatch?: boolean;
  rosterHashes?: string[];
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
  evaluationState:
    | 'auto_correct'
    | 'auto_incorrect'
    | 'unanswered'
    | 'pending_manual'
    | 'manual_graded';
  evaluatorNote?: string;
}

export interface Submission {
  id: string;
  examId: string;
  testCode?: string;
  studentName: string;
  registerNumber: string;
  studentEmail?: string;
  studentPhone?: string;
  status: 'in_progress' | 'submitted';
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

export interface LogbookEntry {
  testCode: string;
  examName: string;
  facultyId: string;
  facultyName: string;
  createdDate: string;
  examDate: string;
  scheduleWindow: string;
  totalMarks: number;
  eligibleStudents: number;
  attended: number;
  notAppeared: number;
  averageMark: number;
  highestMark: number;
  googleDocName: string;
  googleDocId: string;
  configFileId: string;
  resultTabName: string;
  distributionType: string;
  driveFolderId?: string;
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
    topic?: string;
    prompt: string;
    maxMarks: number;
    averageMarks: number;
    accuracyPercent: number;
    averageTimeSeconds: number;
    attemptCount: number;
  }>;
}
