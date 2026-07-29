import { User } from './user.model';
import { Topic } from './topic.model';
import { Class } from './class.model';

export type ExamQuestionType = 'multiple_choice' | 'essay';
export type ExamSubmissionStatus = 'submitted' | 'grading' | 'graded';

/** Dùng ở màn admin — có isCorrect. */
export interface ExamQuestionOption {
  id: string;
  content: string;
  isCorrect: boolean;
}

/** Dùng ở màn học sinh — backend lọc bỏ isCorrect để tránh lộ đáp án. */
export interface ExamQuestionOptionForStudent {
  id: string;
  content: string;
}

export interface ExamQuestion {
  id: string;
  type: ExamQuestionType;
  content: string;
  points: number;
  order: number;
  options: (ExamQuestionOption | ExamQuestionOptionForStudent)[];
}

export interface Exam {
  id: string;
  title: string;
  description?: string | null;
  class: Class;
  createdBy: User | null;
  topics: Topic[];
  openAt?: string | null;
  closeAt?: string | null;
  createdAt: string;
  updatedAt: string;
  /** Chỉ có khi học sinh gọi GET /exams — null nếu chưa nộp bài. */
  mySubmission?: ExamSubmission | null;
}

/** Chi tiết đề kèm câu hỏi — trả về từ GET /exams/:id. */
export interface ExamDetail extends Exam {
  questions: ExamQuestion[];
  /** Chỉ có khi học sinh gọi — null nếu chưa nộp bài, kèm answers nếu đã nộp. */
  mySubmission?: (ExamSubmission & { answers: ExamAnswer[] }) | null;
}

export interface ExamSubmission {
  id: string;
  exam: Exam;
  student: User;
  submittedAt: string;
  status: ExamSubmissionStatus;
  autoScore: number;
  manualScore?: number | null;
  totalScore?: number | null;
  gradedBy?: User | null;
  gradedAt?: string | null;
}

export interface ExamAnswer {
  id: string;
  question: ExamQuestion;
  selectedOption: ExamQuestionOption | null;
  essayText: string | null;
  isCorrect: boolean | null;
  score: number | null;
}

/** Chi tiết bài nộp kèm từng câu trả lời — trả về từ GET /exams/:id/submissions/:submissionId. */
export interface ExamSubmissionDetail extends ExamSubmission {
  answers: ExamAnswer[];
}
