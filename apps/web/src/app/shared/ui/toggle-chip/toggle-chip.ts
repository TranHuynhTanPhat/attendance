import { Component, input, output } from '@angular/core';

/** Công tắc dạng chip (bật/tắt hiển thị Hán / pinyin / nghĩa…). Icon đặt vào slot `[icon]`. */
@Component({
  selector: 'app-toggle-chip',
  template: `
    <button
      type="button"
      role="switch"
      [attr.aria-checked]="pressed()"
      (click)="pressedChange.emit(!pressed())"
      class="inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors"
      [class.border-brand]="pressed()"
      [class.bg-brand-soft]="pressed()"
      [class.text-brand-text]="pressed()"
      [class.border-line]="!pressed()"
      [class.bg-surface]="!pressed()"
      [class.text-fg-muted]="!pressed()"
    >
      <ng-content select="[icon]" />
      {{ label() }}
    </button>
  `,
})
export class ToggleChip {
  readonly label = input.required<string>();
  readonly pressed = input(false);
  readonly pressedChange = output<boolean>();
}
