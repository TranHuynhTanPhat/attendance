import { AttendanceStatus } from '../attendance.model';

/**
 * Khớp với CreateAttendanceDto của attendance-api.
 * User được lấy từ JWT nên KHÔNG gửi kèm userId — backend bật `forbidNonWhitelisted`
 * nên mọi field thừa sẽ bị trả về 400.
 */
export interface AttendanceRequest {
  scheduleId: string;
  status?: AttendanceStatus;
  note?: string;
}
