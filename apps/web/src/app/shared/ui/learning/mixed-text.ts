import { Component, computed, input } from '@angular/core';
import { HanziTextSize } from './hanzi-text';

// Bảng tra tĩnh cho Tailwind (cùng bảng với HanziText): các utility hanzi-* nhân với --hanzi-scale.
const SIZE: Record<HanziTextSize, string> = {
  sm: 'hanzi-sm',
  md: 'hanzi-md',
  lg: 'hanzi-lg',
  xl: 'hanzi-xl',
  '2xl': 'hanzi-2xl',
};

/** Chữ Hán + dấu câu toàn chiều rộng thường gặp liền nhau thành một đoạn. */
const HAN_RUN = /([\p{Script=Han}，。！？、；：（）《》“”‘’]+)/u;

/**
 * Văn bản lẫn chữ Hán và tiếng Việt/Anh (mệnh đề đúng/sai, mục nối cặp…). Chỉ các đoạn chữ Hán được gắn
 * `lang="zh-Hans"` + cỡ chữ Hán — đặt cả câu vào `<app-hanzi>` sẽ làm dấu thanh tiếng Việt lệch glyph.
 */
@Component({
  selector: 'app-mixed-text',
  template: `@for (part of parts(); track $index) {
    <span [attr.lang]="part.han ? 'zh-Hans' : null" [class]="part.han ? hanClass() : ''">{{
      part.text
    }}</span>
  }`,
})
export class MixedText {
  readonly text = input.required<string>();
  readonly size = input<HanziTextSize>('lg');

  protected readonly hanClass = computed(() => SIZE[this.size()]);
  protected readonly parts = computed(() =>
    this.text()
      .split(HAN_RUN)
      .map((text, i) => ({ text, han: i % 2 === 1 }))
      .filter((part) => part.text !== ''),
  );
}
