import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../core/i18n/i18n.service';

const W = 160;
const H = 84;
const PLOT = { left: 30, right: 10, top: 8, bottom: 8 };
/** Trục dọc cố định ±5 nửa cung (đường chuẩn dài nhất là thanh 4, ±4): mọi âm tiết đặt cạnh nhau vẫn so được bằng mắt. */
const RANGE = 5;

const innerW = W - PLOT.left - PLOT.right;
const innerH = H - PLOT.top - PLOT.bottom;
const ZERO_Y = PLOT.top + innerH / 2;

function toPoints(values: number[]): { x: number; y: number }[] {
  const n = values.length;
  return values.map((v, i) => ({
    x: PLOT.left + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW),
    y: ZERO_Y - (Math.max(-RANGE, Math.min(RANGE, v)) / RANGE) * (innerH / 2),
  }));
}

const toPath = (points: { x: number; y: number }[]) =>
  points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

/**
 * Đường cao độ (nửa cung, cao ↑ thấp ↓) của người học, tuỳ chọn chồng đường chuẩn. Theo đặc tả dataviz: đường 2px,
 * chấm cuối có viền 2px màu nền, lưới chỉ có đường gốc, KHÔNG ghi số lên điểm. Hai chuỗi phân biệt bằng nét
 * liền/nét đứt (không chỉ bằng màu) và luôn có legend; một chuỗi thì không cần legend. Nội dung được mô tả
 * bằng `ariaLabel` cho trình đọc màn hình (đường cong này chỉ là hình dạng, không có bảng số có nghĩa).
 */
@Component({
  selector: 'app-tone-contour-chart',
  template: `
    <figure class="m-0">
      <svg
        [attr.viewBox]="'0 0 ' + W + ' ' + H"
        class="h-auto w-full"
        role="img"
        [attr.aria-label]="ariaLabel()"
      >
        <line
          [attr.x1]="plot.left"
          [attr.x2]="W - plot.right"
          [attr.y1]="zeroY"
          [attr.y2]="zeroY"
          class="stroke-line-strong"
          stroke-width="1"
          stroke-dasharray="2 3"
        />
        <text
          [attr.x]="plot.left - 5"
          [attr.y]="plot.top + 3"
          text-anchor="end"
          class="fill-fg-muted"
          font-size="8"
        >
          {{ i18n.t('pron.chart.high') }}
        </text>
        <text
          [attr.x]="plot.left - 5"
          [attr.y]="H - plot.bottom"
          text-anchor="end"
          class="fill-fg-muted"
          font-size="8"
        >
          {{ i18n.t('pron.chart.low') }}
        </text>

        @if (idealPath()) {
          <path
            [attr.d]="idealPath()"
            fill="none"
            class="stroke-fg-subtle"
            stroke-width="1.5"
            stroke-dasharray="4 3"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        }
        <path
          [attr.d]="userPath()"
          fill="none"
          class="stroke-chart-1"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        @if (end(); as e) {
          <circle
            [attr.cx]="e.x"
            [attr.cy]="e.y"
            r="4"
            class="fill-chart-1 stroke-surface"
            stroke-width="2"
          />
        }
      </svg>

      @if (ideal()) {
        <figcaption class="mt-1 flex items-center justify-center gap-4 text-xs text-fg-muted">
          <span class="inline-flex items-center gap-1.5">
            <span class="inline-block w-5 border-t-2 border-chart-1" aria-hidden="true"></span>
            {{ i18n.t('pron.chart.you') }}
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span
              class="inline-block w-5 border-t-2 border-dashed border-fg-subtle"
              aria-hidden="true"
            ></span>
            {{ i18n.t('pron.chart.ideal') }}
          </span>
        </figcaption>
      }
    </figure>
  `,
  host: { class: 'block' },
})
export class ToneContourChart {
  protected readonly i18n = inject(I18nService);

  /** Đường của người học: nửa cung so với mức giữa, từ trái (đầu âm) sang phải (cuối âm). */
  readonly shape = input.required<number[]>();
  /** Đường chuẩn để chồng lên; null = chỉ vẽ đường của bạn. */
  readonly ideal = input<number[] | null>(null);
  readonly ariaLabel = input.required<string>();

  protected readonly W = W;
  protected readonly H = H;
  protected readonly plot = PLOT;
  protected readonly zeroY = ZERO_Y;

  private readonly userPoints = computed(() => toPoints(this.shape()));
  protected readonly userPath = computed(() => toPath(this.userPoints()));
  protected readonly idealPath = computed(() => {
    const ideal = this.ideal();
    return ideal && ideal.length > 0 ? toPath(toPoints(ideal)) : '';
  });
  protected readonly end = computed(() => this.userPoints().at(-1) ?? null);
}
