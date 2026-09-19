import { Component, computed, signal } from '@angular/core';
import { LucideEye, LucideEyeOff } from '@lucide/angular';
import { Lesson, Word } from '../../../core/models/learning/content.model';
import { Button } from '../../../shared/ui/button/button';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { BlockFooter } from '../shared/block-footer';
import { LessonHeader } from '../shared/lesson-header';
import { LessonScreen, contentErrorMessage } from '../shared/lesson-screen';
import { VocabCard } from './vocab-card';

/** Màn Từ vựng của một bài: lưới thẻ từ, nút "Hiện/Ẩn tất cả nghĩa" để tự kiểm tra trí nhớ. */
@Component({
  selector: 'app-vocabulary',
  imports: [LessonHeader, BlockFooter, StateBlock, VocabCard, Button, LucideEye, LucideEyeOff],
  templateUrl: './vocabulary.html',
})
export class Vocabulary extends LessonScreen<'vocabulary'> {
  protected readonly blockType = 'vocabulary' as const;

  protected readonly words = signal<Word[]>([]);
  protected readonly revealed = signal<ReadonlySet<string>>(new Set());
  protected readonly block = computed(() => this.blockOf(this.lesson()));
  protected readonly allRevealed = computed(
    () => this.words().length > 0 && this.revealed().size === this.words().length,
  );

  constructor() {
    super();
    this.load();
  }

  protected override onLoaded(lesson: Lesson): void {
    const block = this.blockOf(lesson);
    if (!block) return;
    this.loading.set(true);
    this.content.words(block.wordIds).subscribe({
      next: (words) => {
        this.words.set(words);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(contentErrorMessage(err, this.i18n));
        this.loading.set(false);
      },
    });
  }

  protected toggleWord(id: string): void {
    this.revealed.update((set) => {
      const next = new Set(set);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  protected toggleAll(): void {
    this.revealed.set(this.allRevealed() ? new Set() : new Set(this.words().map((w) => w.id)));
  }
}
