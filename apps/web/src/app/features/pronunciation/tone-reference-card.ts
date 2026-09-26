import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../core/i18n/i18n.service';
import { Tone } from '../../core/utils/pinyin.util';
import { Card } from '../../shared/ui/card/card';
import { AudioButton } from '../../shared/ui/learning/audio-button';
import { HanziText } from '../../shared/ui/learning/hanzi-text';
import { TonePinyin } from '../../shared/ui/learning/tone-pinyin';
import { ToneReferenceCard, toneReferenceAudio } from './tone-reference';

// Bảng tra tĩnh cho Tailwind — không ghép chuỗi `text-tone-${n}` (JIT không nhận diện class động).
const TONE_COLOR: Record<Exclude<Tone, 5>, string> = {
  1: 'text-tone-1',
  2: 'text-tone-2',
  3: 'text-tone-3',
  4: 'text-tone-4',
};

/** Một thẻ tham khảo thanh điệu (mā/má/mǎ/mà…): chữ mẫu + nghe TTS + mô tả cách đọc + một ví dụ quen. */
@Component({
  selector: 'app-tone-reference-card',
  imports: [Card, HanziText, TonePinyin, AudioButton],
  templateUrl: './tone-reference-card.html',
  host: { class: 'block' },
})
export class ToneReferenceCardView {
  protected readonly i18n = inject(I18nService);

  readonly card = input.required<ToneReferenceCard>();

  protected readonly audio = computed(() => toneReferenceAudio(this.card().hanzi));
  protected readonly exampleAudio = computed(() => toneReferenceAudio(this.card().example.hanzi));
  protected readonly toneColorClass = computed(() => TONE_COLOR[this.card().tone]);
}
