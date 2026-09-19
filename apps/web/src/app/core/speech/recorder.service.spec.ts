import { TestBed } from '@angular/core/testing';
import { RecorderService, mediaErrorState } from './recorder.service';

const SAMPLE_RATE = 44100;

/** Micro giả: ghi lại việc nhả track và đóng AudioContext — thứ không thể kiểm bằng micro thật. */
function setup(
  options: { secure?: boolean; hasMediaDevices?: boolean; sineHz?: number | null } = {},
) {
  const { secure = true, hasMediaDevices = true } = options;
  const sineHz = options.sineHz === undefined ? 200 : options.sineHz;

  const track = { stop: vi.fn() };
  const stream = { getTracks: () => [track] } as unknown as MediaStream;
  const contexts: { close: ReturnType<typeof vi.fn> }[] = [];
  const getUserMedia = vi.fn(() => Promise.resolve(stream));

  class FakeAudioContext {
    sampleRate = SAMPLE_RATE;
    resume = vi.fn(() => Promise.resolve());
    close = vi.fn(() => Promise.resolve());
    constructor() {
      contexts.push(this);
    }
    createMediaStreamSource() {
      return { connect: vi.fn() };
    }
    createAnalyser() {
      return {
        fftSize: 2048,
        getFloatTimeDomainData(buffer: Float32Array) {
          for (let i = 0; i < buffer.length; i++) {
            buffer[i] =
              sineHz === null ? 0 : 0.3 * Math.sin((2 * Math.PI * sineHz * i) / SAMPLE_RATE);
          }
        },
      };
    }
  }

  // requestAnimationFrame / performance.now điều khiển bằng tay để bước từng khung.
  let now = 1000;
  let queue: (() => void)[] = [];
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => queue.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => (queue = []));
  vi.stubGlobal('AudioContext', FakeAudioContext);
  Object.defineProperty(window, 'isSecureContext', { value: secure, configurable: true });
  Object.defineProperty(navigator, 'mediaDevices', {
    value: hasMediaDevices ? { getUserMedia } : undefined,
    configurable: true,
  });

  const step = (ms = 16) => {
    now += ms;
    const callbacks = queue;
    queue = [];
    callbacks.forEach((cb) => cb());
  };
  const service = TestBed.inject(RecorderService);
  return { service, track, contexts, getUserMedia, step, stream };
}

describe('mediaErrorState', () => {
  it('ánh xạ lỗi getUserMedia sang trạng thái để hiện đúng hướng dẫn', () => {
    expect(mediaErrorState({ name: 'NotAllowedError' })).toBe('denied');
    expect(mediaErrorState({ name: 'SecurityError' })).toBe('denied');
    expect(mediaErrorState({ name: 'NotFoundError' })).toBe('no-device');
    expect(mediaErrorState({ name: 'NotReadableError' })).toBe('error'); // micro đang bị ứng dụng khác chiếm
    expect(mediaErrorState(new Error('lạ'))).toBe('error');
    expect(mediaErrorState(null)).toBe('error');
  });
});

