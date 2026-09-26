import { Component, computed, inject, input, output } from '@angular/core';
import {
  LucideLoaderCircle,
  LucideTriangleAlert,
  LucideTurtle,
  LucideVolume2,
} from '@lucide/angular';
import { AudioService } from '../../../core/audio/audio.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { AudioRef } from '../../../core/models/learning/content.model';

export type AudioButtonSize = 'sm' | 'md' | 'lg';

const SIZE_CLASS: Record<AudioButtonSize, string> = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-20 w-20',
};
const ICON_SIZE: Record<AudioButtonSize, number> = { sm: 16, md: 20, lg: 36 };

/**
 * Nút loa với trạng thái rõ ràng: quay khi đang tải, đang phát có viền nổi, báo lỗi khi không phát được,
 * vô hiệu hoá khi thiết bị không có giọng tiếng Trung. `slow` = nút 🐢 (bản đọc chậm).
 * `audioKey` phải duy nhất cho mỗi nguồn để trạng thái không lẫn giữa các nút.
 */
@Component({
  selector: 'app-audio-button',
  imports: [LucideVolume2, LucideTurtle, LucideLoaderCircle, LucideTriangleAlert],
  template: `
    <button
      type="button"
      (click)="toggle()"
      [disabled]="!playable()"
      [attr.aria-label]="label()"
      [attr.aria-busy]="status() === 'loading'"
      [title]="hint()"
      class="inline-flex shrink-0 items-center justify-center rounded-full border transition-colors hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
      [class]="sizeClass()"
      [class.border-brand]="status() === 'playing'"
      [class.bg-brand-soft]="status() === 'playing'"
      [class.text-brand-text]="status() === 'playing'"
      [class.border-danger-line]="status() === 'error'"
      [class.bg-danger-soft]="status() === 'error'"
      [class.text-danger]="status() === 'error'"
      [class.border-line]="status() === 'idle' || status() === 'loading'"
      [class.bg-surface]="status() === 'idle' || status() === 'loading'"
      [class.text-fg-muted]="status() === 'idle' || status() === 'loading'"
    >
      @switch (status()) {
        @case ('loading') {
          <svg lucideLoaderCircle [size]="iconSize()" class="animate-spin"></svg>
        }
        @case ('error') {
          <svg lucideTriangleAlert [size]="iconSize()"></svg>
        }
        @default {
          @if (slow()) {
            <svg lucideTurtle [size]="iconSize()"></svg>
          } @else {
            <svg lucideVolume2 [size]="iconSize()"></svg>
          }
        }
      }
    </button>
  `,
  host: { class: 'inline-flex' },
})
export class AudioButton {
  private readonly audio = inject(AudioService);
  private readonly i18n = inject(I18nService);

  readonly ref = input.required<AudioRef>();
  readonly audioKey = input.required<string>();
  readonly slow = input(false);
  /** Hệ số tốc độ khi KHÔNG phải nút "chậm" (0.75 = chậm hơn 25%). Nút "chậm" có tốc độ riêng nên bỏ qua giá trị này. */
  readonly speed = input(1);
  readonly size = input<AudioButtonSize>('md');
  /** Nhãn đọc cho trình đọc màn hình, vd tên từ đang phát. */
  readonly subject = input('');
  /** Phát ra NGAY TRƯỚC khi bắt đầu phát (không phát khi bấm để dừng) — nơi dùng dừng nguồn âm khác đang chạy. */
  readonly started = output<void>();

  private readonly fullKey = computed(() => `${this.audioKey()}${this.slow() ? ':slow' : ''}`);
  protected readonly status = computed(() => this.audio.statusOf(this.fullKey()));
  protected readonly playable = computed(() => this.audio.canPlay(this.ref()));
  protected readonly sizeClass = computed(() => SIZE_CLASS[this.size()]);
  protected readonly iconSize = computed(() => ICON_SIZE[this.size()]);

  protected readonly label = computed(() => {
    const action = this.i18n.t(this.slow() ? 'audio.playSlow' : 'audio.play');
    return this.subject() ? `${action}: ${this.subject()}` : action;
  });
  protected readonly hint = computed(() => {
    if (!this.playable()) return this.i18n.t('audio.unavailable');
    return this.status() === 'error' ? this.i18n.t('audio.error') : this.label();
  });

  protected toggle(): void {
    if (this.status() === 'playing' || this.status() === 'loading') {
      this.audio.stop();
    } else {
      this.started.emit();
      void this.audio.play(this.fullKey(), this.ref(), { slow: this.slow(), speed: this.speed() });
    }
  }
}
