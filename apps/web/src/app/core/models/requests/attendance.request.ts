/**
 * Khớp với CreateAttendanceDto của attendance-api (POST /attendance/check-in).
 * User được lấy từ JWT nên KHÔNG gửi kèm userId; server tự tính present/late theo giờ nên
 * KHÔNG còn nhận status từ client — backend bật `forbidNonWhitelisted` nên gửi thừa field là 400.
 */
export interface AttendanceRequest {
  scheduleId: string;
  note?: string;
}
