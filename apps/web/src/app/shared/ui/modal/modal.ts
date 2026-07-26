import { Component, input, output } from '@angular/core';
import { LucideX } from '@lucide/angular';

/** Modal dùng chung cho các form tạo/sửa ở màn Admin CRUD. */
@Component({
  selector: 'app-modal',
  imports: [LucideX],
  templateUrl: './modal.html',
})
export class Modal {
  readonly open = input(false);
  readonly title = input('');
  readonly closed = output<void>();
}
