import { ExamQuestionType } from '../exam.model';

export interface ExamQuestionOptionInput {
  content: string;
  isCorrect: boolean;
}

/** Khớp với CreateExamQuestionDto của attendance-api. */
export interface CreateExamQuestionRequest {
  type: ExamQuestionType;
  content: string;
  points: number;
  order: number;
  options?: ExamQuestionOptionInput[];
}
