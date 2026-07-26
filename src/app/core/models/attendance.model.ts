import { User } from './user.model';

export type AttendanceStatus = 'present' | 'absent' | 'late';

export interface Attendance {
  id: string;
  user: User;
  status: AttendanceStatus;
  /** Ở backend đây là cột string thường, không phải khóa ngoại tới bảng schedules. */
  scheduleId: string;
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

export const ATTENDANCE_STATUS_LABEL: Record<AttendanceStatus, string> = {
  present: 'Có mặt',
  late: 'Đi trễ',
  absent: 'Vắng',
};

/** Class Tailwind cho badge trạng thái, dùng chung giữa màn điểm danh và lịch sử. */
export const ATTENDANCE_STATUS_CLASS: Record<AttendanceStatus, string> = {
  present: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  late: 'border-amber-200 bg-amber-50 text-amber-700',
  absent: 'border-rose-200 bg-rose-50 text-rose-700',
};
