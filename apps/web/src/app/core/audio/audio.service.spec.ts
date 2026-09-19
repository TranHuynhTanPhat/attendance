import { TestBed } from '@angular/core/testing';
import { AudioService, SLOW_RATE } from './audio.service';

/** speechSynthesis + SpeechSynthesisUtterance giả: ghi lại `rate` thật sự được đặt cho từng đoạn đọc. */
function fakeSpeech() {
  const utterances: { text: string; rate: number; lang: string }[] = [];
  class FakeUtterance {
    text: string;
    rate = 1;
    lang = '';
    voice: unknown = null;
    onstart: ((e: unknown) => void) | null = null;
    onend: ((e: unknown) => void) | null = null;
    onerror: ((e: unknown) => void) | null = null;
    constructor(text: string) {
      this.text = text;
    }
  }
  const synth = {
    getVoices: () => [{ lang: 'zh-CN', name: 'Giọng thử', localService: true }],
    addEventListener: () => undefined,
    cancel: () => undefined,
    speak(u: FakeUtterance) {
      utterances.push({ text: u.text, rate: u.rate, lang: u.lang });
      queueMicrotask(() => {
        u.onstart?.({});
        u.onend?.({});
      });
    },
  };
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  return utterances;
}

/** Audio giả: ghi lại nguồn, playbackRate và preservesPitch; phát xong là bắn 'ended'. */
function fakeMedia() {
  const made: { src: string; playbackRate: number; preservesPitch: boolean }[] = [];
  class FakeAudio {
    src: string;
    playbackRate = 1;
    preservesPitch = false;
    private handlers: Record<string, (() => void)[]> = {};
    constructor(src: string) {
      this.src = src;
      made.push(this);
    }
    addEventListener(type: string, fn: () => void) {
      (this.handlers[type] ??= []).push(fn);
    }
    pause() {}
    play() {
      queueMicrotask(() => this.handlers['ended']?.forEach((fn) => fn()));
      return Promise.resolve();
    }
  }
  vi.stubGlobal('Audio', FakeAudio);
  return made;
}

const tts = { tts: { text: '你好吗', lang: 'zh-CN' as const } };

describe('AudioService — tốc độ phát', () => {
  afterEach(() => {
    // Huỷ service TRƯỚC khi gỡ giả lập: lúc huỷ nó gọi speechSynthesis.cancel().
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  it('TTS: tốc độ được truyền thẳng vào utterance.rate; mặc định 1; nút "chậm" dùng SLOW_RATE', async () => {
    const spoken = fakeSpeech();
    const audio = TestBed.inject(AudioService);

    await audio.play('a', tts);
    await audio.play('b', tts, { speed: 0.75 });
    await audio.play('c', tts, { speed: 0.6 });
    await audio.play('d', tts, { slow: true });

    expect(spoken.map((u) => u.rate)).toEqual([1, 0.75, 0.6, SLOW_RATE]);
    expect(spoken.every((u) => u.lang === 'zh-CN')).toBe(true);
  });

  it('nút "chậm" bỏ qua `speed`: luôn SLOW_RATE (đã có tốc độ riêng, không chậm gấp đôi)', async () => {
    const spoken = fakeSpeech();
    await TestBed.inject(AudioService).play('a', tts, { slow: true, speed: 0.75 });
    expect(spoken[0].rate).toBe(SLOW_RATE);
  });

  it('file âm thanh: đặt playbackRate = tốc độ và GIỮ cao độ (preservesPitch) — nghe chậm mà không bị trầm', async () => {
    fakeSpeech();
    const media = fakeMedia();
    const audio = TestBed.inject(AudioService);

    const outcome = await audio.play('a', { url: '/audio/nihao.mp3' }, { speed: 0.75 });

    expect(outcome).toBe('ended');
    expect(media).toHaveLength(1);
    expect(media[0]).toMatchObject({
      src: '/audio/nihao.mp3',
      playbackRate: 0.75,
      preservesPitch: true,
    });
  });

  it('file có bản chậm riêng (slowUrl): nút "chậm" phát bản đó ở tốc độ 1, không hạ tốc độ thêm', async () => {
    fakeSpeech();
    const media = fakeMedia();
    await TestBed.inject(AudioService).play(
      'a',
      { url: '/n.mp3', slowUrl: '/n-slow.mp3' },
      { slow: true },
    );
    expect(media[0]).toMatchObject({ src: '/n-slow.mp3', playbackRate: 1 });
  });
});
