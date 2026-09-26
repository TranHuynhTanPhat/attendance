import { Component, computed, signal } from '@angular/core';
import { LucideChevronLeft, LucideChevronRight, LucideRotateCcw } from '@lucide/angular';
import { buildVocabRecallQuestions, VocabRecallQuestion } from '../../../core/learning/vocab-quiz';
import { Lesson, Word } from '../../../core/models/learning/content.model';
import { Button } from '../../../shared/ui/button/button';
import { ProgressBar } from '../../../shared/ui/progress-bar/progress-bar';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { BlockFooter } from '../shared/block-footer';
import { LessonHeader } from '../shared/lesson-header';
import { LessonScreen, contentErrorMessage } from '../shared/lesson-screen';
import { VocabCard } from './vocab-card';
import { VocabRecallCard } from './vocab-recall-card';

type Stage = 'learn' | 'recall';

/**
 * Màn Từ vựng: hai giai đoạn liền mạch — **Học** (từng từ một, nghĩa hiện sẵn, điều hướng trước/sau)
 * rồi **Nhớ lại** (trắc nghiệm "Nghĩa là gì?" từng từ, phải bấm "Kiểm tra" mới chấm). Hoàn thành khối
 * chỉ tính khi đã đi hết cả hai giai đoạn (nút hoàn thành ở `BlockFooter` chỉ hiện sau khi Nhớ lại xong).
 */
@Component({
  selector: 'app-vocabulary',
  imports: [
    LessonHeader,
    BlockFooter,
    StateBlock,
    VocabCard,
    VocabRecallCard,
    ProgressBar,
    Button,
    LucideChevronLeft,
    LucideChevronRight,
    LucideRotateCcw,
  ],
  templateUrl: './vocabulary.html',
})
export class Vocabulary extends LessonScreen<'vocabulary'> {
  protected readonly blockType = 'vocabulary' as const;

  protected readonly words = signal<Word[]>([]);
  protected readonly block = computed(() => this.blockOf(this.lesson()));

  protected readonly stage = signal<Stage>('learn');

  // --- Học: một từ một lúc ---
  protected readonly learnIndex = signal(0);
  protected readonly currentWord = computed(() => this.words()[this.learnIndex()] ?? null);
  protected readonly isLastWord = computed(() => this.learnIndex() >= this.words().length - 1);
  protected readonly learnProgress = computed(() => {
    const total = this.words().length;
    return total === 0 ? 0 : Math.round(((this.learnIndex() + 1) / total) * 100);
  });

  // --- Nhớ lại: trắc nghiệm nghĩa, dựng lại mỗi khi vào giai đoạn (kể cả làm lại) ---
  protected readonly recallQuestions = signal<VocabRecallQuestion[]>([]);
  protected readonly recallIndex = signal(0);
  protected readonly recallSelected = signal<string | null>(null);
  protected readonly recallChecked = signal(false);
  protected readonly recallResults = signal<boolean[]>([]);
  protected readonly currentQuestion = computed(
    () => this.recallQuestions()[this.recallIndex()] ?? null,
  );
  protected readonly recallFinished = computed(
    () => this.recallQuestions().length > 0 && this.recallIndex() >= this.recallQuestions().length,
  );
  protected readonly recallProgress = computed(() => {
    const total = this.recallQuestions().length;
    if (total === 0) return 0;
    return Math.round((Math.min(this.recallIndex() + 1, total) / total) * 100);
  });
  protected readonly recallScore = computed(() => this.recallResults().filter(Boolean).length);

  constructor() {
    super();
    this.load();
  }

  protected override onLoaded(lesson: Lesson): void {
    const block = this.blockOf(lesson);
    if (!block) return;
    this.stage.set('learn');
    this.learnIndex.set(0);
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

  protected prevWord(): void {
    this.learnIndex.update((i) => Math.max(0, i - 1));
  }

  protected nextWord(): void {
    if (!this.isLastWord()) {
      this.learnIndex.update((i) => i + 1);
      return;
    }
    this.startRecall();
  }

  protected startRecall(): void {
    this.recallQuestions.set(buildVocabRecallQuestions(this.words()));
    this.recallIndex.set(0);
    this.recallSelected.set(null);
    this.recallChecked.set(false);
    this.recallResults.set([]);
    this.stage.set('recall');
  }

  protected selectRecall(id: string): void {
    this.recallSelected.set(id);
  }

  protected checkRecall(): void {
    const question = this.currentQuestion();
    const selected = this.recallSelected();
    if (!question || !selected) return;
    this.recallChecked.set(true);
    this.recallResults.update((r) => [...r, selected === question.correctId]);
  }

  protected nextRecall(): void {
    this.recallSelected.set(null);
    this.recallChecked.set(false);
    this.recallIndex.update((i) => i + 1);
    if (this.recallFinished()) {
      this.progress.recordActivity('exercises', this.recallQuestions().length);
      this.progress.recordActivity('correct', this.recallScore());
    }
  }

  protected retryRecall(): void {
    this.startRecall();
  }
}
