import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { LucideCheck, LucideX } from '@lucide/angular';
import { AudioService } from '../../core/audio/audio.service';
import { I18nService } from '../../core/i18n/i18n.service';
import {
  Answer,
  ExerciseOption,
  GradeResult,
  ListeningChoiceExercise,
  MultipleChoiceExercise,
} from '../../core/models/learning/exercise.model';
import { LISTEN_SPEEDS, LearnerSettingsStore } from '../../core/settings/learner-settings.store';
import { AudioButton } from '../../shared/ui/learning/audio-button';
import { cloudinaryImage } from '../../core/utils/cloudinary.util';
import { MixedText } from '../../shared/ui/learning/mixed-text';
import { Segmented, SegmentedOption } from '../../shared/ui/segmented/segmented';

type OptionState = 'idle' | 'selected' | 'correct' | 'wrong' | 'dim';

// Bảng tra tĩnh cho Tailwind; mỗi trạng thái một bộ class loại trừ nhau (không trộn class tĩnh/động).
const OPTION_CLASS: Record<OptionState, string> = {
  idle: 'border-line bg-surface hover:border-brand',
  selected: 'border-brand bg-brand-soft',
  correct: 'border-ok bg-ok-soft',
  wrong: 'border-danger bg-danger-soft',
  dim: 'border-line bg-surface opacity-60',
};
const LETTER_CLASS: Record<OptionState, string> = {
  idle: 'border-line bg-surface-muted text-fg-muted',
  selected: 'border-brand bg-brand text-brand-fg',
  correct: 'border-ok bg-surface text-ok',
  wrong: 'border-danger bg-surface text-danger',
  dim: 'border-line bg-surface-muted text-fg-muted',
};

/**
 * Trắc nghiệm và nghe-chọn (cùng thao tác chọn một đáp án). Nút lựa chọn to, xếp DỌC trên mobile.
 * Nghe-chọn: nút phát to ở giữa kèm bộ chọn tốc độ nghe (lưu theo tài khoản, dùng chung luyện tập và thi thử);
 * đáp án có thể là ảnh.
 */
