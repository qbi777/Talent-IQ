export type QuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'short_answer'
  | 'descriptive';

export type ExamStatus = 'draft' | 'open' | 'closed';

export type DistributionType = 'link' | 'html' | 'both';

export type EvaluationStatus = 'auto_graded' | 'pending_manual' | 'evaluated';

export type SessionMode = 'exam' | 'live_quiz';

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
  locked?: boolean;
  lockedAt?: string;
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
  clanName?: string;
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
  randomQuestionLimit?: number;
  randomizeOptions?: boolean;
  showResultToStudent: boolean;
  showTopicToStudent?: boolean;
  examDate?: string;
  windowStart?: string;
  windowEnd?: string;
  department?: string;
  facultyId?: string;
  subSheetName?: string;
  previousSubSheetName?: string;
  subSheetDatabaseMode?: 'continue_old_rename' | 'create_new_sheet';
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
  logbookAttended?: number;
  logbookAverageMark?: number;
  logbookHighestMark?: number;
  logbookEligibleStudents?: number;
  allowedStudents?: AllowedStudent[];
  timeLockEnabled?: boolean;
  geoLockEnabled?: boolean;
  geoLatitude?: number;
  geoLongitude?: number;
  geoRadiusMeters?: number;
  passcodeLockEnabled?: boolean;
  examPasscode?: string;
  questions: Question[];
  totalMarks: number;
  paperRole?: 'paper' | 'slot';
  sessionMode?: SessionMode;
  parentPaperId?: string;
  parentPaperTestCode?: string;
  parentPaperTitle?: string;
  slotName?: string;
  questionsUpdatedAt?: string;
  questionsSyncedAt?: string;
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
  randomQuestionLimit?: number;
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
  topic?: string;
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
  timeLockEnabled?: boolean;
  geoLockEnabled?: boolean;
  geoLatitude?: number;
  geoLongitude?: number;
  geoRadiusMeters?: number;
  passcodeLockEnabled?: boolean;
  examPasscode?: string;
  paperRole?: 'paper' | 'slot';
  sessionMode?: SessionMode;
  parentPaperTestCode?: string;
  slotName?: string;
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

export interface DeletionLogEntry {
  deletedAt: string;
  entityType: 'Slot' | 'Paper' | 'Session' | 'LiveQuiz' | string;
  testCode: string;
  examTitle: string;
  slotName?: string;
  parentTestCode?: string;
  deletedByName: string;
  deletedById: string;
  deletedByEmail: string;
  deletedByRole: string;
  department: string;
  resultTabName: string;
  eligibleStudents: number;
  attended: number;
  driveCleaned: string;
  note: string;
}
