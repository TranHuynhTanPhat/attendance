import {
  Component,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { LucideKeyboard } from '@lucide/angular';
import { I18nService } from '../../core/i18n/i18n.service';
import {
  Answer,
  FillInExercise as FillIn,
  GradeResult,
} from '../../core/models/learning/exercise.model';
import { numberedToMarked } from '../../core/utils/pinyin.util';
import { HanziText } from '../../shared/ui/learning/hanzi-text';
import { TonePinyin } from '../../shared/ui/learning/tone-pinyin';

/** Nguyên âm có dấu thanh để gõ pinyin khi bàn phím thiết bị không có. */
const TONE_KEYS = [
  'ā',
  'á',
  'ǎ',
  'à',
  'ē',
  'é',
  'ě',
  'è',
  'ī',
  'í',
  'ǐ',
  'ì',
  'ō',
  'ó',
  'ǒ',
  'ò',
  'ū',
  'ú',
  'ǔ',
  'ù',
  'ǖ',
  'ǘ',
  'ǚ',
  'ǜ',
  'ü',
] as const;

/**
 * Điền từ: ô nhập nằm ngay trong câu, có gợi ý pinyin và "bàn phím dấu thanh" (bấm để chèn ā á ǎ à…).
 * Gõ kiểu số (hen3) được đổi sang hěn khi rời ô / khi chấm.
 */
@Component({
  selector: 'app-fill-in-exercise',
  imports: [HanziText, TonePinyin, LucideKeyboard],
  template: `
    <p class="text-sm text-fg-muted">{{ i18n.t('ex.fill.prompt') }}</p>

    <div class="mt-3 flex flex-wrap items-center gap-2 text-fg">
      @if (parts().before) {
        <app-hanzi [text]="parts().before" size="lg" />
      }
      <input
        #field
        type="text"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        class="hanzi-lg w-36 rounded-lg border-2 px-3 py-1 text-center text-fg focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-90"
        [class]="borderClass()"
        [value]="value()"
        [disabled]="locked()"
        [attr.aria-label]="i18n.t('ex.fill.answerLabel')"
        [placeholder]="i18n.t('ex.fill.placeholder')"
        (input)="onInput($event)"
        (blur)="onBlur()"
        (keydown.enter)="requestGrade.emit()"
      />
      @if (parts().after) {
        <app-hanzi [text]="parts().after" size="lg" />
      }
    </div>

    @if (exercise().pinyinHint) {
      <p class="mt-3 text-sm text-fg-muted">
        {{ i18n.t('ex.fill.hint') }}
        <app-tone-pinyin [pinyin]="exercise().pinyinHint ?? ''" />
      </p>
    }

    @if (!locked()) {
      <button
        type="button"
        (click)="keyboardOpen.set(!keyboardOpen())"
        [attr.aria-expanded]="keyboardOpen()"
        class="mt-3 inline-flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm text-fg-muted transition-colors hover:bg-surface-muted"
      >
        <svg lucideKeyboard [size]="16"></svg>
        {{ i18n.t('ex.fill.keyboard') }}
      </button>
      @if (keyboardOpen()) {
        <div
          class="mt-2 grid grid-cols-5 gap-1.5 sm:grid-cols-9"
          role="group"
          [attr.aria-label]="i18n.t('ex.fill.keyboard')"
        >
          @for (key of toneKeys; track key) {
            <button
              type="button"
              (mousedown)="$event.preventDefault()"
              (click)="insert(key)"
              class="rounded-md border border-line bg-surface py-2 text-lg text-fg transition-colors hover:bg-surface-muted"
            >
              {{ key }}
            </button>
          }
        </div>
      }
    }
  `,
  host: { class: 'block' },
})
export class FillInExercise implements OnInit {
  protected readonly i18n = inject(I18nService);

  readonly exercise = input.required<FillIn>();
  readonly locked = input(false);
  readonly result = input<GradeResult | null>(null);
  /** Câu trả lời đã có (khôi phục khi tiếp tục bài thi). */
  readonly initial = input<Answer | null>(null);
  readonly answerChange = output<Answer | null>();
  /** Người học nhấn Enter trong ô nhập → xin chấm. */
  readonly requestGrade = output<void>();

  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  protected readonly value = signal('');
  protected readonly keyboardOpen = signal(false);
  protected readonly toneKeys = TONE_KEYS;

  /** Tách câu quanh chỗ trống "___". */
  protected readonly parts = computed(() => {
    const [before = '', ...rest] = this.exercise().sentence.split('___');
    return { before, after: rest.join('___') };
  });

  protected readonly borderClass = computed(() => {
    const res = this.result();
    if (!res) return 'border-line bg-surface';
    return res.correct ? 'border-ok bg-ok-soft' : 'border-danger bg-danger-soft';
  });

  constructor() {
    afterNextRender(() => this.field().nativeElement.focus({ preventScroll: true }));
  }

  ngOnInit(): void {
    const saved = this.initial();
    if (saved?.k === 'text') this.value.set(saved.v);
  }

  protected onInput(event: Event): void {
    this.value.set((event.target as HTMLInputElement).value);
    this.emit();
  }

  /** Rời ô: đổi hen3 → hěn cho dễ đọc (không đổi khi đang gõ để không phá bộ gõ IME). */
  protected onBlur(): void {
    const marked = numberedToMarked(this.value());
    if (marked !== this.value()) {
      this.value.set(marked);
      this.field().nativeElement.value = marked;
      this.emit();
    }
  }

  protected insert(char: string): void {
    const el = this.field().nativeElement;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? start;
    el.value = el.value.slice(0, start) + char + el.value.slice(end);
    el.focus();
    el.setSelectionRange(start + char.length, start + char.length);
    this.value.set(el.value);
    this.emit();
  }

  private emit(): void {
    const text = this.value().trim();
    this.answerChange.emit(text ? { k: 'text', v: text } : null);
  }
}
