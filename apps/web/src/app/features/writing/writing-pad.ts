import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { LucideLoaderCircle, LucidePlay, LucideRotateCcw } from '@lucide/angular';
import type HanziWriter from 'hanzi-writer';
import { ContentService } from '../../core/content/content.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { DevicePrefsStore } from '../../core/settings/device-prefs.store';
import { Button } from '../../shared/ui/button/button';
import { applyThemeColors, createHanziWriter } from '../../shared/ui/learning/hanzi-writer.factory';
import { HanziText } from '../../shared/ui/learning/hanzi-text';
import { Segmented, SegmentedOption } from '../../shared/ui/segmented/segmented';

export type WritingMode = 'trace' | 'free';
type LoadState = 'loading' | 'ready' | 'error';
type Status = 'start' | 'ok' | 'bad' | 'done';

// Bảng tra tĩnh (không trộn class tĩnh/động cùng thuộc tính).
const FRAME_CLASS = {
  idle: 'border-line',
  ok: 'border-ok',
  bad: 'border-danger',
} as const;

/**
 * Khung viết một chữ Hán: canvas vuông có lưới mờ chuẩn tỷ lệ; chế độ "đồ theo" hiện chữ mẫu mờ, "tự viết"
 * thì không. Mỗi nét được chấm NGAY khi nhấc bút: khung xanh nếu đúng, đỏ + rung nhẹ nếu sai nét/thứ tự.
 * Nút "xem lại nét mẫu" luôn hiện (không giấu trong menu phụ).
 */
@Component({
  selector: 'app-writing-pad',
  imports: [Segmented, Button, HanziText, LucidePlay, LucideRotateCcw, LucideLoaderCircle],
  templateUrl: './writing-pad.html',
  host: { class: 'block' },
})
export class WritingPad implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly content = inject(ContentService);
  private readonly prefs = inject(DevicePrefsStore);

  readonly char = input.required<string>();
  /** Chế độ lúc mở: `trace` (nét mờ) hoặc `free` (không nét mờ). Người học vẫn đổi được bằng bộ chọn. */
  readonly startMode = input<WritingMode>('trace');
  /** Hiện chữ mẫu lớn phía trên khung (chế độ chép lại). */
  readonly showModel = input(false);
  /** Phát ra tổng số lần viết sai khi hoàn thành chữ. */
  readonly completed = output<number>();

  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  protected readonly mode = signal<WritingMode>('trace');
  protected readonly state = signal<LoadState>('loading');
  protected readonly status = signal<Status>('start');
  protected readonly flash = signal<'ok' | 'bad' | null>(null);
  protected readonly mistakes = signal(0);
  protected readonly strokeHint = signal(0);

  private writer: HanziWriter | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | undefined;
  private destroyed = false;

  protected readonly modeOptions = computed<SegmentedOption<WritingMode>[]>(() => [
    { value: 'trace', label: this.i18n.t('writing.trace') },
    { value: 'free', label: this.i18n.t('writing.free') },
  ]);
  protected readonly frameClass = computed(() => FRAME_CLASS[this.flash() ?? 'idle']);
  protected readonly message = computed(() => {
    switch (this.status()) {
      case 'ok':
        return this.i18n.t('writing.ok');
      case 'bad':
        return this.i18n.t('writing.mistake', { n: this.strokeHint() });
      case 'done':
        return this.i18n.t('writing.done', { n: this.mistakes() });
      default:
        return this.i18n.t('writing.start');
    }
  });

  ngOnInit(): void {
    this.mode.set(this.startMode());
  }

  constructor() {
    afterNextRender(() => void this.init());
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      clearTimeout(this.flashTimer);
      this.writer?.cancelQuiz();
      this.writer = null;
    });

    effect(() => {
      this.prefs.resolvedTheme();
      untracked(() => {
        const writer = this.writer;
        if (writer)
          requestAnimationFrame(() => applyThemeColors(writer, this.host().nativeElement));
      });
    });
  }

  protected setMode(mode: WritingMode): void {
    this.mode.set(mode);
    if (!this.writer) return;
    if (mode === 'trace') void this.writer.showOutline();
    else void this.writer.hideOutline();
    this.startQuiz();
  }

  protected restart(): void {
    this.startQuiz();
  }

  /** Xem lại animation nét mẫu rồi tự vào lại chế độ viết. */
  protected async replay(): Promise<void> {
    const writer = this.writer;
    if (!writer) return;
    writer.cancelQuiz();
    await writer.animateCharacter();
    if (!this.destroyed) this.startQuiz();
  }

  private async init(): Promise<void> {
    try {
      const size = Math.round(this.host().nativeElement.clientWidth) || 320;
      const writer = await createHanziWriter(this.host().nativeElement, this.char(), this.content, {
        width: size,
        height: size,
        padding: 14,
        showOutline: this.mode() === 'trace',
        showCharacter: false,
        onLoadCharDataError: () => this.state.set('error'),
      });
      if (this.destroyed) return;
      this.writer = writer;
      this.state.set('ready');
      this.startQuiz();
    } catch {
      if (!this.destroyed) this.state.set('error');
    }
  }

  private startQuiz(): void {
    if (!this.writer) return;
    this.mistakes.set(0);
    this.status.set('start');
    void this.writer.quiz({
      leniency: 1,
      showHintAfterMisses: 3,
      highlightOnComplete: true,
      onCorrectStroke: () => {
        this.status.set('ok');
        this.flashFor('ok');
      },
      onMistake: (data) => {
        this.mistakes.update((n) => n + 1);
        this.strokeHint.set(data.strokeNum + 1);
        this.status.set('bad');
        this.flashFor('bad');
      },
      onComplete: ({ totalMistakes }) => {
        this.status.set('done');
        this.completed.emit(totalMistakes);
      },
    });
  }

  private flashFor(kind: 'ok' | 'bad'): void {
    clearTimeout(this.flashTimer);
    this.flash.set(kind);
    this.flashTimer = setTimeout(() => this.flash.set(null), 450);
  }
}
