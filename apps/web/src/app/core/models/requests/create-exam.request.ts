/** Khớp với CreateExamDto của attendance-api. `null` ở openAt/closeAt = xoá giới hạn thời gian (khi sửa). */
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
