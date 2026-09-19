import { User } from './user.model';
import { Topic } from './topic.model';
import { Class } from './class.model';

export type ExamQuestionType = 'multiple_choice' | 'essay';
export type ExamSubmissionStatus = 'submitted' | 'grading' | 'graded';
/** Trạng thái làm bài của học sinh với một đề — do server tính (không tự so đồng hồ ở client). */
export type ExamAvailability = 'open' | 'not_open' | 'closed' | 'no_attempts_left';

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
  /** Số lượt làm tối đa mỗi học sinh. */
  maxAttempts: number;
  openAt?: string | null;
  closeAt?: string | null;
  createdAt: string;
  updatedAt: string;
  // ── Chỉ có khi HỌC SINH gọi GET /exams hoặc GET /exams/:id ──
  /** Lượt gần nhất — null nếu chưa nộp bài. */
  mySubmission?: ExamSubmission | null;
  attemptsUsed?: number;
  /** maxAttempts + số lượt admin cấp thêm. */
  attemptsAllowed?: number;
  /** Điểm cao nhất trong các lượt đã chấm; null nếu chưa có lượt nào chấm xong. */
  bestScore?: number | null;
  availability?: ExamAvailability;
}

/** Chi tiết đề kèm câu hỏi — trả về từ GET /exams/:id. */
export interface ExamDetail extends Exam {
  questions: ExamQuestion[];
  /** Chỉ có khi học sinh gọi — lượt gần nhất kèm câu trả lời; null nếu chưa nộp bài. */
  mySubmission?: (ExamSubmission & { answers: ExamAnswer[] }) | null;
  /** Mọi lượt của học sinh (tăng dần theo attemptNumber), mỗi lượt kèm câu trả lời. */
  mySubmissions?: (ExamSubmission & { answers: ExamAnswer[] })[];
}

export interface ExamSubmission {
  id: string;
  exam: Exam;
  student: User;
  submittedAt: string;
  /** Lượt làm thứ mấy (bắt đầu từ 1). */
  attemptNumber: number;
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

/** Một dòng của GET /exams/:id/attempts — tình trạng lượt làm bài của một học sinh trong lớp. */
export interface ExamAttemptRow {
  student: Pick<User, 'id' | 'fullName' | 'email'>;
  attemptsUsed: number;
  attemptsAllowed: number;
  bestScore: number | null;
  availability: ExamAvailability;
  lastStatus: ExamSubmissionStatus | null;
  lastSubmittedAt: string | null;
}

/** Kết quả POST /exams/:id/students/:studentId/reopen. */
export interface ReopenResult {
  attemptsUsed: number;
  attemptsAllowed: number;
}
