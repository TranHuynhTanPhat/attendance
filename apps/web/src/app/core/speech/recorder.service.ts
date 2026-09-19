import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { detectPitch, rms } from './pitch.util';
import { Frame } from './tone.util';

export type RecorderState =
  | 'idle'
  | 'requesting'
  | 'recording'
  /** Người dùng (hoặc trình duyệt) từ chối quyền micro. */
  | 'denied'
  | 'no-device'
  /** Trang không chạy trên HTTPS/localhost nên trình duyệt không cấp micro. */
  | 'insecure'
  | 'unsupported'
  | 'error';

export interface Recording {
  /** Các khung phân tích (~mỗi lần vẽ màn hình): năng lượng + cao độ. */
  frames: Frame[];
  durationMs: number;
  /** Blob URL để nghe lại; null khi trình duyệt không có MediaRecorder hoặc không định dạng nào dùng được. */
  playbackUrl: string | null;
}

/** Số vạch của sóng âm trực tiếp. */
export const LIVE_BARS = 40;
const FFT_SIZE = 2048;
/** Dưới mức này coi là im lặng, không dò cao độ (tiếng ồn nền của phòng thường < 0.005). */
export const MIN_RMS = 0.005;
/** RMS được đổi sang 0–1 cho vạch báo mức âm: 0.15 ≈ giọng nói to rõ. */
const LEVEL_FULL_SCALE = 0.15;
/** Thêm một vạch mỗi ngần này khung hình (~20 vạch/giây ở 60Hz → cửa sổ ~2 giây). */
const FRAMES_PER_BAR = 3;
/** Thử theo thứ tự: Chrome/Firefox ra webm, Safari ra mp4. */
const PLAYBACK_TYPES = [
  'audio/webm;codecs=opus',
  'audio/mp4',
  'audio/webm',
  'audio/ogg;codecs=opus',
];

type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext };

/** Đổi lỗi của getUserMedia thành trạng thái để giao diện hiện đúng hướng dẫn. */
export function mediaErrorState(error: unknown): RecorderState {
  const name = (error as { name?: string } | null)?.name;
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'denied';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'no-device';
    default:
      return 'error';
  }
}

interface Session {
  context: AudioContext;
  stream: MediaStream;
  analyser: AnalyserNode;
  recorder: MediaRecorder | null;
  chunks: Blob[];
  frames: Frame[];
  startedAt: number;
  raf: number;
}

/**
 * Ghi âm + phân tích cao độ theo thời gian thực. Cố ý KHÔNG dùng `decodeAudioData` cho giọng người học:
 * cao độ tính thẳng từ khung `AnalyserNode` khi đang nói; `MediaRecorder` chỉ để nghe lại.
 * Tắt echoCancellation / noiseSuppression / autoGainControl vì chúng bóp méo đường cao độ và mức năng lượng.
 *
 * KHÔNG `providedIn: 'root'`: cấp ở `providers` của màn hình dùng nó, để micro và AudioContext được giải phóng
 * ngay khi rời màn (nếu không, chấm đỏ "đang dùng micro" của trình duyệt vẫn sáng).
 */
