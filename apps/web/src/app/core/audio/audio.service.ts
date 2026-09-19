import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { AudioRef } from '../models/learning/content.model';
import { AUDIO_SOURCE_RESOLVER } from './audio-source';
import { chunkForSpeech, pickZhVoice } from './tts.util';

export type AudioStatus = 'idle' | 'loading' | 'playing' | 'error';
/** ended: phát hết · stopped: bị dừng/thay bằng âm khác · error: không phát được. */
export type PlayOutcome = 'ended' | 'stopped' | 'error';

/** Tốc độ của nút "chậm" khi không có file bản chậm riêng. */
export const SLOW_RATE = 0.6;

export interface PlayOptions {
  /** Dùng bản đọc chậm: ưu tiên `slowUrl`, không có thì phát ở tốc độ SLOW_RATE. */
  slow?: boolean;
  /** Hệ số tốc độ khi không `slow` (0.75 / 1 / 1.25 ở màn hội thoại). */
  speed?: number;
}

export interface SequenceItem {
  key: string;
  ref: AudioRef;
}

export interface SequenceOptions {
  speed: number;
  startAt?: number;
  onLine?: (index: number) => void;
  /** Gọi đúng một lần khi kết thúc, dù là phát hết hay bị huỷ. */
  onEnd?: () => void;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Phát âm thanh: file thật (`url`) hoặc TTS zh-CN của trình duyệt làm phương án dự phòng.
 * - Chỉ một âm thanh phát tại một thời điểm; phát cái mới sẽ dừng cái cũ.
 * - Trạng thái theo từng `key` (idle/loading/playing/error) để nút loa quay/báo lỗi thay vì im lặng.
 * Mọi tác động lên trình duyệt đều ở sau kiểm tra nền tảng (an toàn với SSR).
 */
@Injectable({ providedIn: 'root' })
export class AudioService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly hasSpeech = this.isBrowser && 'speechSynthesis' in window;
  private readonly resolveSource = inject(AUDIO_SOURCE_RESOLVER);

  private readonly statuses = signal<Record<string, AudioStatus>>({});
  private readonly voices = signal<SpeechSynthesisVoice[]>([]);
  private readonly voicesSettled = signal(false);

  /** false khi thiết bị chắc chắn không có giọng tiếng Trung (chỉ kết luận sau khi danh sách giọng đã tải). */
  readonly ttsAvailable = computed(() => {
    if (!this.hasSpeech) return false;
    return this.voicesSettled() ? pickZhVoice(this.voices()) !== null : true;
  });

  private cancelCurrent: (() => void) | null = null;
  private utterance: SpeechSynthesisUtterance | null = null; // giữ tham chiếu: Chrome có thể GC utterance làm mất sự kiện `end`

