import type {
  AttendanceStatus,
  DocumentType,
  ExamQuestionType,
  ScheduleMode,
} from './models';

/**
 * POST /attendance/check-in. User lấy từ JWT nên KHÔNG gửi userId; server tự tính present/late
 * nên KHÔNG nhận status — API bật `forbidNonWhitelisted` nên gửi thừa field là 400.
 */
export interface AttendanceRequest {
  scheduleId: string;
  note?: string;
}

/** Khớp UpdateUserDto (đã bỏ field `role` sau khi vá lỗ hổng bảo mật). */
export interface ChangePasswordRequest {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
}

export interface CreateClassRequest {
  name: string;
  description?: string;
}

export interface CreateDocumentRequest {
  title: string;
  description?: string;
  url: string;
  type?: DocumentType;
  topic?: string;
}

export interface ExamQuestionOptionInput {
  content: string;
  isCorrect: boolean;
}

export interface CreateExamQuestionRequest {
  type: ExamQuestionType;
  content: string;
  points: number;
  order: number;
  options?: ExamQuestionOptionInput[];
}

/** `null` ở openAt/closeAt = xoá giới hạn thời gian (khi sửa). */
export interface CreateExamRequest {
  title: string;
  description?: string;
  classId: string;
  topicIds: string[];
  /** 1–10; bỏ trống = 1. */
  maxAttempts?: number;
  openAt?: string | null;
  closeAt?: string | null;
}

export interface CreatePointRequest {
  userId: string;
  topicId: string;
  score: number;
  note?: string;
}

export interface CreateScheduleRequest {
  title: string;
  description?: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  location?: string;
  instructorID: string;
  topicId: string;
  classId: string;
  mode: ScheduleMode;
  meetingLink?: string;
}

/** Không có mật khẩu/vai trò — server tự sinh mật khẩu tạm. */
export interface CreateStudentRequest {
  fullName: string;
  email: string;
  phone?: string;
}

export interface CreateTopicRequest {
  name: string;
  description?: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface GradeExamAnswerRequest {
  answerId: string;
  score: number;
}

export interface GradeExamRequest {
  scores: GradeExamAnswerRequest[];
}

/** `order` tuỳ chọn — bỏ trống thì server nối tiếp sau câu cuối của đề. */
export type ImportQuestionRequest = Omit<CreateExamQuestionRequest, 'order'> & {
  order?: number;
};

/** Tối đa 200 câu mỗi lần. */
export interface ImportQuestionsRequest {
  questions: ImportQuestionRequest[];
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface ManageClassStudentsRequest {
  userIds: string[];
}

/** `POST /content/admin/lessons/:id/open` — mở một bài học cho một lớp. */
export interface OpenLessonRequest {
  classId: string;
}

export interface ManualAttendanceRequest {
  userId: string;
  scheduleId: string;
  status: AttendanceStatus;
  note?: string;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
}

export interface ResetPasswordRequest {
  token: string;
  password: string;
}

export interface SubmitExamAnswerRequest {
  questionId: string;
  selectedOptionId?: string;
  essayText?: string;
}

export interface SubmitExamRequest {
  answers: SubmitExamAnswerRequest[];
}

export interface UpdateAttendanceRequest {
  status?: AttendanceStatus;
  note?: string;
}
