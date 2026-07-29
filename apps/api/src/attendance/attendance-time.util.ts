/**
 * Ghép cột date + time (dạng string TypeORM trả về) thành 1 Date thật để so sánh giờ giấc.
 * Cố ý tính bằng JS (giờ theo timezone của Node process) thay vì so sánh bằng SQL thô trong
 * Postgres — DB server có thể chạy ở timezone khác (v.d. UTC) với máy chạy app, khiến phép so
 * `(session_date + end_time) < NOW()` trong SQL lệch giờ so với logic điểm danh phía Node.
 */
export function combineDateTime(sessionDate: string, time: string): Date {
  return new Date(`${sessionDate}T${time}`);
}
