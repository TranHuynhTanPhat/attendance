import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LucideRefreshCw, LucideWifiOff } from '@lucide/angular';
import { SwUpdate } from '@angular/service-worker';
import { filter } from 'rxjs';
import { I18nService } from '../i18n/i18n.service';
import { OnlineService } from '../offline/online.service';

/**
 * Dải thông báo trạng thái ứng dụng ở đầu nội dung: đang offline (chỉ học được bài đã tải) và có phiên bản mới
 * (service worker đã tải sẵn, chờ người dùng tải lại để không tự ý ngắt bài đang học).
 */
@Component({
  selector: 'app-connectivity-banner',
  imports: [LucideWifiOff, LucideRefreshCw],
  template: `
    @if (!online.online()) {
      <p
        role="status"
        class="mb-4 flex items-center gap-2 rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn"
      >
        <svg lucideWifiOff [size]="16" class="shrink-0"></svg>
        {{ i18n.t('offline.banner') }}
      </p>
    }
    @if (updateReady()) {
      <div
        role="status"
        class="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-info-line bg-info-soft px-3 py-2 text-sm text-fg"
      >
        <svg lucideRefreshCw [size]="16" class="shrink-0 text-info"></svg>
        <span class="flex-1">{{ i18n.t('offline.update') }}</span>
        <button
          type="button"
          class="rounded-md bg-brand px-3 py-1 font-medium text-brand-fg hover:bg-brand-strong"
          (click)="reload()"
        >
          {{ i18n.t('offline.reload') }}
        </button>
      </div>
    }
  `,
  host: { class: 'block' },
})
export class ConnectivityBanner {
  protected readonly i18n = inject(I18nService);
  protected readonly online = inject(OnlineService);
  private readonly updates = inject(SwUpdate);

  protected readonly updateReady = signal(false);

  constructor() {
    if (this.updates.isEnabled) {
      this.updates.versionUpdates
        .pipe(
          filter((event) => event.type === 'VERSION_READY'),
          takeUntilDestroyed(inject(DestroyRef)),
        )
        .subscribe(() => this.updateReady.set(true));
    }
  }

  protected reload(): void {
    void this.updates.activateUpdate().finally(() => document.location.reload());
  }
}
