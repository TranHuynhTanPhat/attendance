import { Component, computed, input } from '@angular/core';

export type HanziTextSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl';

// Bảng tra tĩnh cho Tailwind; các utility hanzi-* nhân với --hanzi-scale (cài đặt cỡ chữ Hán).
const SIZE: Record<HanziTextSize, string> = {
  sm: 'hanzi-sm',
  md: 'hanzi-md',
  lg: 'hanzi-lg',
  xl: 'hanzi-xl',
  '2xl': 'hanzi-2xl',
};

/**
 * Chữ Hán. Luôn gắn `lang="zh-Hans"` để trình duyệt chọn đúng glyph Trung Quốc giản thể trong trang
 * `lang="vi"` (tránh nhầm sang glyph Nhật/Hàn do Han unification) và để CSS dark mode tăng độ đậm nét.
 */
@Component({
  selector: 'app-hanzi',
  template: '{{ text() }}',
  host: { lang: 'zh-Hans', '[class]': 'classes()' },
})
export class HanziText {
  readonly text = input.required<string>();
  readonly size = input<HanziTextSize>('md');

  protected readonly classes = computed(() => SIZE[this.size()]);
}