@Injectable()
export class RecorderService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly state = signal<RecorderState>('idle');
  /** Mức âm hiện tại 0–1. */
  readonly level = signal(0);
  /** Các mức gần nhất (cũ → mới) để vẽ sóng âm trực tiếp. */
  readonly recent = signal<number[]>([]);
  readonly elapsedMs = signal(0);
  /** Lần ghi vừa xong; null khi chưa có hoặc đã bỏ. */
  readonly recording = signal<Recording | null>(null);

  private session: Session | null = null;
  private destroyed = false;
  private readonly onVisibility = () => {
    if (document.hidden) void this.stop();
  };

  constructor() {
    // Biết ngay khi vào màn (không đợi bấm ghi) để giao diện báo và khoá nút từ đầu.
    const unavailable = this.unavailableReason();
    if (unavailable) this.state.set(unavailable);
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.cancel();
      this.discard();
    });
  }

  /** Bắt đầu ghi; tự dừng sau `maxMs`. Gọi trong xử lý bấm nút (Safari chỉ cho AudioContext chạy khi do người dùng kích hoạt). */
  async start(maxMs = 6000): Promise<void> {
    if (this.state() === 'requesting' || this.state() === 'recording') return;
    this.discard();

    const unavailable = this.unavailableReason();
    if (unavailable) return this.state.set(unavailable);
    const Context = (window.AudioContext ??
      (window as WebkitWindow).webkitAudioContext) as typeof AudioContext;

    this.state.set('requesting');
    const context = new Context();
    void context.resume().catch(() => undefined);

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
      });
    } catch (error) {
      void context.close();
      this.state.set(mediaErrorState(error));
      return;
    }
    // Rời màn trong lúc chờ cấp quyền: nhả micro ngay, không bắt đầu ghi.
    if (this.destroyed) {
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
      return;
    }

    const analyser = context.createAnalyser();
    analyser.fftSize = FFT_SIZE;
    context.createMediaStreamSource(stream).connect(analyser); // không nối ra loa: tránh hú
    const recorder = this.createMediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder?.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    });
    recorder?.start();

    const session: Session = {
      context,
      stream,
      analyser,
      recorder,
      chunks,
      frames: [],
      startedAt: performance.now(),
      raf: 0,
    };
    this.session = session;
    this.level.set(0);
    this.recent.set([]);
    this.elapsedMs.set(0);
    this.state.set('recording');
    document.addEventListener('visibilitychange', this.onVisibility);

    const buffer = new Float32Array(analyser.fftSize);
    let frameCount = 0;
    const tick = () => {
      if (this.session !== session) return;
      analyser.getFloatTimeDomainData(buffer);
      const t = performance.now() - session.startedAt;
      const energy = rms(buffer);
      const pitch = energy >= MIN_RMS ? detectPitch(buffer, context.sampleRate) : null;
      session.frames.push({ t, rms: energy, f0: pitch?.f0 ?? null });

      const level = Math.min(1, energy / LEVEL_FULL_SCALE);
      this.level.set(level);
      this.elapsedMs.set(t);
      if (frameCount++ % FRAMES_PER_BAR === 0) {
        this.recent.update((bars) => [...bars.slice(-(LIVE_BARS - 1)), level]);
      }
      if (t >= maxMs) void this.stop();
      else session.raf = requestAnimationFrame(tick);
    };
    session.raf = requestAnimationFrame(tick);
  }

  /** Dừng ghi và đặt kết quả vào `recording`. Gọi lại khi đã dừng là no-op. */
  async stop(): Promise<void> {
    const session = this.session;
    if (!session) return;
    this.session = null; // đặt ngay: các lần gọi chồng (bấm dừng đúng lúc hết giờ) chỉ chạy một lần
    cancelAnimationFrame(session.raf);
    const durationMs = performance.now() - session.startedAt;

    const blob = await this.finishRecorder(session);
    this.release(session);
    this.level.set(0);

    if (this.destroyed) return;
    this.recording.set({
      frames: session.frames,
      durationMs,
      playbackUrl: blob ? URL.createObjectURL(blob) : null,
    });
    this.state.set('idle');
  }

  /** Huỷ lần ghi đang chạy, không lưu kết quả. */
  cancel(): void {
    const session = this.session;
    if (!session) return;
    this.session = null;
    cancelAnimationFrame(session.raf);
    try {
      if (session.recorder?.state !== 'inactive') session.recorder?.stop();
    } catch {
      /* MediaRecorder đã dừng */
    }
    this.release(session);
    this.level.set(0);
    if (!this.destroyed) this.state.set('idle');
  }

  /** Bỏ kết quả cũ và thu hồi Blob URL. Không đổi `state`: các trạng thái lỗi (từ chối quyền, không HTTPS…) vẫn còn hiệu lực. */
  discard(): void {
    const current = this.recording();
    if (current?.playbackUrl) URL.revokeObjectURL(current.playbackUrl);
    this.recording.set(null);
  }

  /** Lý do chắc chắn KHÔNG ghi được trong môi trường này (khác với bị từ chối quyền — cái đó chỉ biết sau khi xin). */
  private unavailableReason(): 'insecure' | 'unsupported' | null {
    if (!this.isBrowser) return 'unsupported';
    if (!window.isSecureContext) return 'insecure';
    const hasContext = !!(window.AudioContext ?? (window as WebkitWindow).webkitAudioContext);
    return hasContext && !!navigator.mediaDevices?.getUserMedia ? null : 'unsupported';
  }

  private release(session: Session): void {
    document.removeEventListener('visibilitychange', this.onVisibility);
    session.stream.getTracks().forEach((track) => track.stop());
    void session.context.close().catch(() => undefined);
  }

  private createMediaRecorder(stream: MediaStream): MediaRecorder | null {
    if (typeof MediaRecorder === 'undefined') return null;
    try {
      const mimeType = PLAYBACK_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      return mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    } catch {
      return null;
    }
  }

  /** Chờ MediaRecorder đẩy nốt dữ liệu rồi gom thành Blob. Quá 1,5 giây thì bỏ qua phần nghe lại (vẫn chấm được). */
  private finishRecorder(session: Session): Promise<Blob | null> {
    const { recorder, chunks } = session;
    const toBlob = () =>
      chunks.length > 0 ? new Blob(chunks, { type: recorder?.mimeType }) : null;
    if (!recorder || recorder.state === 'inactive') return Promise.resolve(toBlob());
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), 1500);
      recorder.addEventListener(
        'stop',
        () => {
          clearTimeout(timer);
          resolve(toBlob());
        },
        { once: true },
      );
      try {
        recorder.stop();
      } catch {
        clearTimeout(timer);
        resolve(null);
      }
    });
  }
}
