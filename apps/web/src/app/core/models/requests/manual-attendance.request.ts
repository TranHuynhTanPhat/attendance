import { AttendanceStatus } from '../attendance.model';

/** Khớp với ManualAttendanceDto của attendance-api (POST /attendance/manual). */
export interface ManualAttendanceRequest {
  userId: string;
  scheduleId: string;
  status: AttendanceStatus;
  note?: string;
}
