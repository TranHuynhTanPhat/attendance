/** Chuyển khoá ngày 'YYYY-MM-DD' (giờ địa phương) thành Date lúc 12:00 địa phương — tránh lệch ngày do múi giờ/DST. */
export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

/** Nhãn ngắn cho trục biểu đồ, vd "19/9". Dùng `Intl` theo ngôn ngữ giao diện (LOCALE_ID của app cố định 'vi'). */
export function dayLabel(key: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric' }).format(
    parseDayKey(key),
  );
}

/** Tiêu đề đầy đủ cho tooltip/bảng, vd "Thứ Sáu, 19 tháng 9". */
export function dayTitle(key: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(
    parseDayKey(key),
  );
}
