import { Component, computed, input } from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50';

// Bảng tra tĩnh (không ghép chuỗi class) để Tailwind nhận diện được từng class.
const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-brand-fg hover:bg-brand-strong',
  secondary: 'border border-line bg-surface text-fg hover:bg-surface-muted',
  ghost: 'text-fg-muted hover:bg-surface-muted hover:text-fg',
  danger: 'border border-danger-line bg-danger-soft text-danger hover:brightness-95',
};

const SIZE: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2.5 text-sm',
  lg: 'px-5 py-3 text-base',
};

/** Nút dùng chung: `<button appButton variant="secondary" size="sm">` (cũng dùng được trên thẻ `<a>`). */
@Component({
  // Cố ý dùng selector THUỘC TÍNH trên thẻ gốc (`<button appButton>`) để giữ nguyên ngữ nghĩa/khả năng truy cập của <button>/<a>.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'button[appButton], a[appButton]',
  template: '<ng-content />',
  host: { '[class]': 'classes()' },
})
export class Button {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');
  readonly block = input(false);

  protected readonly classes = computed(
    () => `${BASE} ${VARIANT[this.variant()]} ${SIZE[this.size()]}${this.block() ? ' w-full' : ''}`,
  );
}
