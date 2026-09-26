import { AudioMapFormatError, parseAudioMap } from './audio-map.parser';

const entry = (over: object = {}) => ({
  lesson: 'hsk1-l01',
  file: 'hsk1-l01-dialogue-p1.mp3',
  source: '01-1.mp3',
  kind: 'dialogue',
  title: 'Đoạn hội thoại 1',
  lines: '1-2',
  target: 'blocks[dialogue].passages[0].audioUrl',
  cloudinary: 'hsk-lessons/hsk1-l01/audio/hsk1-l01-dialogue-p1.mp3',
  ...over,
});

describe('parseAudioMap (định dạng thật: mảng các mục)', () => {
  it('đọc mọi trường của mục', () => {
    const r = parseAudioMap([entry()]);
    expect(r.entries).toEqual([entry()]);
    expect(r.skipped).toBe(0);
  });

  it('nhận cả { entries: [...] }; trường tham khảo là tuỳ chọn', () => {
    const minimal = {
      lesson: 'hsk1-l02',
      file: 'a.mp3',
      target: 'media.audio[0].url',
      cloudinary: 'hsk-lessons/hsk1-l02/audio/a.mp3',
    };
    expect(parseAudioMap({ entries: [minimal] }).entries).toEqual([minimal]);
  });

  it('bỏ qua và đếm mục thiếu trường bắt buộc hoặc sai id bài', () => {
    const r = parseAudioMap([
      entry(),
      entry({ target: '' }),
      entry({ lesson: 'l01' }),
      entry({ file: undefined }),
      'x',
      null,
    ]);
    expect(r.entries).toHaveLength(1);
    expect(r.skipped).toBe(5);
  });

  it('báo lỗi khi không phải mảng hoặc không có mục hợp lệ nào', () => {
    expect(() => parseAudioMap({ 'hsk1-l01': {} })).toThrow(
      AudioMapFormatError,
    );
    expect(() => parseAudioMap([])).toThrow(AudioMapFormatError);
    expect(() => parseAudioMap([{ foo: 1 }])).toThrow(AudioMapFormatError);
  });
});
