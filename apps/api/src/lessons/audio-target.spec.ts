import type { Lesson } from '@attendx/shared-types';
import { exampleLesson } from './fixtures/load';
import {
  getTarget,
  parseTarget,
  setTarget,
  validateTarget,
} from './audio-target';

const lesson = (): Lesson => exampleLesson();

describe('audio-target', () => {
  it('phân tích cú pháp', () => {
    expect(parseTarget('blocks[dialogue].passages[0].audioUrl')).toEqual([
      { key: 'blocks', selector: 'dialogue' },
      { key: 'passages', selector: 0 },
      { key: 'audioUrl' },
    ]);
    expect(parseTarget('media.audio[3].url')).toHaveLength(3);
    expect(parseTarget('audioUrl')).toBeNull();
    expect(parseTarget('a..b')).toBeNull();
    expect(parseTarget('blocks[0].x y')).toBeNull();
  });

  it('ghi URL vào passage và media.audio, không đụng trường khác', () => {
    const l = lesson();
    expect(
      validateTarget(l, 'blocks[dialogue].passages[0].audioUrl'),
    ).toBeNull();
    setTarget(l, 'blocks[dialogue].passages[0].audioUrl', 'https://x/p1.mp3');
    setTarget(l, 'media.audio[0].url', 'https://x/a0.mp3');
    expect(getTarget(l, 'blocks[dialogue].passages[0].audioUrl')).toBe(
      'https://x/p1.mp3',
    );
    expect(l.media?.audio?.[0].url).toBe('https://x/a0.mp3');
    const original = lesson();
    expect(getTarget(original, 'media.audio[0].url')).toBeNull();
  });

  it('chỉ nhận trường URL âm thanh của phần tử ĐÃ CÓ', () => {
    const l = lesson();
    expect(validateTarget(l, 'blocks[dialogue].passages[99].audioUrl')).toMatch(
      /không có passages\[99\]/,
    );
    expect(validateTarget(l, 'media.audio[99].url')).toMatch(
      /không có audio\[99\]/,
    );
    expect(validateTarget(l, 'blocks[grammar].points[0].title')).toMatch(
      /audioUrl, url hoặc fileUrl/,
    );
    expect(validateTarget(l, 'title.vi')).toMatch(/audioUrl, url hoặc fileUrl/);
    expect(validateTarget(l, 'blocks[nope].x.audioUrl')).toMatch(
      /không có khối "nope"/,
    );
    expect(validateTarget(l, 'media.zzz[0].url')).toMatch(/không phải mảng/);
    expect(validateTarget(l, 'nope.audioUrl')).toMatch(/không tồn tại/);
    expect(() =>
      setTarget(l, 'blocks[dialogue].passages[99].audioUrl', 'x'),
    ).toThrow();
  });
});
