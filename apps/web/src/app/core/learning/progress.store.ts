import { Injectable, computed, inject } from '@angular/core';
import { MockAttempt } from '../models/learning/mock-test.model';
import { UserScopedStore } from '../storage/user-scoped-store';
import { CLOCK } from '../utils/clock';
import { dayKey } from '../utils/date.util';

/** Số hoạt động học trong một ngày; dùng cho streak, biểu đồ tiến bộ và mục tiêu ngày. */
export interface DailyStat {
  reviews: number;
  newCards: number;
  exercises: number;
  correct: number;
  blocks: number;
}

export type ActivityKind = keyof DailyStat;

export interface ProgressState {
  /** lessonId → danh sách id block đã hoàn thành. */
  blocksDone: Record<string, string[]>;
  /** dayKey 'YYYY-MM-DD' (giờ địa phương) → thống kê ngày. */
  daily: Record<string, DailyStat>;
  /** Các lượt thi thử đã nộp, mới nhất trước. */
  mockAttempts: MockAttempt[];
  /**
   * Id các bài đã luyện phát âm xong. Cố ý tách khỏi `blocksDone`: `doneCount()` được so với số block của bài
   * (phát âm không phải block), nếu gộp chung sẽ ra "6/5 phần" và bài bị tính là hoàn thành sớm.
   */
  pronounced: string[];
}

const emptyDay = (): DailyStat => ({
  reviews: 0,
  newCards: 0,
  exercises: 0,
  correct: 0,
  blocks: 0,
});

const defaults = (): ProgressState => ({
  blocksDone: {},
  daily: {},
  mockAttempts: [],
  pronounced: [],
});

/** Giữ tối đa ngần này ngày thống kê / lượt thi để localStorage không phình vô hạn. */
const MAX_DAYS = 400;
const MAX_ATTEMPTS = 50;

/** Tiến độ học theo tài khoản (lưu localStorage tới khi có backend). */
@Injectable({ providedIn: 'root' })
export class ProgressStore extends UserScopedStore<ProgressState> {
  private readonly clock = inject(CLOCK);

  readonly blocksDone = computed(() => this.state().blocksDone);
  readonly daily = computed(() => this.state().daily);
  readonly mockAttempts = computed(() => this.state().mockAttempts);
  /** Các ngày có hoạt động, tăng dần. */
  readonly activityDays = computed(() =>
    Object.entries(this.state().daily)
      .filter(([, stat]) => Object.values(stat).some((n) => n > 0))
      .map(([day]) => day)
      .sort(),
  );

  constructor() {
    super('progress', defaults);
  }

  isBlockDone(lessonId: string, blockId: string): boolean {
    return this.state().blocksDone[lessonId]?.includes(blockId) ?? false;
  }

  doneCount(lessonId: string): number {
    return this.state().blocksDone[lessonId]?.length ?? 0;
  }

  markBlockDone(lessonId: string, blockId: string): void {
    if (this.isBlockDone(lessonId, blockId)) return;
    this.state.update((s) => ({
      ...s,
      blocksDone: { ...s.blocksDone, [lessonId]: [...(s.blocksDone[lessonId] ?? []), blockId] },
    }));
    this.recordActivity('blocks');
  }

  isPronounced(lessonId: string): boolean {
    const list = this.state().pronounced;
    return Array.isArray(list) && list.includes(lessonId);
  }

  /** Đánh dấu đã luyện phát âm xong một bài; tính là một hoạt động học trong ngày (streak). */
  markPronounced(lessonId: string): void {
    if (this.isPronounced(lessonId)) return;
    this.state.update((s) => ({
      ...s,
      pronounced: [...(Array.isArray(s.pronounced) ? s.pronounced : []), lessonId],
    }));
    this.recordActivity('blocks');
  }

  addMockAttempt(attempt: MockAttempt): void {
    this.state.update((s) => ({
      ...s,
      mockAttempts: [attempt, ...s.mockAttempts].slice(0, MAX_ATTEMPTS),
    }));
  }

  /** Số block đã hoàn thành (mọi bài) — dùng cho huy hiệu. */
  totalBlocksDone(): number {
    return Object.values(this.state().blocksDone).reduce((sum, ids) => sum + ids.length, 0);
  }

  recordActivity(kind: ActivityKind, amount = 1): void {
    const today = dayKey(this.clock());
    this.state.update((s) => {
      const stat = { ...(s.daily[today] ?? emptyDay()) };
      stat[kind] += amount;
      const daily = { ...s.daily, [today]: stat };
      const days = Object.keys(daily).sort();
      for (const old of days.slice(0, Math.max(0, days.length - MAX_DAYS))) delete daily[old];
      return { ...s, daily };
    });
  }
}