@Component({
  selector: 'app-choice-exercise',
  imports: [AudioButton, MixedText, Segmented, LucideCheck, LucideX],
  template: `
    @let ex = exercise();
    @if (ex.type === 'listen') {
      <div class="flex flex-col items-center gap-3 py-2">
        <app-audio-button
          [ref]="ex.audio"
          [audioKey]="'ex:' + ex.id"
          [speed]="speed()"
          size="lg"
          [subject]="i18n.t('ex.listen.subject')"
        />
        <p class="text-sm text-fg-muted">{{ i18n.t('ex.listen.prompt') }}</p>
        <div class="flex flex-wrap items-center justify-center gap-2">
          <span class="text-sm text-fg-muted">{{ i18n.t('ex.listen.speed') }}</span>
          <app-segmented
            [options]="speedOptions"
            [value]="speed()"
            [ariaLabel]="i18n.t('ex.listen.speed')"
            (valueChange)="setSpeed($event)"
          />
        </div>
      </div>
    } @else {
      <p class="text-lg font-medium leading-relaxed text-fg">
        <app-mixed-text [text]="ex.stem" size="md" />
      </p>
    }

    <div
      class="mt-4 grid grid-cols-1 gap-3"
      [class.sm:grid-cols-2]="!hasImages()"
      [class.grid-cols-2]="hasImages()"
      [class.sm:grid-cols-3]="hasImages()"
      role="radiogroup"
      [attr.aria-label]="i18n.t('ex.choose')"
    >
      @for (option of ex.options; track option.id; let i = $index) {
        @let state = stateOf(option);
        <button
          type="button"
          role="radio"
          [attr.aria-checked]="selected() === option.id"
          [disabled]="locked()"
          (click)="choose(option)"
          class="group relative flex rounded-xl border-2 text-left text-fg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-default"
          [class]="optionClass[state]"
          [class.min-h-14]="!option.imageUrl"
          [class.items-center]="!option.imageUrl"
          [class.gap-3]="!option.imageUrl"
          [class.px-3]="!option.imageUrl"
          [class.py-2.5]="!option.imageUrl"
          [class.flex-col]="!!option.imageUrl"
          [class.overflow-hidden]="!!option.imageUrl"
        >
          @if (option.imageUrl) {
            <img
              [src]="thumb(option.imageUrl)"
              [alt]="option.text ?? ''"
              loading="lazy"
              class="aspect-4/3 w-full bg-surface-muted object-cover"
            />
          }
          <span
            class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold"
            [class]="letterClass[state]"
            [class.absolute]="!!option.imageUrl"
            [class.left-2]="!!option.imageUrl"
            [class.top-2]="!!option.imageUrl"
            aria-hidden="true"
          >
            {{ letter(i) }}
          </span>
          @if (option.text) {
            <span
              class="min-w-0 flex-1 text-base sm:text-lg"
              [class.px-3]="!!option.imageUrl"
              [class.py-2]="!!option.imageUrl"
            >
              <app-mixed-text [text]="label(option.text, i)" [size]="optionSize(option.text, i)" />
            </span>
          }
          @if (state === 'correct') {
            <svg
              lucideCheck
              [size]="22"
              class="shrink-0 text-ok"
              [class.absolute]="!!option.imageUrl"
              [class.right-2]="!!option.imageUrl"
              [class.top-2]="!!option.imageUrl"
              aria-hidden="true"
            ></svg>
            <span class="sr-only">{{ i18n.t('practice.correct') }}</span>
          } @else if (state === 'wrong') {
            <svg
              lucideX
              [size]="22"
              class="shrink-0 text-danger"
              [class.absolute]="!!option.imageUrl"
              [class.right-2]="!!option.imageUrl"
              [class.top-2]="!!option.imageUrl"
              aria-hidden="true"
            ></svg>
            <span class="sr-only">{{ i18n.t('practice.wrong') }}</span>
          }
        </button>
      }
    </div>
  `,
  host: { class: 'block' },
})
export class ChoiceExercise implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly learner = inject(LearnerSettingsStore);
  private readonly audio = inject(AudioService);

  protected readonly speed = this.learner.listenSpeed;
  protected readonly speedOptions: SegmentedOption<number>[] = LISTEN_SPEEDS.map((s) => ({
    value: s,
    label: `${s}×`,
  }));

  readonly exercise = input.required<MultipleChoiceExercise | ListeningChoiceExercise>();
  /** true sau khi đã chấm (luyện tập): khoá lựa chọn và tô đúng/sai. */
  readonly locked = input(false);
  readonly result = input<GradeResult | null>(null);
  /** Câu trả lời đã có (khôi phục khi tiếp tục bài thi). */
  readonly initial = input<Answer | null>(null);
  readonly answerChange = output<Answer | null>();

  protected readonly selected = signal<string | null>(null);
  protected readonly optionClass = OPTION_CLASS;
  protected readonly letterClass = LETTER_CLASS;
  protected readonly thumb = (url: string) => cloudinaryImage(url, 480);
  protected readonly hasImages = computed(() => this.exercise().options.some((o) => !!o.imageUrl));
  protected readonly correctId = computed(() => this.exercise().answerId);

  ngOnInit(): void {
    const saved = this.initial();
    if (saved?.k === 'choice') this.selected.set(saved.id);
  }

  protected letter(index: number): string {
    return String.fromCharCode(65 + index);
  }

  /** Bản soạn thường ghi sẵn "A. …" trong chữ lựa chọn; chữ cái đã hiện ở huy hiệu nên bỏ phần thừa. */
  protected label(text: string, index: number): string {
    return text.replace(new RegExp(`^${this.letter(index)}[.．、]\\s*`, 'i'), '');
  }

  /** Chữ Hán to chỉ hợp với đáp án ngắn (từ, cụm); câu dài hoặc lẫn tiếng Việt dùng cỡ vừa để khỏi tràn dòng. */
  protected optionSize(text: string, index: number): 'md' | 'lg' {
    return [...this.label(text, index)].length <= 4 ? 'lg' : 'md';
  }

  protected stateOf(option: ExerciseOption): OptionState {
    if (this.locked() && this.result()) {
      if (option.id === this.correctId()) return 'correct';
      return option.id === this.selected() ? 'wrong' : 'dim';
    }
    return this.selected() === option.id ? 'selected' : 'idle';
  }

  protected setSpeed(speed: number): void {
    if (speed === this.speed()) return;
    this.learner.setListenSpeed(speed);
    const ex = this.exercise();
    if (ex.type !== 'listen') return;
    // Đang phát mà đổi tốc độ: phát lại từ đầu ở tốc độ mới (giọng TTS không đổi được tốc độ giữa chừng).
    // Đang im thì KHÔNG tự phát — tránh bật tiếng bất ngờ giữa giờ thi.
    const key = `ex:${ex.id}`;
    const status = this.audio.statusOf(key);
    if (status === 'playing' || status === 'loading')
      void this.audio.play(key, ex.audio, { speed });
  }

  protected choose(option: ExerciseOption): void {
    if (this.locked()) return;
    this.selected.set(option.id);
    this.answerChange.emit({ k: 'choice', id: option.id });
  }
}
