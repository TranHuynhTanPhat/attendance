import { Component, input, output } from '@angular/core';

export interface SegmentedOption<T> {
  value: T;
  label: string;
}

/** Nhóm nút chọn một (radio dạng phân đoạn): theme, cỡ chữ Hán, ngôn ngữ… */
@Component({
  selector: 'app-segmented',
  template: `
    <div
      role="radiogroup"
      [attr.aria-label]="ariaLabel() || null"
      class="inline-flex flex-wrap gap-1 rounded-lg border border-line bg-surface-muted p-1"
    >
      @for (option of options(); track option.value) {
        <button
          type="button"
          role="radio"
          [attr.aria-checked]="option.value === value()"
          (click)="valueChange.emit(option.value)"
          class="rounded-md px-3 py-1.5 text-sm transition-colors"
          [class.bg-surface]="option.value === value()"
          [class.text-fg]="option.value === value()"
          [class.shadow-sm]="option.value === value()"
          [class.ring-1]="option.value === value()"
          [class.ring-line]="option.value === value()"
          [class.text-fg-muted]="option.value !== value()"
        >
          {{ option.label }}
        </button>
      }
    </div>
  `,
})
export class Segmented<T extends string | number = string> {
  readonly options = input.required<SegmentedOption<T>[]>();
  readonly value = input.required<T>();
  readonly ariaLabel = input<string>('');
  readonly valueChange = output<T>();
}
