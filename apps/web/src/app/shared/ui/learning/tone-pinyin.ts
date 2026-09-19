import { Component, computed, input } from '@angular/core';
import { Tone, tokenizePinyin } from '../../../core/utils/pinyin.util';

// Bảng tra tĩnh để Tailwind nhận diện class. Màu thanh điệu là token (đạt tương phản ở cả 2 theme);
// dấu thanh trên nguyên âm luôn có nên màu chỉ là tín hiệu phụ.
const TONE_CLASS: Record<Tone, string> = {
  1: 'text-tone-1',
  2: 'text-tone-2',
  3: 'text-tone-3',
  4: 'text-tone-4',
  5: 'text-tone-5',
};

/** Pinyin tô màu theo thanh điệu từng âm tiết: `<app-tone-pinyin pinyin="nǐ hǎo" />`. */
@Component({
  selector: 'app-tone-pinyin',
  // Mỗi token một <span> để không phụ thuộc xử lý khoảng trắng của template (khoảng trắng nằm trong token).
  template: `@for (token of tokens(); track $index) {
    <span [class]="token.syllable ? toneClass[token.tone] : 'whitespace-pre-wrap'">{{
      token.text
    }}</span>
  }`,
  host: { class: 'font-medium' },
})
export class TonePinyin {
  readonly pinyin = input.required<string>();
  /** false: hiện một màu (dùng khi muốn ẩn gợi ý màu, vd bài tập nghe). */
  readonly colored = input(true);

  protected readonly toneClass = TONE_CLASS;
  protected readonly tokens = computed(() => {
    const tokens = tokenizePinyin(this.pinyin());
    return this.colored() ? tokens : tokens.map((t) => ({ ...t, tone: 5 as Tone }));
  });
}
