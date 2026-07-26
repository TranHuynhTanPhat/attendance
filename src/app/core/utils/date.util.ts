/**
 * Ngày hôm nay dạng 'YYYY-MM-DD' theo giờ địa phương.
 * Không dùng toISOString() vì nó quy về UTC và có thể lệch một ngày.
 */
export function todayIso(): string {
  const now = new Date();
  const month = `${now.getMonth() + 1}`.padStart(2, '0');
  const day = `${now.getDate()}`.padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Cột `time` của Postgres trả về '08:00:00' — chỉ hiển thị '08:00'. */
export function toHhMm(time: string | null | undefined): string {
  return (time ?? '').slice(0, 5);
}
