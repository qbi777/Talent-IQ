import type { PublicQuestion, Question, QuestionType } from './question';
import type { AllowedStudent } from './student';

export type ExamStatus = 'draft' | 'open' | 'closed';

export type DistributionType = 'link' | 'html' | 'both';

export type SessionMode = 'exam' | 'live_quiz';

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
