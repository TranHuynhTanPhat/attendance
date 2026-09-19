import { Component, effect, inject } from '@angular/core';
import { ConfirmService } from './confirm.service';

/**
 * Dự phòng khi không nạp được hộp thoại xác nhận đẹp (`ConfirmHost`, nạp lười trong `@defer`): mất mạng mà chunk chưa
 * được cache, hoặc bản triển khai mới đã xoá chunk cũ. Không có dự phòng này thì `ConfirmService.ask()` treo mãi và
 * nút "Xoá"/"Nộp bài"/"Nhập tiến độ" tự nhiên không làm gì. Dùng hộp thoại của trình duyệt cho MỌI yêu cầu sau đó
 * (khối `@defer` đã lỗi thì không tự thử lại).
 */
@Component({ selector: 'app-confirm-fallback', template: '' })
export class ConfirmFallback {
  private readonly confirm = inject(ConfirmService);

  constructor() {
    effect(() => {
      const request = this.confirm.pending();
      if (!request) return;
      const { title, message } = request.options;
      this.confirm.answer(window.confirm(`${title}\n\n${message}`));
    });
  }
}
