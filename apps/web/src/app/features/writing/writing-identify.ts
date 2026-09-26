import { Component, computed, inject, input, output, signal } from '@angular/core';
import { LucideCheck, LucideX } from '@lucide/angular';
import { I18nService } from '../../core/i18n/i18n.service';
import { IdentifyQuestion } from '../../core/learning/writing-identify';
import { HanziText } from '../../shared/ui/learning/hanzi-text';
import { TonePinyin } from '../../shared/ui/learning/tone-pinyin';

type OptionState = 'idle' | 'wrong' | 'correct' | 'dim';

const OPTION_CLASS: Record<OptionState, string> = {
  idle: 'border-line bg-surface hover:border-brand',
  wrong: 'border-danger bg-danger-soft',
  correct: 'border-ok bg-ok-soft',
  dim: 'border-line bg-surface opacity-60',
};

/**
 * Chế độ `identify` của luyện viết: nhận diện chữ Hán từ pinyin + nghĩa (không viết). Chọn sai thì đánh dấu và cho
 * chọn lại (mỗi lần sai tính một lỗi); chọn đúng thì khoá và báo hoàn thành kèm số lỗi.
 */
@Component({
  selector: 'app-writing-identify',
  imports: [HanziText, TonePinyin, LucideCheck, LucideX],
  template: `
    @let q = question();
    <div class="mx-auto w-full max-w-sm space-y-4 text-center">
      <p class="text-sm text-fg-muted">{{ i18n.t('writing.identify.prompt') }}</p>
      <div class="rounded-2xl border border-line bg-surface p-5">
        <p class="text-2xl font-semibold text-fg"><app-tone-pinyin [pinyin]="q.pinyin" /></p>
        <p class="mt-1 text-fg-muted">{{ i18n.loc(q.meaning) }}</p>
      </div>

      <div class="grid grid-cols-2 gap-3" role="group" [attr.aria-label]="i18n.t('ex.choose')">
        @for (option of q.options; track option) {
          @let state = stateOf(option);
          <button
            type="button"
            [disabled]="done()"
            (click)="choose(option)"
            class="flex min-h-20 items-center justify-center gap-2 rounded-xl border-2 text-fg transition-colors disabled:cursor-default"
            [class]="optionClass[state]"
            [attr.aria-label]="option"
          >
            <app-hanzi [text]="option" size="xl" />
            @if (state === 'correct') {
              <svg lucideCheck [size]="20" class="text-ok" aria-hidden="true"></svg>
            } @else if (state === 'wrong') {
              <svg lucideX [size]="20" class="text-danger" aria-hidden="true"></svg>
            }
          </button>
        }
      </div>

      <p class="min-h-6 text-sm text-fg-muted" role="status" aria-live="polite">{{ message() }}</p>
    </div>
  `,
  host: { class: 'block' },
})
export class WritingIdentify {
  protected readonly i18n = inject(I18nService);

  readonly question = input.required<IdentifyQuestion>();
  /** Phát ra số lần chọn sai khi chọn đúng. */
  readonly completed = output<number>();

  protected readonly optionClass = OPTION_CLASS;
  private readonly wrongPicks = signal<ReadonlySet<string>>(new Set());
  protected readonly done = signal(false);
  protected readonly message = computed(() => {
    if (this.done()) return this.i18n.t('writing.identify.right');
    return this.wrongPicks().size > 0 ? this.i18n.t('writing.identify.retry') : '';
  });

  protected stateOf(option: string): OptionState {
    if (this.done()) return option === this.question().char ? 'correct' : 'dim';
    return this.wrongPicks().has(option) ? 'wrong' : 'idle';
  }

  protected choose(option: string): void {
    if (this.done()) return;
    if (option === this.question().char) {
      this.done.set(true);
      this.completed.emit(this.wrongPicks().size);
    } else {
      this.wrongPicks.update((set) => new Set(set).add(option));
    }
  }
}
