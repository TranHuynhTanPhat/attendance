import { AttendanceStatus } from '../attendance.model';

/** Khớp với UpdateAttendanceDto của attendance-api (PUT /attendance/:id). */
export interface UpdateAttendanceRequest {
  status?: AttendanceStatus;
  note?: string;
}
