import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideCircleCheck, LucideCircleX } from '@lucide/angular';
import { ContentService } from '../../core/content/content.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { FocusChrome } from '../../core/layout/focus-chrome';
import { exercisePrompt } from '../../core/learning/exercise-text';
import { gradeExercise } from '../../core/learning/grading';
import { SKILL_LABEL, flattenTest, formatClock } from '../../core/learning/mock-test';
import { ProgressStore } from '../../core/learning/progress.store';
import { Answer, Exercise } from '../../core/models/learning/exercise.model';
import { MockTest } from '../../core/models/learning/mock-test.model';
import { Badge } from '../../shared/ui/badge/badge';
import { Button } from '../../shared/ui/button/button';
import { BarChart, BarDatum } from '../../shared/ui/charts/bar-chart';
import { StateBlock } from '../../shared/ui/state-block/state-block';
import { contentErrorMessage } from '../learn/shared/lesson-screen';

interface WrongRow {
  exercise: Exercise;
  prompt: string;
  yourAnswer: string;
  expected: string;
}

/** Kết quả thi thử: điểm tổng, đạt/chưa đạt, phân tích THEO KỸ NĂNG bằng biểu đồ, và xem lại câu sai. */
@Component({
  selector: 'app-mock-result',
  imports: [RouterLink, Button, Badge, BarChart, StateBlock, LucideCircleCheck, LucideCircleX],
  templateUrl: './mock-result.html',
})
export class MockResult {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressStore);
  private readonly chrome = inject(FocusChrome);
  protected readonly i18n = inject(I18nService);

  private readonly route = inject(ActivatedRoute).snapshot;
  protected readonly testId = this.route.paramMap.get('id') ?? '';
  private readonly attemptId = this.route.queryParamMap.get('attempt');
  protected readonly auto = this.route.queryParamMap.get('auto') === '1';

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly test = signal<MockTest | null>(null);

  protected readonly attempt = computed(
    () => this.progress.mockAttempts().find((a) => a.id === this.attemptId) ?? null,
  );
  protected readonly time = computed(() => formatClock((this.attempt()?.usedSec ?? 0) * 1000));

  protected readonly bars = computed<BarDatum[]>(() =>
    (this.attempt()?.bySkill ?? []).map((s) => ({
      key: s.skill,
      label: this.i18n.t(SKILL_LABEL[s.skill]),
      value: s.percent,
      max: 100,
      valueText: `${s.percent}%`,
      detail: this.i18n.t('mock.result.detail', { earned: s.earned, max: s.max }),
    })),
  );

  protected readonly wrong = computed<WrongRow[]>(() => {
    const attempt = this.attempt();
    const test = this.test();
    if (!attempt || !test) return [];
    return flattenTest(test)
      .exercises.map((exercise, i) => ({ exercise, answer: attempt.answers[i] ?? null }))
      .filter(({ exercise, answer }) => !answer || !gradeExercise(exercise, answer).correct)
      .map(({ exercise, answer }) => ({
        exercise,
        prompt: exercisePrompt(exercise),
        yourAnswer: this.answerText(exercise, answer),
        expected: gradeExercise(exercise, answer ?? { k: 'text', v: '' }).expected,
      }));
  });

  constructor() {
    this.chrome.configure({ closeTo: '/mock-tests', title: this.i18n.t('mock.result.title') });
    this.chrome.progress.set(1);
    this.content.mockTest(this.testId).subscribe({
      next: (test) => {
        this.test.set(test);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(contentErrorMessage(err, this.i18n));
        this.loading.set(false);
      },
    });
  }

  private answerText(exercise: Exercise, answer: Answer | null): string {
    if (!answer) return this.i18n.t('mock.result.blank');
    switch (answer.k) {
      case 'choice':
        return (
          (exercise.type === 'mc' || exercise.type === 'listen'
            ? exercise.options.find((o) => o.id === answer.id)?.text
            : '') ?? ''
        );
      case 'text':
        return answer.v;
      case 'order':
        return answer.tokens.join('');
      case 'pairs':
        return answer.pairs.join(' · ');
      case 'bool':
        return this.i18n.t(answer.v ? 'ex.tf.true' : 'ex.tf.false');
    }
  }
}
