import {
  ContentError,
  parseIndex,
  parseLesson,
  parseStrokeData,
  parseWords,
} from './content.validator';

const validWord = { id: 'w1', hanzi: '你', pinyin: 'nǐ', meaning: { vi: 'bạn' } };

describe('content.validator', () => {
  it('từ chối HTML/chuỗi (Vercel trả index.html 200 cho file không tồn tại)', () => {
    expect(() => parseIndex('<!doctype html><html>')).toThrow(ContentError);
    expect(() => parseWords(null)).toThrow(ContentError);
    expect(() => parseLesson([])).toThrow(ContentError);
    expect(() => parseStrokeData('<html>')).toThrow(ContentError);
  });

  it('từ chối schemaVersion không hỗ trợ', () => {
    expect(() => parseWords({ schemaVersion: 99, words: [] })).toThrow(/schemaVersion/);
  });

  it('parseWords điền audio TTS mặc định cho từ và câu ví dụ', () => {
    const file = parseWords({
      schemaVersion: 1,
      words: [{ ...validWord, example: { hanzi: '你好', pinyin: 'nǐ hǎo', meaning: { vi: 'x' } } }],
    });
    expect(file.words[0].audio).toEqual({ tts: { text: '你', lang: 'zh-CN' } });
    expect(file.words[0].example?.audio).toEqual({ tts: { text: '你好', lang: 'zh-CN' } });
  });

  it('parseWords giữ nguyên audio đã khai báo', () => {
    const audio = { url: '/a.mp3' };
    expect(parseWords({ schemaVersion: 1, words: [{ ...validWord, audio }] }).words[0].audio).toBe(
      audio,
    );
  });

  it('parseWords từ chối từ thiếu trường bắt buộc', () => {
    expect(() => parseWords({ schemaVersion: 1, words: [{ id: 'w1', hanzi: '你' }] })).toThrow(
      ContentError,
    );
  });

  it('parseLesson phát hiện block trùng id, type lạ, và điền audio cho hội thoại/ngữ pháp', () => {
    const base = { schemaVersion: 1, id: 'l1', title: { vi: 't' } };
    expect(() =>
      parseLesson({
        ...base,
        blocks: [
          { id: 'a', type: 'vocabulary', wordIds: [] },
          { id: 'a', type: 'vocabulary', wordIds: [] },
        ],
      }),
    ).toThrow(/trùng/);
    expect(() => parseLesson({ ...base, blocks: [{ id: 'a', type: 'video' }] })).toThrow(/type lạ/);

    const lesson = parseLesson({
      ...base,
      blocks: [
        {
          id: 'd',
          type: 'dialogue',
          speakers: [],
          lines: [{ speakerId: 'a', hanzi: '你好', pinyin: 'nǐ hǎo', meaning: { vi: '' } }],
        },
        { id: 'g', type: 'grammar', points: [{ examples: [{ hanzi: '好', pinyin: 'hǎo' }] }] },
      ],
    });
    const dialogue = lesson.blocks[0];
    const grammar = lesson.blocks[1];
    expect(dialogue.type === 'dialogue' && dialogue.lines[0].audio.tts?.text).toBe('你好');
    expect(grammar.type === 'grammar' && grammar.points[0].examples[0].audio.tts?.text).toBe('好');
  });

  it('parseStrokeData yêu cầu strokes và medians', () => {
    expect(() => parseStrokeData({ strokes: [] })).toThrow(ContentError);
    expect(parseStrokeData({ strokes: [], medians: [] })).toBeTruthy();
  });
});
