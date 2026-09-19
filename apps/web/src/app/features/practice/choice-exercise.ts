import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { LucideCheck, LucideX } from '@lucide/angular';
import { AudioService } from '../../core/audio/audio.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { hasHan } from '../../core/learning/exercise-text';
import {
  Answer,
  ExerciseOption,
  GradeResult,
  ListeningChoiceExercise,
  MultipleChoiceExercise,
} from '../../core/models/learning/exercise.model';
import { LISTEN_SPEEDS, LearnerSettingsStore } from '../../core/settings/learner-settings.store';
import { AudioButton } from '../../shared/ui/learning/audio-button';
import { HanziText } from '../../shared/ui/learning/hanzi-text';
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

/**
 * Trắc nghiệm và nghe-chọn (cùng thao tác chọn một đáp án). Nút lựa chọn to, xếp DỌC trên mobile.
 * Nghe-chọn: nút phát to ở giữa kèm bộ chọn tốc độ nghe (lưu theo tài khoản, dùng chung luyện tập và thi thử);
 * đáp án có thể là ảnh.
 */
@Component({
  selector: 'app-choice-exercise',
  imports: [AudioButton, HanziText, Segmented, LucideCheck, LucideX],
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
      <p class="text-lg font-medium text-fg">{{ ex.stem }}</p>
    }

    <div
      class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
      role="radiogroup"
      [attr.aria-label]="i18n.t('ex.choose')"
    >
      @for (option of ex.options; track option.id) {
        @let state = stateOf(option);
        <button
          type="button"
          role="radio"
          [attr.aria-checked]="selected() === option.id"
          [disabled]="locked()"
          (click)="choose(option)"
          class="flex min-h-14 items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-lg text-fg transition-colors disabled:cursor-default"
          [class]="optionClass[state]"
        >
          @if (option.imageUrl) {
            <img
              [src]="option.imageUrl"
              [alt]="option.text ?? ''"
              class="h-20 w-20 shrink-0 rounded-lg object-cover"
            />
          }
          @if (option.text) {
            @if (isHan(option.text)) {
              <app-hanzi [text]="option.text" size="lg" class="flex-1" />
            } @else {
              <span class="flex-1">{{ option.text }}</span>
            }
          }
          @if (state === 'correct') {
            <svg lucideCheck [size]="22" class="shrink-0 text-ok" aria-hidden="true"></svg>
            <span class="sr-only">{{ i18n.t('practice.correct') }}</span>
          } @else if (state === 'wrong') {
            <svg lucideX [size]="22" class="shrink-0 text-danger" aria-hidden="true"></svg>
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
  protected readonly isHan = hasHan;
  protected readonly correctId = computed(() => this.exercise().answerId);

  ngOnInit(): void {
    const saved = this.initial();
    if (saved?.k === 'choice') this.selected.set(saved.id);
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
