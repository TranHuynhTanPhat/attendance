import { Component, computed, input, output } from '@angular/core';
import { A11yModule } from '@angular/cdk/a11y';
import { LucideX } from '@lucide/angular';

export type ModalSize = 'sm' | 'md' | 'lg';

const WIDTH: Record<ModalSize, string> = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

let nextId = 0;

/**
 * Modal dùng chung cho các form tạo/sửa và hộp thoại xác nhận.
 * Đóng bằng ESC / bấm nền / nút ✕; focus bị giữ trong hộp thoại và trả về chỗ cũ khi đóng.
 */
@Component({
  selector: 'app-modal',
  imports: [LucideX, A11yModule],
  templateUrl: './modal.html',
  host: { '(document:keydown.escape)': 'onEscape()' },
})
export class Modal {
  readonly open = input(false);
  readonly title = input('');
  readonly size = input<ModalSize>('md');
  readonly closed = output<void>();

  protected readonly titleId = `modal-title-${nextId++}`;
  protected readonly widthClass = computed(() => WIDTH[this.size()]);

  protected onEscape(): void {
    if (this.open()) this.closed.emit();
  }
}
