import { Exam } from './exam.entity';
import { ExamSubmission, ExamSubmissionStatus } from './exam-submission.entity';

/**
 * Trạng thái làm bài của MỘT học sinh với một đề — server tính, client không tự so đồng hồ:
 *  - `open`: được nộp lượt tiếp theo;
 *  - `not_open` / `closed`: ngoài cửa sổ `openAt`–`closeAt`;
 *  - `no_attempts_left`: đã dùng hết lượt (chỉ admin "mở lại" mới cấp thêm).
 */
export type ExamAvailability =
  'open' | 'not_open' | 'closed' | 'no_attempts_left';

export interface AttemptCounts {
  /** Số lượt đã nộp. */
  used: number;
  /** `maxAttempts` + số lượt admin cấp thêm. */
  allowed: number;
  /** Số lượt admin cấp thêm cho học sinh này. */
  extra: number;
}

/**
 * Hết lượt được xét TRƯỚC cửa sổ thời gian. Học sinh được cấp thêm lượt (`extra > 0`) bỏ qua `openAt/closeAt`:
 * nếu chỉ bỏ qua khi đang dùng đúng "lượt cấp thêm" thì học sinh chưa dùng lượt thường nào mà đề đã đóng sẽ bị
 * khoá dù admin đã mở lại (lệch một).
 */
export function computeAvailability(
  exam: Pick<Exam, 'openAt' | 'closeAt'>,
  attempts: AttemptCounts,
  now: Date = new Date(),
): ExamAvailability {
  if (attempts.used >= attempts.allowed) return 'no_attempts_left';
  if (attempts.extra > 0) return 'open';
  if (exam.openAt && now < new Date(exam.openAt)) return 'not_open';
  if (exam.closeAt && now > new Date(exam.closeAt)) return 'closed';
  return 'open';
}

export const AVAILABILITY_MESSAGE: Record<
  Exclude<ExamAvailability, 'open'>,
  string
> = {
  not_open: 'Đề kiểm tra chưa mở',
  closed: 'Đề kiểm tra đã đóng',
  no_attempts_left: 'Bạn đã hết lượt làm bài kiểm tra này',
};

/** Thời điểm đóng phải sau thời điểm mở (khi cả hai cùng có). */
export function isValidWindow(
  openAt: Date | null,
  closeAt: Date | null,
): boolean {
  return !openAt || !closeAt || closeAt.getTime() > openAt.getTime();
}

/** Tóm tắt lượt làm bài của một học sinh — gắn vào từng đề khi học sinh xem danh sách/chi tiết. */
export interface ExamAttemptSummary {
  /** Lượt gần nhất (giữ tên cũ để frontend cũ vẫn chạy). */
  mySubmission: ExamSubmission | null;
  attemptsUsed: number;
  attemptsAllowed: number;
  /** Điểm cao nhất trong các lượt ĐÃ CHẤM; null nếu chưa có lượt nào chấm xong. */
  bestScore: number | null;
  availability: ExamAvailability;
}

export function summarizeAttempts(
  exam: Exam,
  submissions: readonly ExamSubmission[],
  extra: number,
  now: Date = new Date(),
): ExamAttemptSummary {
  const ordered = [...submissions].sort(
    (a, b) => a.attemptNumber - b.attemptNumber,
  );
  const used = ordered.length;
  const allowed = exam.maxAttempts + extra;
  const gradedScores = ordered
    .filter((s) => s.status === ExamSubmissionStatus.GRADED)
    .filter((s) => s.totalScore !== null && s.totalScore !== undefined)
    .map((s) => Number(s.totalScore));
  return {
    mySubmission: ordered[used - 1] ?? null,
    attemptsUsed: used,
    attemptsAllowed: allowed,
    bestScore: gradedScores.length ? Math.max(...gradedScores) : null,
    availability: computeAvailability(exam, { used, allowed, extra }, now),
  };
}
