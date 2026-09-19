import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ContentService } from '../../core/content/content.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { FocusChrome } from '../../core/layout/focus-chrome';
import { exercisePrompt } from '../../core/learning/exercise-text';
import { ProgressStore } from '../../core/learning/progress.store';
import { Lesson } from '../../core/models/learning/content.model';
import { Button } from '../../shared/ui/button/button';
import { StateBlock } from '../../shared/ui/state-block/state-block';
import { contentErrorMessage } from '../learn/shared/lesson-screen';
import { ExercisePlayer, PlayerOutcome } from './exercise-player';

/** Bài tập tổng hợp của một bài: chạy bộ phát bài tập rồi tổng kết + xem lại câu sai. */
@Component({
  selector: 'app-practice-screen',
  imports: [ExercisePlayer, StateBlock, Button, RouterLink],
  templateUrl: './practice-screen.html',
})
export class PracticeScreen {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressStore);
  private readonly chrome = inject(FocusChrome);
  protected readonly i18n = inject(I18nService);
  protected readonly lessonId = inject(ActivatedRoute).snapshot.paramMap.get('lessonId') ?? '';

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly lesson = signal<Lesson | null>(null);
  protected readonly outcome = signal<PlayerOutcome | null>(null);
  /** Tăng mỗi lần làm lại để tạo mới bộ phát bài tập. */
  protected readonly attempt = signal(0);

  protected readonly block = computed(() => {
    const block = this.lesson()?.blocks.find((b) => b.type === 'exercises');
    return block?.type === 'exercises' ? block : null;
  });
  protected readonly attempts = computed(() => [this.attempt()]);

  protected readonly summary = computed(() => {
    const outcome = this.outcome();
    if (!outcome) return null;
    const correct = outcome.results.filter((r) => r.correct).length;
    const total = outcome.results.length;
    const wrong = outcome.exercises
      .map((exercise, i) => ({
        exercise,
        result: outcome.results[i],
        prompt: exercisePrompt(exercise),
      }))
      .filter((row) => !row.result.correct);
    return {
      correct,
      total,
      percent: total === 0 ? 0 : Math.round((correct / total) * 100),
      wrong,
    };
  });

  constructor() {
    this.chrome.configure({ closeTo: `/learn/${this.lessonId}` });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.content.lesson(this.lessonId).subscribe({
      next: (lesson) => {
        this.lesson.set(lesson);
        this.chrome.configure({
          title: `${this.i18n.loc(lesson.title)} · ${this.i18n.t('block.exercises')}`,
        });
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(contentErrorMessage(err, this.i18n));
        this.loading.set(false);
      },
    });
  }

  protected onFinished(outcome: PlayerOutcome): void {
    const total = outcome.results.length;
    const correct = outcome.results.filter((r) => r.correct).length;
    this.progress.recordActivity('exercises', total);
    this.progress.recordActivity('correct', correct);
    const block = this.block();
    if (block) this.progress.markBlockDone(this.lessonId, block.id);
    this.chrome.progress.set(1);
    this.chrome.trailing.set('');
    this.outcome.set(outcome);
  }

  protected retry(): void {
    this.outcome.set(null);
    this.attempt.update((n) => n + 1);
  }
}
