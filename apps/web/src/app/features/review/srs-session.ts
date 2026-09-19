import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ContentService } from '../../core/content/content.service';
import { I18nKey } from '../../core/i18n/dict.vi';
import { I18nService } from '../../core/i18n/i18n.service';
import { FocusChrome } from '../../core/layout/focus-chrome';
import { intervalUnit, pickNext } from '../../core/learning/srs/srs-queue';
import { RATINGS, Rating, SessionScope } from '../../core/learning/srs/srs.model';
import { previewIntervals } from '../../core/learning/srs/srs.scheduler';
import { SrsStore } from '../../core/learning/srs/srs.store';
import { Word } from '../../core/models/learning/content.model';
import { Button } from '../../shared/ui/button/button';
import { AudioButton } from '../../shared/ui/learning/audio-button';
import { HanziText } from '../../shared/ui/learning/hanzi-text';
import { TonePinyin } from '../../shared/ui/learning/tone-pinyin';
import { StateBlock } from '../../shared/ui/state-block/state-block';
import { contentErrorMessage } from '../learn/shared/lesson-screen';

const UNIT_KEY: Record<'min' | 'hour' | 'day' | 'month', I18nKey> = {
  min: 'review.interval.min',
  hour: 'review.interval.hour',
  day: 'review.interval.day',
  month: 'review.interval.month',
};
const RATING_KEY: Record<Rating, I18nKey> = {
  again: 'review.rate.again',
  hard: 'review.rate.hard',
  good: 'review.rate.good',
  easy: 'review.rate.easy',
};
// Bảng tra tĩnh cho Tailwind. Mỗi mức có màu + nhãn chữ riêng (không chỉ dựa vào màu).
const RATING_CLASS: Record<Rating, string> = {
  again: 'border-danger-line bg-danger-soft text-danger',
  hard: 'border-warn-line bg-warn-soft text-warn',
  good: 'border-ok-line bg-ok-soft text-ok',
  easy: 'border-info-line bg-info-soft text-info',
};

/**
 * Phiên ôn tập tối giản: MỘT thẻ full màn hình, không yếu tố gây xao nhãng. Sau khi lật thẻ có 4 mức
 * đánh giá kiểu Anki (Quên / Khó / Được / Dễ) kèm khoảng lặp kế tiếp. Chỉ hiện số thẻ CÒN LẠI của phiên,
 * không hiện tổng kho từ để khỏi choáng ngợp. Phím tắt: Space lật thẻ, 1–4 đánh giá.
 */
@Component({
  selector: 'app-srs-session',
  imports: [Button, HanziText, TonePinyin, AudioButton, StateBlock, RouterLink],
  templateUrl: './srs-session.html',
  host: { '(window:keydown)': 'onKey($event)' },
})
export class SrsSession {
  private readonly srs = inject(SrsStore);
  private readonly content = inject(ContentService);
  private readonly chrome = inject(FocusChrome);
  protected readonly i18n = inject(I18nService);

  protected readonly scope: SessionScope = this.readScope(
    inject(ActivatedRoute).snapshot.queryParamMap.get('filter'),
  );
  protected readonly ratings = RATINGS;
  protected readonly ratingClass = RATING_CLASS;

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly words = signal<ReadonlyMap<string, Word>>(new Map());
  protected readonly currentId = signal<string | null>(null);
  protected readonly flipped = signal(false);
  protected readonly remaining = signal(0);
  protected readonly stats = signal({ reviewed: 0, again: 0 });

  private initial: string[] = [];
  private readonly ratedIds = new Set<string>();

  protected readonly word = computed(() => {
    const id = this.currentId();
    return id ? (this.words().get(id) ?? null) : null;
  });
  protected readonly card = computed(() => {
    const id = this.currentId();
    return id ? this.srs.card(id) : null;
  });
  protected readonly finished = computed(
    () => !this.loading() && !this.error() && this.currentId() === null,
  );
  /** Khoảng lặp kế tiếp của từng mức, hiện dưới nút đánh giá. */
  protected readonly previews = computed(() => {
    const card = this.card();
    if (!card) return null;
    const deltas = previewIntervals(card, 0, this.srs.config); // chỉ cần độ chênh nên `now` cố định
    return Object.fromEntries(RATINGS.map((r) => [r, this.intervalText(deltas[r])])) as Record<
      Rating,
      string
    >;
  });

  constructor() {
    this.chrome.configure({ title: this.i18n.t('review.title'), closeTo: '/review' });
    this.start();
  }

  protected start(): void {
    this.loading.set(true);
    this.error.set(null);
    this.initial = this.srs.queue(this.scope);
    this.ratedIds.clear();
    this.stats.set({ reviewed: 0, again: 0 });

    if (this.initial.length === 0) {
      this.loading.set(false);
      this.advance(null);
      return;
    }
    this.content.words(this.initial).subscribe({
      next: (words) => {
        this.words.set(new Map(words.map((w) => [w.id, w])));
        this.loading.set(false);
        this.advance(null);
      },
      error: (err) => {
        this.error.set(contentErrorMessage(err, this.i18n));
        this.loading.set(false);
      },
    });
  }

  protected reveal(): void {
    if (this.word()) this.flipped.set(true);
  }

  protected rate(rating: Rating): void {
    const id = this.currentId();
    if (!id || !this.flipped()) return;
    this.srs.rate(id, rating);
    this.ratedIds.add(id);
    this.stats.update((s) => ({
      reviewed: s.reviewed + 1,
      again: s.again + (rating === 'again' ? 1 : 0),
    }));
    this.advance(id);
  }

  protected onKey(event: KeyboardEvent): void {
    if (this.loading() || this.finished() || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!this.flipped()) {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        this.reveal();
      }
      return;
    }
    const rating = RATINGS[Number(event.key) - 1];
    if (rating) this.rate(rating);
  }

  protected ratingLabel(rating: Rating): I18nKey {
    return RATING_KEY[rating];
  }

  /** Dựng lại hàng đợi và chọn thẻ kế tiếp. */
  private advance(justRated: string | null): void {
    // "Từ hay quên" là ảnh chụp cố định của phiên (thẻ vẫn là leech sau khi ôn); các phiên khác dựng lại theo lịch
    // để thẻ vừa bấm "Quên"/"Khó" (hẹn 1–10 phút) quay lại trong phiên.
    const scheduled =
      this.scope === 'leeches'
        ? this.initial.filter((id) => !this.ratedIds.has(id))
        : this.srs.queue(this.scope);
    // Bỏ thẻ mà nội dung từ không còn (vd bài bị gỡ) để phiên không kẹt ở màn trắng.
    const queue = scheduled.filter((id) => this.words().has(id));
    this.remaining.set(queue.length);
    this.currentId.set(pickNext(queue, justRated));
    this.flipped.set(false);

    const { reviewed } = this.stats();
    this.chrome.progress.set(
      reviewed + queue.length === 0 ? 1 : reviewed / (reviewed + queue.length),
    );
    this.chrome.trailing.set(
      queue.length > 0 ? this.i18n.t('review.remaining', { n: queue.length }) : '',
    );
  }

  private intervalText(ms: number): string {
    const { unit, n } = intervalUnit(ms);
    return this.i18n.t(UNIT_KEY[unit], { n });
  }

  private readScope(filter: string | null): SessionScope {
    return filter === 'new' || filter === 'leeches' ? filter : 'due';
  }
}
