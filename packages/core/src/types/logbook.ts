import type { SessionMode } from './exam';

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
