import { Component, computed, inject, input, output } from '@angular/core';
import { LucideLoaderCircle, LucideMic, LucideSquare } from '@lucide/angular';
import { I18nService } from '../../core/i18n/i18n.service';
import { LIVE_BARS, RecorderState } from '../../core/speech/recorder.service';

const BAR_MAX_PX = 52;
const BAR_MIN_PX = 4;

// Bảng tra tĩnh cho Tailwind. Đang ghi dùng tông "danger" nhạt + biểu tượng vuông (dừng) — luôn kèm nhãn chữ.
const BUTTON_CLASS = {
  idle: 'bg-brand text-brand-fg hover:bg-brand-strong',
  requesting: 'bg-surface-muted text-fg-muted',
  recording: 'border-2 border-danger-line bg-danger-soft text-danger',
} as const;

/**
 * Nút ghi âm tròn lớn + sóng âm trực tiếp. Bấm để bắt đầu, bấm lần nữa để dừng (không bắt giữ nút: người dùng
 * bàn phím/đọc màn hình cũng dùng được). Các vạch chỉ là hiển thị nên `aria-hidden`; trạng thái được thông báo
 * bằng dòng chữ `aria-live` của màn hình cha.
 */
@Component({
  selector: 'app-record-button',
  imports: [LucideMic, LucideSquare, LucideLoaderCircle],
  template: `
    <div class="flex flex-col items-center gap-5">
      <div
        class="flex items-center justify-center gap-0.5"
        [style.height.px]="barMax"
        aria-hidden="true"
      >
        @for (bar of bars(); track $index) {
          <span
            class="w-1 rounded-full transition-[height] duration-75"
            [class.bg-chart-1]="state() === 'recording'"
            [class.bg-line-strong]="state() !== 'recording'"
            [style.height.px]="barHeight(bar)"
          ></span>
        }
      </div>

      <button
        type="button"
        class="grid h-24 w-24 place-items-center rounded-full transition-colors"
        [class]="buttonClass()"
        [class.animate-pulse-ring]="state() === 'recording'"
        [class.cursor-not-allowed]="inactive()"
        [class.opacity-50]="disabled()"
        [attr.aria-disabled]="inactive() ? 'true' : null"
        [attr.aria-label]="label()"
        (click)="press()"
      >
        @switch (state()) {
          @case ('requesting') {
            <svg lucideLoaderCircle [size]="34" class="animate-spin"></svg>
          }
          @case ('recording') {
            <svg lucideSquare [size]="30" fill="currentColor"></svg>
          }
          @default {
            <svg lucideMic [size]="38"></svg>
          }
        }
      </button>
    </div>
  `,
  host: { class: 'block' },
})
export class RecordButton {
  private readonly i18n = inject(I18nService);

  readonly state = input.required<RecorderState>();
  /** Các mức âm gần nhất, cũ → mới (0–1). */
  readonly levels = input.required<number[]>();
  /** Khoá nút khi biết chắc không ghi được (trang không HTTPS, trình duyệt không hỗ trợ). Nút vẫn focus được. */
  readonly disabled = input(false);
  readonly pressed = output<void>();

  protected readonly barMax = BAR_MAX_PX;
  /**
   * Bận (đang xin quyền) hoặc bị khoá. Dùng `aria-disabled` + bỏ qua click, KHÔNG dùng thuộc tính `disabled`:
   * nút `disabled` đang được focus sẽ mất focus, người dùng bàn phím/đọc màn hình không thể bấm Space/Enter
   * để dừng ghi khi nút bật lại.
   */
  protected readonly inactive = computed(() => this.state() === 'requesting' || this.disabled());
  /**
   * Luôn đủ LIVE_BARS vạch (thiếu thì đệm 0 bên trái) để bố cục không nhảy khi bắt đầu ghi. Ngoài lúc ghi thì về phẳng:
   * giữ lại sóng của lần ghi trước sẽ trông như một ảnh tĩnh gây nhầm lẫn.
   */
  protected readonly bars = computed(() => {
    const levels = this.state() === 'recording' ? this.levels().slice(-LIVE_BARS) : [];
    return [...Array<number>(LIVE_BARS - levels.length).fill(0), ...levels];
  });
  protected readonly buttonClass = computed(() =>
    this.state() === 'recording'
      ? BUTTON_CLASS.recording
      : this.state() === 'requesting'
        ? BUTTON_CLASS.requesting
        : BUTTON_CLASS.idle,
  );
  protected readonly label = computed(() => {
    switch (this.state()) {
      case 'recording':
        return this.i18n.t('pron.stop');
      case 'requesting':
        return this.i18n.t('pron.requesting');
      default:
        return this.i18n.t('pron.record');
    }
  });

  protected press(): void {
    if (!this.inactive()) this.pressed.emit();
  }

  /** Căn bậc hai để giọng nhỏ vẫn thấy được nhúc nhích. */
  protected barHeight(level: number): number {
    return BAR_MIN_PX + Math.sqrt(Math.max(0, Math.min(1, level))) * (BAR_MAX_PX - BAR_MIN_PX);
  }
}
