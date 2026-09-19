import { Component, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ContentService } from '../../core/content/content.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { FocusChrome } from '../../core/layout/focus-chrome';
import { ProgressStore } from '../../core/learning/progress.store';
import { Lesson } from '../../core/models/learning/content.model';
import { Button } from '../../shared/ui/button/button';
import { StateBlock } from '../../shared/ui/state-block/state-block';
import { contentErrorMessage } from '../learn/shared/lesson-screen';
import { WritingPad } from './writing-pad';

/** Luyện viết các chữ của bài lần lượt từng chữ; xong chữ cuối thì đánh dấu hoàn thành. */
@Component({
  selector: 'app-writing-screen',
  imports: [WritingPad, StateBlock, Button],
  templateUrl: './writing-screen.html',
})
export class WritingScreen {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressStore);
  private readonly chrome = inject(FocusChrome);
  private readonly router = inject(Router);
  protected readonly i18n = inject(I18nService);
  protected readonly lessonId = inject(ActivatedRoute).snapshot.paramMap.get('lessonId') ?? '';

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly lesson = signal<Lesson | null>(null);
  protected readonly index = signal(0);
  /** Chữ (theo chỉ số) đã viết xong ít nhất một lần. */
  protected readonly finishedChars = signal<ReadonlySet<number>>(new Set());
  protected readonly lastMistakes = signal(0);

  protected readonly block = computed(() => {
    const block = this.lesson()?.blocks.find((b) => b.type === 'writing');
    return block?.type === 'writing' ? block : null;
  });
  protected readonly chars = computed(() => this.block()?.chars ?? []);
  /** Danh sách 1 phần tử để `@for ... track` tạo lại khung viết cho mỗi chữ. */
  protected readonly currentList = computed(() => {
    const char = this.chars()[this.index()];
    return char ? [char] : [];
  });
  protected readonly isLast = computed(() => this.index() >= this.chars().length - 1);
  protected readonly canAdvance = computed(() => this.finishedChars().has(this.index()));

  constructor() {
    this.chrome.configure({ closeTo: `/learn/${this.lessonId}` });
    effect(() => {
      const total = this.chars().length;
      this.chrome.progress.set(
        total === 0 ? 0 : (this.index() + (this.canAdvance() ? 1 : 0)) / total,
      );
      this.chrome.trailing.set(
        total === 0 ? '' : this.i18n.t('writing.charOf', { n: this.index() + 1, total }),
      );
    });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.content.lesson(this.lessonId).subscribe({
      next: (lesson) => {
        this.lesson.set(lesson);
        this.chrome.configure({
          title: `${this.i18n.loc(lesson.title)} · ${this.i18n.t('block.writing')}`,
        });
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(contentErrorMessage(err, this.i18n));
        this.loading.set(false);
      },
    });
  }

  protected onCompleted(mistakes: number): void {
    this.lastMistakes.set(mistakes);
    this.finishedChars.update((set) => new Set(set).add(this.index()));
  }

  protected next(): void {
    if (!this.isLast()) {
      this.index.update((i) => i + 1);
      return;
    }
    const block = this.block();
    if (block) this.progress.markBlockDone(this.lessonId, block.id);
    void this.router.navigate(['/learn', this.lessonId]);
  }
}
