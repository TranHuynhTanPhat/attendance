import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { LucideRotateCcw } from '@lucide/angular';
import { I18nService } from '../../core/i18n/i18n.service';
import { Answer, GradeResult, MatchingExercise } from '../../core/models/learning/exercise.model';
import { MixedText } from '../../shared/ui/learning/mixed-text';

interface RightOption {
  id: number;
  text: string;
}

type ItemState = 'idle' | 'active' | 'paired' | 'correct' | 'wrong';

const ITEM_CLASS: Record<ItemState, string> = {
  idle: 'border-line bg-surface hover:border-brand',
  active: 'border-brand bg-brand-soft',
  paired: 'border-line-strong bg-surface-muted',
  correct: 'border-ok bg-ok-soft',
  wrong: 'border-danger bg-danger-soft',
};

/** Fisher–Yates; cột phải luôn xáo lại mỗi lần vào câu (dữ liệu không lưu sẵn thứ tự xáo). */
function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Nối cặp: chạm một mục ở cột trái rồi chạm ý ở cột phải để nối; chạm mục đã nối để gỡ. Chỉ có câu trả lời khi
 * đã nối HẾT các mục (giống sắp xếp câu). Dùng được bằng chạm, chuột và bàn phím (mọi mục là nút).
 */
@Component({
  selector: 'app-matching-exercise',
  imports: [MixedText, LucideRotateCcw],
  template: `
    <p class="text-sm text-fg-muted">{{ i18n.t('ex.match.prompt') }}</p>

    <div class="mt-3 grid grid-cols-2 gap-3">
      <ul class="space-y-2" [attr.aria-label]="i18n.t('ex.match.left')">
        @for (pair of exercise().pairs; track $index; let i = $index) {
          <li>
            <button
              type="button"
              [disabled]="locked()"
              [attr.aria-pressed]="active() === i"
              (click)="selectLeft(i)"
              class="flex min-h-14 w-full flex-col items-start justify-center rounded-xl border-2 px-3 py-2 text-left text-fg transition-colors disabled:cursor-default"
              [class]="itemClass[leftState(i)]"
            >
              <span class="text-lg"><app-mixed-text [text]="pair.left" /></span>
              @if (pairedText(i); as other) {
                <span class="text-sm text-fg-muted">
                  {{ i18n.t('ex.match.pairedWith', { other }) }}
                </span>
              }
            </button>
          </li>
        }
      </ul>

      <ul class="space-y-2" [attr.aria-label]="i18n.t('ex.match.right')">
        @for (option of options(); track option.id) {
          <li>
            <button
              type="button"
              [disabled]="locked()"
              (click)="pickRight(option)"
              class="flex min-h-14 w-full items-center rounded-xl border-2 px-3 py-2 text-left text-lg text-fg transition-colors disabled:cursor-default"
              [class]="itemClass[rightState(option)]"
            >
              <app-mixed-text [text]="option.text" />
            </button>
          </li>
        }
      </ul>
    </div>

    @if (!locked() && matchedCount() > 0) {
      <button
        type="button"
        (click)="reset()"
        class="mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-fg-muted transition-colors hover:bg-surface-muted"
      >
        <svg lucideRotateCcw [size]="14"></svg>
        {{ i18n.t('ex.match.reset') }}
      </button>
    }
  `,
  host: { class: 'block' },
})
export class MatchingExerciseView implements OnInit {
  protected readonly i18n = inject(I18nService);

  readonly exercise = input.required<MatchingExercise>();
  readonly locked = input(false);
  readonly result = input<GradeResult | null>(null);
  readonly initial = input<Answer | null>(null);
  readonly answerChange = output<Answer | null>();

  protected readonly options = signal<RightOption[]>([]);
  /** `matched()[i]` = id mục cột phải đã nối với mục trái thứ i (null = chưa nối). */
  protected readonly matched = signal<(number | null)[]>([]);
  protected readonly active = signal<number | null>(null);
  protected readonly itemClass = ITEM_CLASS;
  protected readonly matchedCount = computed(() => this.matched().filter((m) => m !== null).length);

  ngOnInit(): void {
    const pairs = this.exercise().pairs;
    this.options.set(shuffled(pairs.map((p, id) => ({ id, text: p.right }))));
    this.matched.set(pairs.map(() => null));
    const saved = this.initial();
    if (saved?.k === 'pairs') {
      const used = new Set<number>();
      this.matched.set(
        pairs.map((_, i) => {
          const option = this.options().find((o) => o.text === saved.pairs[i] && !used.has(o.id));
          if (option) used.add(option.id);
          return option?.id ?? null;
        }),
      );
    }
    this.active.set(this.nextFree(-1));
  }

  protected pairedText(i: number): string {
    const id = this.matched()[i];
    return id === null || id === undefined
      ? ''
      : (this.options().find((o) => o.id === id)?.text ?? '');
  }

  protected leftState(i: number): ItemState {
    if (this.locked() && this.result()) {
      return this.pairedText(i) === this.exercise().pairs[i].right ? 'correct' : 'wrong';
    }
    if (this.active() === i) return 'active';
    return this.matched()[i] === null ? 'idle' : 'paired';
  }

  protected rightState(option: RightOption): ItemState {
    const index = this.matched().indexOf(option.id);
    if (this.locked() && this.result()) {
      if (index === -1) return 'idle';
      return this.pairedText(index) === this.exercise().pairs[index].right ? 'correct' : 'wrong';
    }
    return index === -1 ? 'idle' : 'paired';
  }

  protected selectLeft(i: number): void {
    if (this.locked()) return;
    if (this.matched()[i] !== null) this.setMatch(i, null); // chạm mục đã nối = gỡ
    this.active.set(i);
  }

  protected pickRight(option: RightOption): void {
    if (this.locked()) return;
    const owner = this.matched().indexOf(option.id);
    const target = this.active();
    if (target === null) {
      if (owner !== -1) {
        this.setMatch(owner, null); // chạm ý đã nối khi chưa chọn mục trái = gỡ và chọn lại mục đó
        this.active.set(owner);
      }
      return;
    }
    if (owner !== -1 && owner !== target) this.setMatch(owner, null);
    this.setMatch(target, option.id);
    this.active.set(this.nextFree(target));
  }

  protected reset(): void {
    if (this.locked()) return;
    this.matched.set(this.exercise().pairs.map(() => null));
    this.active.set(0);
    this.emit();
  }

  /** Mục trái chưa nối kế tiếp (vòng lại từ đầu), null nếu đã nối hết. */
  private nextFree(from: number): number | null {
    const list = this.matched();
    for (let step = 1; step <= list.length; step++) {
      const i = (from + step) % list.length;
      if (list[i] === null) return i;
    }
    return null;
  }

  private setMatch(left: number, optionId: number | null): void {
    this.matched.update((list) => list.map((m, i) => (i === left ? optionId : m)));
    this.emit();
  }

  private emit(): void {
    const list = this.matched();
    if (list.some((m) => m === null)) return this.answerChange.emit(null);
    const byId = new Map(this.options().map((o) => [o.id, o.text]));
    this.answerChange.emit({ k: 'pairs', pairs: list.map((id) => byId.get(id as number) ?? '') });
  }
}
