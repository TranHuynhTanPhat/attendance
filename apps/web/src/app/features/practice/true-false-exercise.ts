import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { LucideCheck, LucideX } from '@lucide/angular';
import { I18nService } from '../../core/i18n/i18n.service';
import { Answer, GradeResult, TrueFalseExercise } from '../../core/models/learning/exercise.model';
import { MixedText } from '../../shared/ui/learning/mixed-text';

type ChoiceState = 'idle' | 'selected' | 'correct' | 'wrong' | 'dim';

const CHOICE_CLASS: Record<ChoiceState, string> = {
  idle: 'border-line bg-surface hover:border-brand',
  selected: 'border-brand bg-brand-soft',
  correct: 'border-ok bg-ok-soft',
  wrong: 'border-danger bg-danger-soft',
  dim: 'border-line bg-surface opacity-60',
};

/** Đúng/sai: một mệnh đề và hai nút to. Chấm ngay khi chọn (như trắc nghiệm). */
@Component({
  selector: 'app-true-false-exercise',
  imports: [MixedText, LucideCheck, LucideX],
  template: `
    <p class="text-sm text-fg-muted">{{ i18n.t('ex.tf.prompt') }}</p>
    <p class="mt-2 text-lg font-medium text-fg"><app-mixed-text [text]="exercise().statement" /></p>

    <div
      class="mt-4 grid grid-cols-2 gap-3"
      role="radiogroup"
      [attr.aria-label]="i18n.t('ex.tf.prompt')"
    >
      @for (option of options; track option.value) {
        @let state = stateOf(option.value);
        <button
          type="button"
          role="radio"
          [attr.aria-checked]="selected() === option.value"
          [disabled]="locked()"
          (click)="choose(option.value)"
          class="flex min-h-14 items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-lg font-medium text-fg transition-colors disabled:cursor-default"
          [class]="choiceClass[state]"
        >
          {{ i18n.t(option.label) }}
          @if (state === 'correct') {
            <svg lucideCheck [size]="22" class="text-ok" aria-hidden="true"></svg>
          } @else if (state === 'wrong') {
            <svg lucideX [size]="22" class="text-danger" aria-hidden="true"></svg>
          }
        </button>
      }
    </div>
  `,
  host: { class: 'block' },
})
export class TrueFalseExerciseView implements OnInit {
  protected readonly i18n = inject(I18nService);

  readonly exercise = input.required<TrueFalseExercise>();
  readonly locked = input(false);
  readonly result = input<GradeResult | null>(null);
  readonly initial = input<Answer | null>(null);
  readonly answerChange = output<Answer | null>();

  protected readonly selected = signal<boolean | null>(null);
  protected readonly choiceClass = CHOICE_CLASS;
  protected readonly options = [
    { value: true, label: 'ex.tf.true' as const },
    { value: false, label: 'ex.tf.false' as const },
  ];

  ngOnInit(): void {
    const saved = this.initial();
    if (saved?.k === 'bool') this.selected.set(saved.v);
  }

  protected stateOf(value: boolean): ChoiceState {
    if (this.locked() && this.result()) {
      if (value === this.exercise().answer) return 'correct';
      return value === this.selected() ? 'wrong' : 'dim';
    }
    return this.selected() === value ? 'selected' : 'idle';
  }

  protected choose(value: boolean): void {
    if (this.locked()) return;
    this.selected.set(value);
    this.answerChange.emit({ k: 'bool', v: value });
  }
}
