import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../core/i18n/i18n.service';

const W = 160;
const GUTTER = 28;
const ROW_H = 24;
const GAP = 8;
const HEIGHT = ROW_H * 2 + GAP;

/**
 * Sóng âm bản mẫu (trên) và của bạn (dưới), đã cắt im lặng hai đầu và chuẩn hoá cùng số khúc để so hình dạng/nhịp.
 * Hai hàng phân biệt bằng VỊ TRÍ và nhãn chữ ngay đầu hàng (không dựa vào màu), nên không cần legend.
 */
@Component({
  selector: 'app-wave-compare',
  template: `
    <svg
      [attr.viewBox]="'0 0 ' + W + ' ' + H"
      class="h-auto w-full"
      role="img"
      [attr.aria-label]="i18n.t('pron.wave.alt')"
    >
      <text [attr.x]="0" [attr.y]="rowH / 2 + 3" class="fill-fg-muted" font-size="8">
        {{ i18n.t('pron.wave.model') }}
      </text>
      <text [attr.x]="0" [attr.y]="rowH + gap + rowH / 2 + 3" class="fill-fg-muted" font-size="8">
        {{ i18n.t('pron.chart.you') }}
      </text>
      @for (bar of modelBars(); track $index) {
        <rect
          [attr.x]="bar.x"
          [attr.y]="bar.y"
          [attr.width]="bar.w"
          [attr.height]="bar.h"
          rx="0.8"
          class="fill-fg-subtle"
        />
      }
      @for (bar of youBars(); track $index) {
        <rect
          [attr.x]="bar.x"
          [attr.y]="bar.y"
          [attr.width]="bar.w"
          [attr.height]="bar.h"
          rx="0.8"
          class="fill-chart-1"
        />
      }
    </svg>
  `,
  host: { class: 'block' },
})
export class WaveCompare {
  protected readonly i18n = inject(I18nService);

  /** Đường bao 0–1 của bản mẫu và của bạn (cùng số khúc, xem `envelope`). */
  readonly model = input.required<number[]>();
  readonly you = input.required<number[]>();

  protected readonly W = W;
  protected readonly H = HEIGHT;
  protected readonly rowH = ROW_H;
  protected readonly gap = GAP;

  protected readonly modelBars = computed(() => this.bars(this.model(), 0));
  protected readonly youBars = computed(() => this.bars(this.you(), ROW_H + GAP));

  /** Mỗi khúc một thanh đối xứng qua đường giữa hàng; tối thiểu 1 đơn vị để khúc lặng vẫn thấy được. */
  private bars(values: number[], top: number): { x: number; y: number; w: number; h: number }[] {
    const n = Math.max(1, values.length);
    const step = (W - GUTTER) / n;
    const w = Math.max(0.8, step * 0.62);
    return values.map((v, i) => {
      const h = Math.max(1, Math.max(0, Math.min(1, v)) * ROW_H);
      return { x: GUTTER + i * step, y: top + (ROW_H - h) / 2, w, h };
    });
  }
}
