import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { LucideLoaderCircle, LucideRotateCcw } from '@lucide/angular';
import type HanziWriter from 'hanzi-writer';
import { ContentService } from '../../../core/content/content.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { DevicePrefsStore } from '../../../core/settings/device-prefs.store';
import { applyThemeColors, createHanziWriter } from './hanzi-writer.factory';

type LoadState = 'loading' | 'ready' | 'error';

/**
 * Animation thứ tự nét của MỘT chữ Hán (thu nhỏ, đặt ngay trong thẻ từ vựng). hanzi-writer được nạp
 * lười nên chỉ tốn băng thông khi người học mở khu "Bộ thủ + nét viết".
 */
@Component({
  selector: 'app-stroke-animation',
  imports: [LucideLoaderCircle, LucideRotateCcw],
  template: `
    <div
      class="relative rounded-lg border border-line bg-surface"
      [style.width.px]="size()"
      [style.height.px]="size()"
    >
      <div #host class="h-full w-full"></div>
      @if (state() === 'loading') {
        <span class="absolute inset-0 grid place-items-center text-fg-subtle">
          <svg lucideLoaderCircle [size]="20" class="animate-spin"></svg>
        </span>
      }
      @if (state() === 'error') {
        <span
          class="absolute inset-0 grid place-items-center px-1 text-center text-[10px] leading-tight text-fg-subtle"
        >
          {{ i18n.t('stroke.unavailable') }}
        </span>
      }
    </div>
    <button
      type="button"
      (click)="replay()"
      [disabled]="state() !== 'ready'"
      class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-fg-muted transition-colors hover:bg-surface-muted disabled:opacity-40"
    >
      <svg lucideRotateCcw [size]="12"></svg>
      {{ i18n.t('stroke.replay') }}
    </button>
  `,
  host: { class: 'inline-flex flex-col items-center gap-1' },
})
export class StrokeAnimation {
  protected readonly i18n = inject(I18nService);
  private readonly content = inject(ContentService);
  private readonly prefs = inject(DevicePrefsStore);

  readonly char = input.required<string>();
  readonly size = input(96);

  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  protected readonly state = signal<LoadState>('loading');
  private writer: HanziWriter | null = null;
  private destroyed = false;

  constructor() {
    afterNextRender(() => void this.init());
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.writer = null;
    });

    // Đổi theme sáng/tối → đổi màu nét sau khi data-theme đã được áp dụng.
    effect(() => {
      this.prefs.resolvedTheme();
      untracked(() => {
        const writer = this.writer;
        if (writer)
          requestAnimationFrame(() => applyThemeColors(writer, this.host().nativeElement));
      });
    });
  }

  replay(): void {
    void this.writer?.animateCharacter();
  }

  private async init(): Promise<void> {
    try {
      const writer = await createHanziWriter(this.host().nativeElement, this.char(), this.content, {
        width: this.size() - 2,
        height: this.size() - 2,
        onLoadCharDataError: () => this.state.set('error'),
      });
      if (this.destroyed) return;
      this.writer = writer;
      this.state.set('ready');
      void writer.animateCharacter();
    } catch {
      if (!this.destroyed) this.state.set('error');
    }
  }
}