  constructor() {
    if (this.hasSpeech) {
      const load = () => {
        const list = speechSynthesis.getVoices();
        this.voices.set(list);
        if (list.length > 0) this.voicesSettled.set(true);
      };
      load();
      speechSynthesis.addEventListener('voiceschanged', load);
      // Firefox/Safari có thể không bắn `voiceschanged`: sau 2 giây coi như danh sách đã ổn định.
      setTimeout(() => this.voicesSettled.set(true), 2000);
    }
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /** Trạng thái phát của một nguồn; đọc trong template sẽ tự cập nhật khi đổi. */
  statusOf(key: string): AudioStatus {
    return this.statuses()[key] ?? 'idle';
  }

  /** Có phát được nguồn này không (có file, hoặc có TTS và thiết bị có giọng zh). */
  canPlay(ref: AudioRef): boolean {
    return !!ref.url || (!!ref.tts && this.ttsAvailable());
  }

  stop(): void {
    this.cancelCurrent?.();
    if (this.hasSpeech) speechSynthesis.cancel();
  }

  async play(key: string, ref: AudioRef, options: PlayOptions = {}): Promise<PlayOutcome> {
    if (!this.isBrowser) return 'error';
    this.stop();

    const rate = options.slow ? (ref.slowUrl ? 1 : SLOW_RATE) : (options.speed ?? 1);
    const fileUrl = options.slow && ref.slowUrl ? ref.slowUrl : ref.url;
    this.setStatus(key, 'loading');

    return new Promise<PlayOutcome>((resolve) => {
      let settled = false;
      const finish = (outcome: PlayOutcome) => {
        if (settled) return;
        settled = true;
        this.cancelCurrent = null;
        this.setStatus(key, outcome === 'error' ? 'error' : 'idle');
        resolve(outcome);
      };

      const speakTts = () => {
        if (!ref.tts || !this.hasSpeech || !this.ttsAvailable()) return finish('error');
        this.speak(ref.tts.text, rate, {
          onStart: () => this.setStatus(key, 'playing'),
          onEnd: () => finish('ended'),
          onError: (cancelled) => finish(cancelled ? 'stopped' : 'error'),
        });
        this.cancelCurrent = () => finish('stopped');
      };

      if (!fileUrl) return speakTts();

      // Nguồn có thể là bản đã tải về máy (blob URL) nên phải tra bất đồng bộ; trong lúc chờ `stop()` vẫn huỷ được.
      this.cancelCurrent = () => finish('stopped');
      void this.resolveSource(fileUrl)
        .catch(() => fileUrl)
        .then((source) => {
          if (settled) return;
          const media = new Audio(source);
          media.playbackRate = rate;
          media.preservesPitch = true;
          media.addEventListener('waiting', () => this.setStatus(key, 'loading'));
          media.addEventListener('playing', () => this.setStatus(key, 'playing'));
          media.addEventListener('ended', () => finish('ended'));
          media.addEventListener('error', () => (ref.tts ? speakTts() : finish('error')));
          this.cancelCurrent = () => {
            media.pause();
            finish('stopped');
          };
          media.play().catch(() => (ref.tts ? speakTts() : finish('error')));
        });
    });
  }

  /** Phát lần lượt nhiều nguồn (hội thoại "phát tất cả"), báo dòng đang đọc qua `onLine`. */
  sequence(items: SequenceItem[], options: SequenceOptions): { cancel(): void } {
    let cancelled = false;
    void (async () => {
      try {
        for (let i = options.startAt ?? 0; i < items.length && !cancelled; i++) {
          options.onLine?.(i);
          const outcome = await this.play(items[i].key, items[i].ref, { speed: options.speed });
          if (cancelled || outcome === 'stopped') break;
          await sleep(250);
        }
      } finally {
        options.onEnd?.();
      }
    })();
    return {
      cancel: () => {
        cancelled = true;
        this.stop();
      },
    };
  }

  private speak(
    text: string,
    rate: number,
    handlers: { onStart(): void; onEnd(): void; onError(cancelled: boolean): void },
  ): void {
    const voice = pickZhVoice(this.voices());
    const chunks = chunkForSpeech(text);
    let index = 0;

    const next = () => {
      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      utterance.lang = 'zh-CN';
      utterance.rate = rate;
      if (voice) utterance.voice = voice;
      utterance.onstart = () => handlers.onStart();
      utterance.onend = () => {
        index++;
        if (index < chunks.length) next();
        else handlers.onEnd();
      };
      utterance.onerror = (e) =>
        handlers.onError(e.error === 'canceled' || e.error === 'interrupted');
      this.utterance = utterance;
      speechSynthesis.speak(utterance);
    };

    if (chunks.length === 0) return handlers.onEnd();
    next();
  }

  private setStatus(key: string, status: AudioStatus): void {
    this.statuses.update((current) => {
      if ((current[key] ?? 'idle') === status) return current;
      const next = { ...current };
      if (status === 'idle') delete next[key];
      else next[key] = status;
      return next;
    });
  }
}
