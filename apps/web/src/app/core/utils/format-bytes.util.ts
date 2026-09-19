/** Dung lượng dễ đọc: `512 B`, `12,4 KB`, `3,1 MB` (dấu thập phân theo locale). */
export function formatBytes(bytes: number, locale = 'vi'): string {
  const number = (value: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: value < 10 ? 1 : 0 }).format(value);
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${number(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${number(mb)} MB`;
  return `${number(mb / 1024)} GB`;
}
