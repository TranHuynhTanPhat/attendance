import { addDaysToKey } from '../utils/date.util';

export interface StreakInfo {
  /** Số ngày liên tiếp hiện tại. */
  current: number;
  /** Chuỗi dài nhất từng đạt. */
  best: number;
  /** Hôm nay đã có hoạt động chưa. */
  activeToday: boolean;
}

/**
 * Streak từ danh sách ngày có hoạt động ('YYYY-MM-DD', giờ địa phương).
 * Chuỗi hiện tại vẫn được tính nếu hôm nay CHƯA học nhưng hôm qua có học (còn cả ngày hôm nay để giữ chuỗi);
 * bỏ lỡ nguyên một ngày thì về 0.
 */
export function computeStreak(days: readonly string[], today: string): StreakInfo {
  const set = new Set(days);
  const activeToday = set.has(today);

  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of [...set].sort()) {
    run = previous !== null && addDaysToKey(previous, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }

  const yesterday = addDaysToKey(today, -1);
  let cursor: string | null = activeToday ? today : set.has(yesterday) ? yesterday : null;
  let current = 0;
  while (cursor !== null && set.has(cursor)) {
    current++;
    cursor = addDaysToKey(cursor, -1);
  }

  return { current, best, activeToday };
}

/** Chuỗi `count` ngày liên tiếp kết thúc ở `endKey` (cũ → mới). */
export function lastDays(endKey: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDaysToKey(endKey, i - (count - 1)));
}
