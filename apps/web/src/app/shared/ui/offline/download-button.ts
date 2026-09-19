import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import {
  LucideCircleCheck,
  LucideDownload,
  LucideLoaderCircle,
  LucideRefreshCw,
  LucideTriangleAlert,
} from '@lucide/angular';
import { I18nKey } from '../../../core/i18n/dict.vi';
import { I18nService } from '../../../core/i18n/i18n.service';
import {
  DownloadFailure,
  DownloadManager,
  PackStatus,
} from '../../../core/offline/download-manager';
import { OnlineService } from '../../../core/offline/online.service';
import { formatBytes } from '../../../core/utils/format-bytes.util';
import { Button } from '../button/button';
import { ConfirmService } from '../confirm-dialog/confirm.service';

const FAILURE_KEY: Record<DownloadFailure, I18nKey> = {
  network: 'offline.dl.failed.network',
  storage: 'offline.dl.failed.storage',
  invalid: 'offline.dl.failed.invalid',
};

// Bảng tra tĩnh cho Tailwind. Trạng thái luôn có biểu tượng khác nhau (+ chữ ở bản đầy đủ), màu chỉ là tín hiệu phụ.
const ICON_TONE: Record<PackStatus | 'failed', string> = {
  none: 'border-line bg-surface text-fg-muted',
  downloading: 'border-brand bg-brand-soft text-brand-text',
  ready: 'border-line bg-surface text-ok',
  outdated: 'border-warn-line bg-warn-soft text-warn',
  failed: 'border-danger-line bg-danger-soft text-danger',
};

/**
 * Nút tải nội dung để học ngoại tuyến: một bài (`lessonId`), cả cấp (`lessonIds`) hoặc một đề thi thử (`mockId`).
 * Trạng thái: chưa tải · đang tải (bấm để huỷ) · đã tải (bấm để xoá, có xác nhận) · có bản mới (bấm để cập nhật) · lỗi.
 * `icon` cho hàng danh sách (nút tròn); `full` cho tiêu đề trang (nhãn chữ + dung lượng).
 * Không hiện khi trình duyệt không cho lưu ngoại tuyến. Không bấm tải được khi đang offline.
 */
@Component({
  selector: 'app-download-button',
  imports: [
    NgTemplateOutlet,
    Button,
    LucideDownload,
    LucideCircleCheck,
    LucideLoaderCircle,
    LucideRefreshCw,
    LucideTriangleAlert,
  ],
  template: `
    @if (manager.available()) {
      @if (variant() === 'icon') {
        <button
          type="button"
          class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors hover:brightness-95"
          [class]="iconClass()"
          [class.cursor-not-allowed]="blocked()"
          [class.opacity-50]="blocked()"
          [attr.aria-disabled]="blocked() ? 'true' : null"
          [attr.aria-label]="label()"
          [title]="label()"
          (click)="press()"
        >
          <ng-container [ngTemplateOutlet]="icon" />
        </button>
      } @else {
        <div class="space-y-1.5">
          <button
            appButton
            type="button"
            [variant]="status() === 'ready' ? 'secondary' : 'primary'"
            size="sm"
            [class.opacity-50]="blocked()"
            [attr.aria-disabled]="blocked() ? 'true' : null"
            (click)="press()"
          >
            <ng-container [ngTemplateOutlet]="icon" />
            {{ label() }}
          </button>
          @if (failureText(); as text) {
            <p role="alert" class="text-sm text-danger">{{ text }}</p>
          } @else if (blocked()) {
            <p class="text-sm text-fg-muted">{{ i18n.t('offline.dl.needOnline') }}</p>
          }
        </div>
      }
    }

    <ng-template #icon>
      @switch (shown()) {
        @case ('downloading') {
          <svg lucideLoaderCircle [size]="18" class="animate-spin"></svg>
        }
        @case ('ready') {
          <svg lucideCircleCheck [size]="18"></svg>
        }
        @case ('outdated') {
          <svg lucideRefreshCw [size]="18"></svg>
        }
        @case ('failed') {
          <svg lucideTriangleAlert [size]="18"></svg>
        }
        @default {
          <svg lucideDownload [size]="18"></svg>
        }
      }
    </ng-template>
  `,
  host: { class: 'inline-block' },
})
export class DownloadButton {
  protected readonly manager = inject(DownloadManager);
  protected readonly i18n = inject(I18nService);
  private readonly online = inject(OnlineService);
  private readonly confirm = inject(ConfirmService);

