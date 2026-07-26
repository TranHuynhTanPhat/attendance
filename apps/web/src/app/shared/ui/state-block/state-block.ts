import { Component, computed, input, output } from '@angular/core';
import {
  LucideInbox,
  LucideLoaderCircle,
  LucideRefreshCw,
  LucideTriangleAlert,
} from '@lucide/angular';

type StateMode = 'loading' | 'error' | 'empty' | 'none';

/**
 * Khối hiển thị trạng thái đang tải / lỗi / rỗng dùng chung cho các màn danh sách.
 * Thứ tự ưu tiên: loading → error → empty. Không rơi vào trạng thái nào thì không render gì.
 */
@Component({
  selector: 'app-state-block',
  imports: [LucideLoaderCircle, LucideTriangleAlert, LucideInbox, LucideRefreshCw],
  templateUrl: './state-block.html',
})
export class StateBlock {
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly empty = input(false);
  readonly emptyText = input('Chưa có dữ liệu.');
  readonly loadingText = input('Đang tải dữ liệu...');

  /** Bấm "Thử lại" ở trạng thái lỗi. */
  readonly retry = output<void>();

  readonly mode = computed<StateMode>(() => {
    if (this.loading()) return 'loading';
    if (this.error()) return 'error';
    if (this.empty()) return 'empty';
    return 'none';
  });
}
