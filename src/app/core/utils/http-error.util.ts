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
