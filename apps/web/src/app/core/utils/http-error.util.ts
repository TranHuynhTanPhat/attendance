/**
 * Rút message dễ đọc từ lỗi HTTP của attendance-api.
 * Backend (NestJS) trả về `{ statusCode, message, error }`, trong đó `message`
 * là chuỗi với lỗi nghiệp vụ và là mảng chuỗi khi ValidationPipe bắt lỗi DTO.
 */
export function apiErrorMessage(
  error: unknown,
  fallback = 'Đã có lỗi xảy ra. Vui lòng thử lại.',
): string {
  const message = (error as { error?: { message?: unknown } })?.error?.message;

  if (Array.isArray(message)) {
    return message.join(', ');
  }
  if (typeof message === 'string' && message.trim()) {
    return message;
  }
  return fallback;
}

/** Trạng thái HTTP của lỗi (0/undefined nếu không phải HttpErrorResponse). */
export function apiErrorStatus(error: unknown): number | undefined {
  return (error as { status?: number } | null)?.status;
}

/**
 * Số bản ghi phụ thuộc mà backend báo kèm lỗi 409 khi xoá lớp/topic còn dữ liệu (`{ dependents: { schedules: 3 } }`).
 * null nếu lỗi không có phần này.
 */
export function apiErrorDependents(error: unknown): Record<string, number> | null {
  const dependents = (error as { error?: { dependents?: unknown } } | null)?.error?.dependents;
  if (!dependents || typeof dependents !== 'object') return null;
  return dependents as Record<string, number>;
}
