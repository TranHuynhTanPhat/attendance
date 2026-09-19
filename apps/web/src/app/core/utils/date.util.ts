/**
 * Ngày hôm nay dạng 'YYYY-MM-DD' theo giờ địa phương.
 * Không dùng toISOString() vì nó quy về UTC và có thể lệch một ngày.
 */
export function todayIso(): string {
  return dayKey();
}

/** Khoá ngày 'YYYY-MM-DD' theo giờ địa phương của một mốc thời gian (mặc định: bây giờ). */
export function dayKey(ts: number = Date.now()): string {
  const d = new Date(ts);
  const month = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

/** Cộng/trừ số ngày trên một khoá ngày 'YYYY-MM-DD' (tính theo lịch địa phương, an toàn với DST). */
export function addDaysToKey(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + days).getTime());
}

/** Cột `time` của Postgres trả về '08:00:00' — chỉ hiển thị '08:00'. */
export function toHhMm(time: string | null | undefined): string {
  return (time ?? '').slice(0, 5);
}
