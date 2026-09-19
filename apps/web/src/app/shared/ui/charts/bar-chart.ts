import { Component, inject, input, signal } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';

export interface BarDatum {
  key: string;
  label: string;
  value: number;
  /** Thang đo tối đa (bar dài 100% khi value = max). */
  max: number;
  /** Giá trị hiển thị ở đầu cột (vd "80%"). */
  valueText: string;
  /** Chi tiết trong tooltip/bảng (vd "4/5 điểm"). */
  detail?: string;
}

// Dải chừa bên phải cho nhãn giá trị: nhãn LUÔN nằm ngoài đầu cột nên không bao giờ bị cắt/tràn.
const GUTTER = '3.5rem';

/**
 * Biểu đồ cột ngang MỘT màu (so sánh độ lớn, các hạng mục không cần phân biệt bằng màu). Theo đặc tả dataviz:
 * cột ≤24px, bo 4px ở đầu dữ liệu và vuông ở đường gốc, đường ray nhạt cho thang 0–max, giá trị ở đầu cột dùng
 * màu chữ (không dùng màu dữ liệu), tooltip khi hover/focus, và luôn có bản BẢNG tương đương.
 */
@Component({
  selector: 'app-bar-chart',
  templateUrl: './bar-chart.html',
  host: { class: 'block' },
})
export class BarChart {
  protected readonly i18n = inject(I18nService);

  readonly bars = input.required<BarDatum[]>();
  readonly ariaLabel = input.required<string>();
  /** Tiêu đề cột giá trị trong bảng. */
  readonly valueName = input.required<string>();

  protected readonly view = signal<'chart' | 'table'>('chart');
  protected readonly hovered = signal<string | null>(null);
  protected readonly gutter = GUTTER;

  /** 0–1, kẹp trong khoảng hợp lệ. */
  protected fraction(bar: BarDatum): number {
    return bar.max <= 0 ? 0 : Math.min(1, Math.max(0, bar.value / bar.max));
  }

  protected barEnd(bar: BarDatum): string {
    return `calc((100% - ${GUTTER}) * ${this.fraction(bar)})`;
  }

  /** Tooltip bám đầu cột nhưng không tràn khỏi mép phải. */
  protected tooltipLeft(bar: BarDatum): string {
    return `min(calc((100% - ${GUTTER}) * ${this.fraction(bar)}), calc(100% - 9rem))`;
  }
}
