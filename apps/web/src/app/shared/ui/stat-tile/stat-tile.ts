import { Component, input } from '@angular/core';

/** Ô số liệu (metric card). Icon đặt vào slot `[icon]`. */
@Component({
  selector: 'app-stat-tile',
  template: `
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="text-sm text-fg-muted">{{ label() }}</p>
        <p class="mt-1 text-2xl font-semibold text-fg">{{ value() }}</p>
        @if (hint()) {
          <p class="mt-1 text-xs text-fg-subtle">{{ hint() }}</p>
        }
      </div>
      <span class="shrink-0 text-brand-text"><ng-content select="[icon]" /></span>
    </div>
  `,
  host: { class: 'block rounded-xl border border-line bg-surface p-4' },
})
export class StatTile {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly hint = input<string>('');
}
