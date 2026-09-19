import { DEFAULT_SRS_CONFIG, SessionScope, SrsCard, SrsConfig } from './srs.model';
import { MINUTE_MS, isLeech } from './srs.scheduler';

/**
 * "Học trước" 20 phút như Anki: thẻ đang học đến hạn trong 20 phút tới vẫn vào phiên, để phiên không
 * kết thúc khi còn thẻ "1 phút / 10 phút nữa" vừa đánh giá.
 */
export const LEARN_AHEAD_MS = 20 * MINUTE_MS;

const byDue = (a: SrsCard, b: SrsCard) => a.due - b.due || a.wordId.localeCompare(b.wordId);

export interface DeckCounts {
  /** Thẻ ôn/đang học đã đến hạn (chưa tính thẻ mới). */
  due: number;
  learning: number;
  review: number;
  /** Thẻ mới còn có thể học hôm nay (đã trừ ngân sách ngày). */
  newAvailable: number;
  leeches: number;
  total: number;
}

/**
 * Danh sách id thẻ cho một phiên, theo thứ tự: đang học → ôn đến hạn → thẻ mới.
 * `newBudget` là số thẻ mới còn được học trong ngày (mục tiêu ngày trừ số đã học hôm nay).
 * Scope 'leeches' bỏ qua lịch: mọi thẻ hay quên, nhiều lần quên nhất trước.
 */
export function buildQueue(
  cards: readonly SrsCard[],
  scope: SessionScope,
  now: number,
  newBudget: number,
  cfg: SrsConfig = DEFAULT_SRS_CONFIG,
): string[] {
  if (scope === 'leeches') {
    return cards
      .filter((c) => isLeech(c, cfg))
      .sort((a, b) => b.lapses - a.lapses || byDue(a, b))
      .map((c) => c.wordId);
  }

  const fresh = cards.filter((c) => c.state === 'new').slice(0, Math.max(0, newBudget));
  if (scope === 'new') return fresh.map((c) => c.wordId);

  const learning = cards
    .filter(
      (c) => (c.state === 'learning' || c.state === 'relearning') && c.due <= now + LEARN_AHEAD_MS,
    )
    .sort(byDue);
  const review = cards.filter((c) => c.state === 'review' && c.due <= now).sort(byDue);
  return [...learning, ...review, ...fresh].map((c) => c.wordId);
}

export function deckCounts(
  cards: readonly SrsCard[],
  now: number,
  newBudget: number,
  cfg: SrsConfig = DEFAULT_SRS_CONFIG,
): DeckCounts {
  const learning = cards.filter((c) => c.state === 'learning' || c.state === 'relearning');
  const review = cards.filter((c) => c.state === 'review');
  const newTotal = cards.filter((c) => c.state === 'new').length;
  return {
    due:
      learning.filter((c) => c.due <= now + LEARN_AHEAD_MS).length +
      review.filter((c) => c.due <= now).length,
    learning: learning.length,
    review: review.length,
    newAvailable: Math.min(newTotal, Math.max(0, newBudget)),
    leeches: cards.filter((c) => isLeech(c, cfg)).length,
    total: cards.length,
  };
}

/** Chọn thẻ kế tiếp: thẻ đầu hàng đợi khác thẻ vừa làm (nếu có), tránh hiện lại ngay thẻ vừa bấm "Quên". */
export function pickNext(queue: readonly string[], justRated: string | null): string | null {
  return queue.find((id) => id !== justRated) ?? queue[0] ?? null;
}

/** Tách khoảng chờ (ms) thành đơn vị hiển thị; UI ghép với chuỗi i18n. */
export function intervalUnit(ms: number): { unit: 'min' | 'hour' | 'day' | 'month'; n: number } {
  const minutes = Math.max(1, Math.round(ms / MINUTE_MS));
  if (minutes < 60) return { unit: 'min', n: minutes };
  const hours = Math.round(minutes / 60);
  if (hours < 24) return { unit: 'hour', n: hours };
  const days = Math.round(ms / 86_400_000);
  if (days < 30) return { unit: 'day', n: days };
  return { unit: 'month', n: Math.max(1, Math.round(days / 30)) };
}
