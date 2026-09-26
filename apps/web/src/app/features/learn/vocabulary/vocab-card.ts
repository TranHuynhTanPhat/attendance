import { Component, computed, inject, input, output, signal } from '@angular/core';
import { LucideChevronDown, LucideChevronUp, LucideEye, LucideEyeOff } from '@lucide/angular';
import { I18nKey } from '../../../core/i18n/dict.vi';
import { I18nService } from '../../../core/i18n/i18n.service';
import { PartOfSpeech, Word } from '../../../core/models/learning/content.model';
import { Badge } from '../../../shared/ui/badge/badge';
import { HskBadge } from '../../../shared/ui/hsk-badge/hsk-badge';
import { AudioButton } from '../../../shared/ui/learning/audio-button';
import { HanziText } from '../../../shared/ui/learning/hanzi-text';
import { StrokeAnimation } from '../../../shared/ui/learning/stroke-animation';
import { TonePinyin } from '../../../shared/ui/learning/tone-pinyin';

const POS_KEY: Record<PartOfSpeech, I18nKey> = {
  noun: 'pos.noun',
  verb: 'pos.verb',
  adjective: 'pos.adjective',
  adverb: 'pos.adverb',
  pronoun: 'pos.pronoun',
  numeral: 'pos.numeral',
  measure: 'pos.measure',
  particle: 'pos.particle',
  preposition: 'pos.preposition',
  conjunction: 'pos.conjunction',
  phrase: 'pos.phrase',
};

/**
 * Thẻ từ vựng. Nghĩa (và bản dịch câu ví dụ) ẨN mặc định để người học tự kiểm tra trí nhớ trước khi xem
 * đáp án — trừ khi `hideToggle` bật (màn Học, xem `nghĩa` ngay, không cần bấm). Khu "Bộ thủ + nét viết"
 * mở rộng ngay trong thẻ, animation nạp lười.
 */
@Component({
  selector: 'app-vocab-card',
  imports: [
    Badge,
    HskBadge,
    HanziText,
    TonePinyin,
    AudioButton,
    StrokeAnimation,
    LucideEye,
    LucideEyeOff,
    LucideChevronDown,
    LucideChevronUp,
  ],
  templateUrl: './vocab-card.html',
  host: { class: 'block' },
})
export class VocabCard {
  protected readonly i18n = inject(I18nService);

  readonly word = input.required<Word>();
  /** Nghĩa đang hiện? Do màn cha quản lý để nút "Hiện/Ẩn tất cả" điều khiển được mọi thẻ. */
  readonly revealed = input(false);
  /** true: ẩn nút hiện/ẩn nghĩa (màn Học — nghĩa luôn hiện, xem `revealed`). */
  readonly hideToggle = input(false);
  readonly toggleMeaning = output<void>();

  protected readonly expanded = signal(false);
  protected readonly posLabel = computed(() => {
    const pos = this.word().partOfSpeech;
    return pos ? this.i18n.t(POS_KEY[pos]) : '';
  });
  /** Từng chữ Hán trong từ (bỏ dấu câu) để mỗi chữ có animation nét riêng. */
  protected readonly chars = computed(() =>
    [...this.word().hanzi].filter((c) => /\p{Script=Han}/u.test(c)),
  );
}
