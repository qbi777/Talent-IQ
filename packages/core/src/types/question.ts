export type QuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'short_answer'
  | 'descriptive';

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
