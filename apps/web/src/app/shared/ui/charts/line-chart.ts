import {
  DestroyRef,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { nearestIndex, niceScale, tickIndexes } from '../../../core/utils/chart.util';

export interface LinePoint {
  /** Nhãn ngắn trên trục X (vd "19/9"). */
  label: string;
  /** Tiêu đề đầy đủ trong tooltip/bảng (vd "Thứ Sáu, 19/9"). */
  title: string;
  value: number;
}

const MARGIN = { top: 18, right: 16, bottom: 26, left: 34 };
const LABEL_SLOT = 56; // bề rộng tối thiểu cho một nhãn trục X

/**
 * Biểu đồ đường MỘT chuỗi số liệu (không cần legend — tiêu đề đã nêu tên). Theo đặc tả dataviz: đường 2px,
 * vùng tô ~10%, chấm cuối ≥8px có viền 2px màu nền, lưới hairline liền nét, chỉ ghi nhãn ở điểm cuối, crosshair
 * bám điểm dữ liệu gần nhất + tooltip (cũng dùng được bằng bàn phím ←/→), và luôn có bản BẢNG tương đương.
 */
@Component({
  selector: 'app-line-chart',
  templateUrl: './line-chart.html',
  host: { class: 'block' },
})
export class LineChart {
  protected readonly i18n = inject(I18nService);

  readonly points = input.required<LinePoint[]>();
  readonly ariaLabel = input.required<string>();
  /** Tên chuỗi số liệu, dùng ở tooltip và tiêu đề cột của bảng. */
  readonly seriesName = input.required<string>();
  /** Chiều cao TỔNG của biểu đồ, đã gồm dải nhãn trục X. */
  readonly height = input(220);

  private readonly destroyRef = inject(DestroyRef);
  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
  protected readonly width = signal(320);
  protected readonly view = signal<'chart' | 'table'>('chart');
  protected readonly hover = signal<number | null>(null);

  protected readonly plotW = computed(() =>
    Math.max(10, this.width() - MARGIN.left - MARGIN.right),
  );
  protected readonly plotH = computed(() =>
    Math.max(10, this.height() - MARGIN.top - MARGIN.bottom),
  );
  protected readonly scale = computed(() =>
    niceScale(Math.max(0, ...this.points().map((p) => p.value))),
  );
  protected readonly empty = computed(() => this.points().every((p) => p.value === 0));

  protected readonly xs = computed(() => {
    const n = this.points().length;
    return this.points().map(
      (_, i) => MARGIN.left + (n === 1 ? this.plotW() / 2 : (i / (n - 1)) * this.plotW()),
    );
  });
  protected readonly ys = computed(() =>
    this.points().map(
      (p) => MARGIN.top + this.plotH() - (p.value / this.scale().max) * this.plotH(),
    ),
  );

  protected readonly linePath = computed(() =>
    this.xs()
      .map((x, i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${this.ys()[i].toFixed(1)}`)
      .join(' '),
  );
  protected readonly areaPath = computed(() => {
    const xs = this.xs();
    if (xs.length === 0) return '';
    const base = (MARGIN.top + this.plotH()).toFixed(1);
    return `${this.linePath()} L${xs[xs.length - 1].toFixed(1)},${base} L${xs[0].toFixed(1)},${base} Z`;
  });

  protected readonly yTicks = computed(() =>
    this.scale().ticks.map((value) => ({
      value,
      y: MARGIN.top + this.plotH() - (value / this.scale().max) * this.plotH(),
      text: value.toLocaleString(this.i18n.locale()),
    })),
  );
  protected readonly xTicks = computed(() =>
    tickIndexes(this.points().length, Math.max(2, Math.floor(this.plotW() / LABEL_SLOT))).map(
      (i) => ({
        x: this.xs()[i],
        text: this.points()[i].label,
        // Nhãn đầu/cuối căn mép trong để không tràn khỏi khung.
        anchor: i === 0 ? 'start' : i === this.points().length - 1 ? 'end' : 'middle',
      }),
    ),
  );

  protected readonly baselineY = computed(() => MARGIN.top + this.plotH());
  protected readonly last = computed(() => {
    const n = this.points().length;
    return n === 0
      ? null
      : { x: this.xs()[n - 1], y: this.ys()[n - 1], value: this.points()[n - 1].value };
  });
  protected readonly active = computed(() => {
    const i = this.hover();
    const p = i === null ? null : this.points()[i];
    return p
      ? { index: i as number, point: p, x: this.xs()[i as number], y: this.ys()[i as number] }
      : null;
  });
  protected readonly hitArea = computed(() => ({
    x: MARGIN.left - 12,
    width: this.plotW() + 24,
    height: this.height(),
  }));
  protected readonly margin = MARGIN;

  constructor() {
    afterNextRender(() => {
      const el = this.box().nativeElement;
      this.width.set(Math.max(160, Math.floor(el.clientWidth)));
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver((entries) => {
        const w = Math.floor(entries[0]?.contentRect.width ?? 0);
        if (w > 0) this.width.set(Math.max(160, w));
      });
      observer.observe(el);
      // DestroyRef phải lấy ở constructor: callback của afterNextRender chạy ngoài ngữ cảnh inject() (NG0203).
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  protected onPointerMove(event: PointerEvent): void {
    const svg =
      (event.currentTarget as SVGElement).ownerSVGElement ?? (event.currentTarget as SVGElement);
    const x = event.clientX - svg.getBoundingClientRect().left;
    const i = nearestIndex(this.xs(), x);
    this.hover.set(i >= 0 ? i : null);
  }

  protected onKey(event: KeyboardEvent): void {
    const n = this.points().length;
    if (n === 0) return;
    const current = this.hover() ?? n - 1;
    const next =
      event.key === 'ArrowLeft'
        ? Math.max(0, current - 1)
        : event.key === 'ArrowRight'
          ? Math.min(n - 1, current + 1)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? n - 1
              : null;
    if (next === null) return;
    event.preventDefault();
    this.hover.set(next);
  }

  /** Vị trí tooltip: kẹp trong khung; nếu điểm quá sát mép trên thì đặt bên dưới điểm. */
  protected tooltipStyle(x: number, y: number): Record<string, string> {
    const left = Math.min(Math.max(x, 64), this.width() - 64);
    const below = y < 56;
    return {
      left: `${left}px`,
      top: `${y}px`,
      transform: below ? 'translate(-50%, 12px)' : 'translate(-50%, calc(-100% - 12px))',
    };
  }
}
