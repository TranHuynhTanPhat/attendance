import { MockAttempt } from '../../models/learning/mock-test.model';
import { LearnerSettings } from '../../settings/learner-settings.store';
import { LearningSnapshot } from '../learning-snapshot';
import { DailyStat, ProgressState } from '../progress.store';
import { SrsCard } from '../srs/srs.model';
import { SrsState } from '../srs/srs.store';

/**
 * Gộp dữ liệu học của HAI thiết bị. Mỗi hàm là:
 *  - giao hoán   `merge(a, b) = merge(b, a)`       — hai máy gộp theo thứ tự nào cũng ra cùng kết quả;
 *  - kết hợp     `merge(merge(a, b), c) = merge(a, merge(b, c))` — gộp qua trung gian (máy chủ) không đổi kết quả;
 *  - lũy đẳng    `merge(a, a) = a`                 — đồng bộ lại nhiều lần không làm dữ liệu phình/đổi.
 * và KHÔNG BAO GIỜ làm mất tiến độ: bài đã xong vẫn xong, ngày đã học vẫn tính, thẻ đã ôn không quay về "mới".
 * Không sửa đối số (luôn trả bản mới).
 */

const MAX_ATTEMPTS = 50;

/** JSON có thứ tự khoá cố định: dùng để so sánh/băm/phá hoà một cách xác định. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

const clone = <T>(value: T): T => structuredClone(value);
/** Hoà thì chọn theo chuỗi JSON lớn hơn — để kết quả không phụ thuộc thứ tự đối số. */
const tieBreak = <T>(a: T, b: T): T => (stableStringify(a) >= stableStringify(b) ? a : b);
const sortedUnion = (a: readonly string[] = [], b: readonly string[] = []): string[] =>
  [...new Set([...a, ...b])].sort();

// ── Cài đặt: bản sửa MUỘN HƠN thắng cả khối ────────────────────────────────

export function mergeSettings(a: LearnerSettings, b: LearnerSettings): LearnerSettings {
  const ta = a.updatedAt ?? 0;
  const tb = b.updatedAt ?? 0;
  return clone(ta === tb ? tieBreak(a, b) : ta > tb ? a : b);
}

// ── Tiến độ ────────────────────────────────────────────────────────────────

const DAILY_FIELDS: (keyof DailyStat)[] = ['reviews', 'newCards', 'exercises', 'correct', 'blocks'];

/**
 * Mỗi trường của một ngày lấy MAX (không cộng): cộng sẽ nhân đôi số liệu mỗi lần đồng bộ lại. Hệ quả chấp nhận được:
 * nếu hai máy cùng học trong MỘT ngày thì số lượt ôn trong ngày đó bị đếm thấp hơn thực tế (streak không ảnh hưởng vì
 * chỉ cần ngày đó có hoạt động).
 */
function mergeDaily(
  a: Record<string, DailyStat> = {},
  b: Record<string, DailyStat> = {},
): Record<string, DailyStat> {
  const out: Record<string, DailyStat> = {};
  for (const day of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const stat = {} as DailyStat;
    for (const field of DAILY_FIELDS)
      stat[field] = Math.max(a[day]?.[field] ?? 0, b[day]?.[field] ?? 0);
    out[day] = stat;
  }
  return out;
}

function mergeAttempts(
  a: readonly MockAttempt[] = [],
  b: readonly MockAttempt[] = [],
): MockAttempt[] {
  const byId = new Map<string, MockAttempt>();
  for (const attempt of [...a, ...b]) {
    const existing = byId.get(attempt.id);
    byId.set(attempt.id, existing ? tieBreak(existing, attempt) : attempt);
  }
  return [...byId.values()]
    .sort((x, y) => y.submittedAt - x.submittedAt || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))
    .slice(0, MAX_ATTEMPTS)
    .map(clone);
}

export function mergeProgress(a: ProgressState, b: ProgressState): ProgressState {
  const blocksDone: Record<string, string[]> = {};
  for (const lesson of new Set([
    ...Object.keys(a.blocksDone ?? {}),
    ...Object.keys(b.blocksDone ?? {}),
  ])) {
    blocksDone[lesson] = sortedUnion(a.blocksDone?.[lesson], b.blocksDone?.[lesson]);
  }
  return {
    blocksDone,
    daily: mergeDaily(a.daily, b.daily),
    mockAttempts: mergeAttempts(a.mockAttempts, b.mockAttempts),
    pronounced: sortedUnion(a.pronounced, b.pronounced),
  };
}

// ── Bộ thẻ ôn tập ──────────────────────────────────────────────────────────

/**
 * Cùng một từ có ở cả hai máy: thẻ được ôn GẦN ĐÂY hơn (`last`) thắng; hoà thì thẻ có nhiều lượt ôn hơn (`reps`), rồi
 * đến hạn ôn xa hơn (`due`), cuối cùng so chuỗi JSON. Thẻ chưa từng ôn (`last` trống) luôn thua thẻ đã ôn.
 */
function newerCard(a: SrsCard, b: SrsCard): SrsCard {
  const la = a.last ?? 0;
  const lb = b.last ?? 0;
  if (la !== lb) return la > lb ? a : b;
  if (a.reps !== b.reps) return a.reps > b.reps ? a : b;
  if (a.due !== b.due) return a.due > b.due ? a : b;
  return tieBreak(a, b);
}

export function mergeSrs(a: SrsState, b: SrsState): SrsState {
  const cards: Record<string, SrsCard> = {};
  for (const id of new Set([...Object.keys(a.cards ?? {}), ...Object.keys(b.cards ?? {})])) {
    const left = a.cards?.[id];
    const right = b.cards?.[id];
    cards[id] = clone(left && right ? newerCard(left, right) : (left ?? (right as SrsCard)));
  }
  return { cards };
}

export function mergeSnapshots(a: LearningSnapshot, b: LearningSnapshot): LearningSnapshot {
  return {
    settings: mergeSettings(a.settings, b.settings),
    progress: mergeProgress(a.progress, b.progress),
    srs: mergeSrs(a.srs, b.srs),
  };
}
