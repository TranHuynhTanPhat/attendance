import { Component, computed, input } from '@angular/core';

export type ProgressTone = 'brand' | 'ok' | 'warn';

const FILL: Record<ProgressTone, string> = {
  brand: 'bg-brand',
  ok: 'bg-ok',
  warn: 'bg-warn',
};

/** Thanh tiến độ 0–100. */
@Component({
  selector: 'app-progress-bar',
  template: `
    <div
      class="h-2 w-full overflow-hidden rounded-full bg-surface-muted"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      [attr.aria-valuenow]="clamped()"
      [attr.aria-label]="label() || null"
    >
      <div
        class="h-full rounded-full transition-all duration-300"
        [class]="fill()"
        [style.width.%]="clamped()"
      ></div>
    </div>
  `,
  host: { class: 'block' },
})
export class ProgressBar {
  readonly value = input.required<number>();
  readonly tone = input<ProgressTone>('brand');
  readonly label = input<string>('');

  protected readonly clamped = computed(() => Math.max(0, Math.min(100, Math.round(this.value()))));
  protected readonly fill = computed(() => FILL[this.tone()]);
}
