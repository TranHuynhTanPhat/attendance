import { Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router, RouterLink, RouterOutlet } from '@angular/router';
import { LucideX } from '@lucide/angular';
import { filter } from 'rxjs';
import { I18nService } from '../../i18n/i18n.service';
import { ProgressBar } from '../../../shared/ui/progress-bar/progress-bar';
import { FocusChrome } from '../focus-chrome';

// Bảng tra tĩnh, mỗi sắc thái một bộ class loại trừ nhau (không trộn class tĩnh/động cùng thuộc tính).
const TRAILING_CLASS = {
  normal: 'text-fg-muted',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
} as const;

/**
 * Khung tối giản không sidebar cho phiên tập trung: ôn thẻ, bài tập, luyện viết/phát âm, thi thử,
 * onboarding. Màn con điều khiển tiêu đề/tiến độ qua `FocusChrome`; màn nào cần xác nhận trước khi
 * rời đi thì tự gắn `canDeactivate` (nút ✕ chỉ là một liên kết thường nên guard vẫn chạy).
 */
@Component({
  selector: 'app-focus-layout',
  imports: [RouterOutlet, RouterLink, LucideX, ProgressBar],
  templateUrl: './focus-layout.html',
})
export class FocusLayout {
  protected readonly trailingClass = TRAILING_CLASS;
  protected readonly chrome = inject(FocusChrome);
  protected readonly i18n = inject(I18nService);

  constructor() {
    // Reset khung khi bắt đầu điều hướng; màn mới sẽ cấu hình lại trong constructor của nó.
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationStart),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.chrome.reset());
  }
}