  /** Một bài. */
  readonly lessonId = input('');
  /** Cả cấp (nhiều bài); ưu tiên hơn `lessonId` khi có. */
  readonly lessonIds = input<readonly string[]>([]);
  /** Một đề thi thử; ưu tiên hơn cả `lessonId`/`lessonIds` khi có. */
  readonly mockId = input('');
  readonly variant = input<'icon' | 'full'>('icon');
  /** Tên bài, đọc kèm nhãn cho trình đọc màn hình. */
  readonly subject = input('');

  private readonly ids = computed(() =>
    this.lessonIds().length > 0 ? this.lessonIds() : [this.lessonId()],
  );
  private readonly isMock = computed(() => this.mockId() !== '');
  protected readonly isLevel = computed(() => !this.isMock() && this.lessonIds().length > 1);
  private readonly lessons = computed(() => this.ids().map((id) => ({ id })));

  protected readonly status = computed<PackStatus>(() =>
    this.isMock()
      ? this.manager.statusOfMock(this.mockId())
      : this.manager.levelStatus(this.lessons()),
  );
  private readonly failure = computed(() =>
    this.isMock()
      ? this.manager.failureOfMock(this.mockId())
      : (this.ids()
          .map((id) => this.manager.failureOf(id))
          .find((f) => f !== null) ?? null),
  );
  /** Trạng thái để vẽ: lỗi (khi không đang tải) thắng trạng thái "chưa tải". */
  protected readonly shown = computed<PackStatus | 'failed'>(() =>
    this.status() !== 'downloading' && this.status() !== 'ready' && this.failure()
      ? 'failed'
      : this.status(),
  );
  protected readonly bytes = computed(() =>
    this.isMock()
      ? this.manager.bytesOfMock(this.mockId())
      : this.ids().reduce((sum, id) => sum + this.manager.bytesOf(id), 0),
  );
  protected readonly blocked = computed(
    () => !this.online.online() && (this.status() === 'none' || this.status() === 'outdated'),
  );
  protected readonly failureText = computed(() => {
    const failure = this.failure();
    return failure && this.status() !== 'downloading' ? this.i18n.t(FAILURE_KEY[failure]) : null;
  });
  protected readonly iconClass = computed(() => ICON_TONE[this.shown()]);

  protected readonly label = computed(() => {
    const level = this.isLevel();
    let text: string;
    switch (this.shown()) {
      case 'downloading': {
        const progress = this.isMock()
          ? this.manager.progressOfMock(this.mockId())
          : this.manager.progressOf(this.ids()[0]);
        const done = level
          ? this.ids().filter((id) => this.manager.statusOf(id) === 'ready').length
          : (progress?.done ?? 0);
        const total = level ? this.ids().length : (progress?.total ?? 0);
        // Chưa biết tổng (đang lấy danh sách file / xếp hàng): hiện nhãn hành động thay vì "0/0".
        text =
          total === 0
            ? this.i18n.t('offline.dl.cancel')
            : this.i18n.t(level ? 'offline.level.downloading' : 'offline.dl.downloading', {
                done,
                total,
              });
        break;
      }
      case 'ready':
        text = this.i18n.t(level ? 'offline.level.ready' : 'offline.dl.ready', {
          size: formatBytes(this.bytes(), this.i18n.locale()),
        });
        break;
      case 'outdated':
        text = this.i18n.t(level ? 'offline.level.outdated' : 'offline.dl.outdated');
        break;
      case 'failed':
        text = this.i18n.t('offline.dl.retry');
        break;
      default:
        text = this.i18n.t(level ? 'offline.level.none' : 'offline.dl.none');
    }
    return this.subject() ? `${text}: ${this.subject()}` : text;
  });

  protected async press(): Promise<void> {
    if (this.blocked()) return;
    const level = this.isLevel();
    const mock = this.isMock();
    switch (this.status()) {
      case 'downloading':
        if (mock) this.manager.cancelMock(this.mockId());
        else this.manager.cancelLevel(this.lessons());
        return;
      case 'ready': {
        const accepted = await this.confirm.ask({
          title: this.i18n.t('offline.dl.removeTitle'),
          message: this.i18n.t(
            mock
              ? 'offline.mock.removeMessage'
              : level
                ? 'offline.level.removeMessage'
                : 'offline.dl.removeMessage',
          ),
          confirmLabel: this.i18n.t('offline.dl.remove.confirm'),
          tone: 'danger',
        });
        if (!accepted) return;
        if (mock) await this.manager.removeMock(this.mockId());
        else for (const id of this.ids()) await this.manager.remove(id);
        return;
      }
      default:
        if (mock) await this.manager.downloadMock(this.mockId());
        else
          await (level
            ? this.manager.downloadLevel(this.lessons())
            : this.manager.download(this.ids()[0]));
    }
  }
}