describe('RecorderService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [RecorderService] });
    URL.createObjectURL = vi.fn(() => 'blob:fake');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('trang không an toàn (http, không phải localhost) → insecure NGAY khi khởi tạo, bấm ghi vẫn KHÔNG xin micro', async () => {
    const { service, getUserMedia } = setup({ secure: false });
    expect(service.state()).toBe('insecure');
    await service.start();
    expect(service.state()).toBe('insecure');
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('không có mediaDevices → unsupported ngay khi khởi tạo', async () => {
    const { service } = setup({ hasMediaDevices: false });
    expect(service.state()).toBe('unsupported');
    await service.start();
    expect(service.state()).toBe('unsupported');
  });

  it('discard() chỉ bỏ kết quả, KHÔNG xoá trạng thái lỗi/không khả dụng', () => {
    const { service } = setup({ secure: false });
    service.discard();
    expect(service.state()).toBe('insecure');
  });

  it('bị từ chối quyền → denied, đóng AudioContext đã tạo, và cho thử lại được', async () => {
    const { service, contexts, getUserMedia } = setup();
    getUserMedia.mockRejectedValueOnce({ name: 'NotAllowedError' });
    await service.start();
    expect(service.state()).toBe('denied');
    expect(contexts[0].close).toHaveBeenCalled();

    await service.start(); // lần sau được cấp quyền
    expect(service.state()).toBe('recording');
  });

  it('xin micro với echoCancellation / noiseSuppression / autoGainControl đều TẮT', async () => {
    const { service, getUserMedia } = setup();
    await service.start();
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      },
    });
  });

  it('ghi: mỗi khung có năng lượng + cao độ ≈ 200Hz; dừng thì có kết quả và NHẢ micro', async () => {
    const { service, track, contexts, step } = setup();
    await service.start();
    expect(service.state()).toBe('recording');

    for (let i = 0; i < 10; i++) step();
    expect(service.level()).toBeGreaterThan(0.5);
    expect(service.recent().length).toBeGreaterThan(0);

    await service.stop();
    const result = service.recording();
    expect(service.state()).toBe('idle');
    expect(result?.frames).toHaveLength(10);
    for (const frame of result?.frames ?? []) {
      expect(Math.abs((frame.f0 as number) - 200)).toBeLessThan(3);
    }
    expect(result?.frames[0].t).toBeCloseTo(16);
    expect(result?.durationMs).toBeCloseTo(160);
    expect(service.level()).toBe(0);
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(contexts[0].close).toHaveBeenCalledTimes(1);
  });

  it('im lặng: khung có năng lượng thấp và KHÔNG có cao độ (không bịa ra F0)', async () => {
    const { service, step } = setup({ sineHz: null });
    await service.start();
    for (let i = 0; i < 5; i++) step();
    await service.stop();
    expect(service.recording()?.frames.every((f) => f.f0 === null && f.rms === 0)).toBe(true);
  });

  it('tự dừng khi hết thời lượng tối đa', async () => {
    const { service, step, track } = setup();
    await service.start(100);
    for (let i = 0; i < 4; i++) step(16); // 64ms
    expect(service.state()).toBe('recording');
    step(60); // 124ms ≥ 100
    await vi.waitFor(() => expect(service.state()).toBe('idle'));
    expect(service.recording()).not.toBeNull();
    expect(track.stop).toHaveBeenCalled();
  });

  it('bấm dừng đúng lúc hết giờ chỉ kết thúc MỘT lần (không ghi đè, không đóng hai lần)', async () => {
    const { service, contexts, step } = setup();
    await service.start(50);
    step(60);
    await Promise.all([service.stop(), service.stop()]);
    expect(contexts[0].close).toHaveBeenCalledTimes(1);
  });

  it('bấm ghi khi đang xin quyền/đang ghi bị bỏ qua', async () => {
    const { service, getUserMedia } = setup();
    const first = service.start();
    await service.start();
    await first;
    await service.start();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('cancel: nhả micro, không lưu kết quả', async () => {
    const { service, track, contexts, step } = setup();
    await service.start();
    step();
    service.cancel();
    expect(service.state()).toBe('idle');
    expect(service.recording()).toBeNull();
    expect(track.stop).toHaveBeenCalled();
    expect(contexts[0].close).toHaveBeenCalled();
  });

  it('rời màn (huỷ service) khi đang ghi → nhả micro', async () => {
    const { service, track, contexts } = setup();
    await service.start();
    TestBed.resetTestingModule();
    expect(track.stop).toHaveBeenCalled();
    expect(contexts[0].close).toHaveBeenCalled();
    expect(service.recording()).toBeNull();
  });

  it('rời màn TRONG LÚC chờ cấp quyền → khi được cấp, nhả micro ngay và không bắt đầu ghi', async () => {
    const { service, track, contexts, getUserMedia, stream } = setup();
    let grant: (value: MediaStream) => void = () => undefined;
    getUserMedia.mockReturnValueOnce(new Promise<MediaStream>((resolve) => (grant = resolve)));
    const starting = service.start();
    TestBed.resetTestingModule();
    grant(stream);
    await starting;
    expect(track.stop).toHaveBeenCalled();
    expect(contexts[0].close).toHaveBeenCalled();
    expect(service.state()).not.toBe('recording');
  });

  it('tab bị ẩn khi đang ghi → tự dừng để không giữ micro mở ngầm', async () => {
    const { service, step } = setup();
    await service.start();
    step();
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(service.state()).toBe('idle'));
    expect(service.recording()).not.toBeNull();
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  });

  it('discard thu hồi Blob URL của lần ghi cũ; bắt đầu ghi mới cũng vậy', async () => {
    class FakeRecorder {
      state = 'recording';
      mimeType = 'audio/webm';
      private listeners: Record<string, ((e: unknown) => void)[]> = {};
      static isTypeSupported = () => true;
      addEventListener(type: string, fn: (e: unknown) => void) {
        (this.listeners[type] ??= []).push(fn);
      }
      start() {}
      stop() {
        this.state = 'inactive';
        this.listeners['dataavailable']?.forEach((fn) =>
          fn({ data: new Blob(['x'], { type: 'audio/webm' }) }),
        );
        this.listeners['stop']?.forEach((fn) => fn({}));
      }
    }
    vi.stubGlobal('MediaRecorder', FakeRecorder);

    const { service, step } = setup();
    await service.start();
    step();
    await service.stop();
    expect(service.recording()?.playbackUrl).toBe('blob:fake');

    service.discard();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake');
    expect(service.recording()).toBeNull();
  });
});
