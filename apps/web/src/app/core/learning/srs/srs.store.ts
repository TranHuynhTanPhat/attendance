import { Injectable, computed, inject } from '@angular/core';
import { LearnerSettingsStore } from '../../settings/learner-settings.store';
import { UserScopedStore } from '../../storage/user-scoped-store';
import { CLOCK } from '../../utils/clock';
import { dayKey } from '../../utils/date.util';
import { ProgressStore } from '../progress.store';
import { DeckCounts, buildQueue, deckCounts } from './srs-queue';
import { DEFAULT_SRS_CONFIG, Rating, SessionScope, SrsCard } from './srs.model';
import { isLeech, newCard, schedule } from './srs.scheduler';

export interface SrsState {
  /** wordId → thẻ. */
  cards: Record<string, SrsCard>;
}

/**
 * Bộ thẻ ôn tập của người học (theo tài khoản, lưu localStorage tới khi có backend). Thẻ được thêm khi
 * người học hoàn thành phần Từ vựng của một bài; thẻ mới được "giới thiệu" tối đa `dailyNew` mỗi ngày.
 */
@Injectable({ providedIn: 'root' })
export class SrsStore extends UserScopedStore<SrsState> {
  private readonly clock = inject(CLOCK);
  private readonly progress = inject(ProgressStore);
  private readonly learner = inject(LearnerSettingsStore);
  readonly config = DEFAULT_SRS_CONFIG;

  readonly cards = computed(() => Object.values(this.state().cards));
  /** Số từ đã học (đã đánh giá ít nhất một lần). */
  readonly wordsLearned = computed(() => this.cards().filter((c) => c.state !== 'new').length);
  /** Từ hay quên: quên từ 3 lần trở lên, nhiều nhất trước. */
  readonly leeches = computed(() =>
    this.cards()
      .filter((c) => isLeech(c, this.config))
      .sort((a, b) => b.lapses - a.lapses),
  );
  constructor() {
    super('srs', () => ({ cards: {} }));
  }

  // `newBudget()`/`counts()`/`queue()` là PHƯƠNG THỨC chứ không phải `computed`: chúng phụ thuộc giờ hiện tại
  // (`clock()` không phải signal) nên computed sẽ giữ giá trị cũ — thẻ vừa đến hạn không hiện, ngân sách
  // thẻ mới không reset khi qua nửa đêm. Gọi trong template/effect vẫn phản ứng với các signal bên trong.

  /** Số thẻ mới còn được học trong ngày hôm nay. */
  newBudget(): number {
    const used = this.progress.daily()[dayKey(this.clock())]?.newCards ?? 0;
    return Math.max(0, this.learner.dailyNew() - used);
  }

  counts(): DeckCounts {
    return deckCounts(this.cards(), this.clock(), this.newBudget(), this.config);
  }

  card(wordId: string): SrsCard | null {
    return this.state().cards[wordId] ?? null;
  }

  /** Thêm từ vào bộ thẻ (thẻ mới); từ đã có thì giữ nguyên lịch. */
  addWords(wordIds: readonly string[]): void {
    const now = this.clock();
    this.state.update((s) => {
      const missing = wordIds.filter((id) => !s.cards[id]);
      if (missing.length === 0) return s;
      const cards = { ...s.cards };
      for (const id of missing) cards[id] = newCard(id, now, this.config);
      return { ...s, cards };
    });
  }

  /** Ghi nhận một lần đánh giá: xếp lịch lại thẻ và tính vào hoạt động của ngày. */
  rate(wordId: string, rating: Rating): SrsCard | null {
    const current = this.card(wordId);
    if (!current) return null;
    const next = schedule(current, rating, this.clock(), this.config);
    this.state.update((s) => ({ ...s, cards: { ...s.cards, [wordId]: next } }));
    this.progress.recordActivity('reviews');
    if (current.state === 'new') this.progress.recordActivity('newCards');
    return next;
  }

  queue(scope: SessionScope): string[] {
    return buildQueue(this.cards(), scope, this.clock(), this.newBudget(), this.config);
  }
}
