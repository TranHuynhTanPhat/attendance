import type { AttendanceStatus } from '@attendx/shared-types';

export type { Attendance, AttendanceStats, AttendanceStatus } from '@attendx/shared-types';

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
