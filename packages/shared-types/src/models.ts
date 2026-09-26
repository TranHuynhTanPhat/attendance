export type UserRole = 'admin' | 'student';

export interface User {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  phone?: string | null;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface Class {
  id: string;
  name: string;
  description?: string | null;
  students?: User[];
  createdAt: string;
  updatedAt: string;
}

export interface Topic {
  id: string;
  name: string;
  description?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Point {
  id: string;
  user: User;
  topic: Topic;
  /** Cột decimal của Postgres được driver trả về dạng chuỗi — luôn ép Number() trước khi tính. */
  score: number | string;
  note?: string | null;
  createdAt: string;
}

/** Kết quả của GET /points — backend đã gom nhóm sẵn theo topic. */
export interface TopicPointGroup {
  topic: Topic;
  scores: number[];
  average: number;
}

export type AttendanceStatus = 'present' | 'absent' | 'late';

export interface Attendance {
  id: string;
  user: User;
  status: AttendanceStatus;
  /** null khi buổi học gốc đã bị xóa (FK onDelete: SET NULL) — vẫn giữ lại lịch sử điểm danh. */
  schedule: Schedule | null;
  note?: string | null;
  createdAt: string;
}

/** Kết quả của GET /attendance/stats */
export interface AttendanceStats {
  total: number;
  present: number;
  absent: number;
  late: number;
}

export type ScheduleMode = 'online' | 'offline';

export interface Schedule {
  id: string;
  title: string;
  description?: string | null;
  /** Cột `date` → 'YYYY-MM-DD' */
  sessionDate: string;
  /** Cột `time` → 'HH:mm:ss' */
  startTime: string;
  endTime: string;
  location?: string | null;
  instructor: User;
  topic: Topic;
  class: Class;
  mode: ScheduleMode;
  meetingLink?: string | null;
  absentSweptAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type DocumentType = 'slide' | 'video' | 'pdf' | 'link' | 'other';

export interface Document {
  id: string;
  title: string;
  description?: string | null;
  url: string;
  type: DocumentType;
  /** Chuỗi tự do, không phải quan hệ tới bảng topics. */
  topic?: string | null;
  createdBy?: User | null;
  createdAt: string;
  updatedAt: string;
}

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
  /** Entity thô — KHÔNG kèm `options` (chỉ GET /exams/:id ghép `options` vào danh sách câu hỏi). */
  question: Omit<ExamQuestion, 'options'>;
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

/** Kết quả POST /users. `temporaryPassword` chỉ được trả về MỘT lần duy nhất. */
export interface CreateStudentResult {
  user: User;
  temporaryPassword: string;
}

export interface ImportQuestionsResult {
  created: number;
  questionIds: string[];
}

/** Một lỗi của lần nhập: `index` đếm từ 1 theo thứ tự câu hỏi đã gửi. */
export interface ImportQuestionError {
  index: number;
  message: string;
}
