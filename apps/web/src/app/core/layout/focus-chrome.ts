import { Injectable, signal } from '@angular/core';

/**
 * Trạng thái "khung" của FocusLayout do màn con điều khiển: tiêu đề, thanh tiến độ, nội dung bên phải
 * (đồng hồ thi thử, "12 thẻ còn lại"…) và nơi nút ✕ dẫn về. FocusLayout tự `reset()` mỗi lần đổi route.
 */
@Injectable({ providedIn: 'root' })
export class FocusChrome {
  readonly title = signal('');
  /** 0..1; null = không hiện thanh tiến độ. */
  readonly progress = signal<number | null>(null);
  readonly trailing = signal('');
  /** Sắc thái của `trailing`: đồng hồ thi đổi sang cảnh báo khi sắp hết giờ (luôn kèm chữ, không chỉ màu). */
  readonly trailingTone = signal<'normal' | 'warn' | 'danger'>('normal');
  readonly closeTo = signal('/home');
  /** false = ẩn nút ✕ (màn có lối thoát riêng, vd onboarding với nút "Bỏ qua"). */
  readonly closable = signal(true);

  configure(options: { title?: string; closeTo?: string; closable?: boolean }): void {
    if (options.title !== undefined) this.title.set(options.title);
    if (options.closeTo !== undefined) this.closeTo.set(options.closeTo);
    if (options.closable !== undefined) this.closable.set(options.closable);
  }

  reset(): void {
    this.title.set('');
    this.progress.set(null);
    this.trailing.set('');
    this.trailingTone.set('normal');
    this.closeTo.set('/home');
    this.closable.set(true);
  }
}
