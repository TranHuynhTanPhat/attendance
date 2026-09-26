import { Component, computed, inject, input, output } from '@angular/core';
import { LucideCheck, LucideX } from '@lucide/angular';
import { I18nService } from '../../../core/i18n/i18n.service';
import { VocabRecallQuestion } from '../../../core/learning/vocab-quiz';
import { AudioButton } from '../../../shared/ui/learning/audio-button';
import { HanziText } from '../../../shared/ui/learning/hanzi-text';
import { TonePinyin } from '../../../shared/ui/learning/tone-pinyin';

type OptionState = 'idle' | 'selected' | 'correct' | 'wrong' | 'dim';

// Bảng tra tĩnh cho Tailwind — cùng ngôn ngữ màu với ChoiceExercise để nhất quán xuyên bài học.
const OPTION_CLASS: Record<OptionState, string> = {
  idle: 'border-line bg-surface hover:border-brand',
  selected: 'border-brand bg-brand-soft',
  correct: 'border-ok bg-ok-soft',
  wrong: 'border-danger bg-danger-soft',
  dim: 'border-line bg-surface opacity-60',
};

/**
 * Một câu "Nhớ lại": hiện chữ Hán + pinyin + nút nghe của từ, hỏi nghĩa; chọn xong bấm "Kiểm tra" mới
 * chấm (không chấm ngay khi chọn như `ChoiceExercise`) — người học có thể đổi ý trước khi chốt.
 */
@Component({
  selector: 'app-vocab-recall-card',
  imports: [HanziText, TonePinyin, AudioButton, LucideCheck, LucideX],
  templateUrl: './vocab-recall-card.html',
  host: { class: 'block' },
})
export class VocabRecallCard {
  protected readonly i18n = inject(I18nService);

  readonly question = input.required<VocabRecallQuestion>();
  readonly selectedId = input<string | null>(null);
  /** true sau khi bấm "Kiểm tra": khoá lựa chọn, tô đúng/sai. */
  readonly checked = input(false);
  readonly pick = output<string>();

  protected readonly word = computed(() => this.question().word);

  protected stateOf(optionId: string): OptionState {
    if (this.checked()) {
      if (optionId === this.question().correctId) return 'correct';
      return optionId === this.selectedId() ? 'wrong' : 'dim';
    }
    return this.selectedId() === optionId ? 'selected' : 'idle';
  }

  protected readonly optionClass = OPTION_CLASS;

  protected choose(optionId: string): void {
    if (this.checked()) return;
    this.pick.emit(optionId);
  }
}
