import {
  ContentError,
  parseApiIndex,
  parseIndex,
  parseLesson,
  parseStrokeData,
  parseWordList,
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

  it('parseWords dùng audioUrl (mp3) làm nguồn chính, TTS làm dự phòng', () => {
    const file = parseWords({
      schemaVersion: 1,
      words: [
        { ...validWord, audioUrl: 'https://res.cloudinary.com/x/a.mp3' },
        { ...validWord, id: 'w2', audioUrl: null },
      ],
    });
    expect(file.words[0].audio).toEqual({
      url: 'https://res.cloudinary.com/x/a.mp3',
      tts: { text: '你', lang: 'zh-CN' },
    });
    expect(file.words[1].audio).toEqual({ tts: { text: '你', lang: 'zh-CN' } });
  });

  it('parseWordList nhận mảng từ API; parseApiIndex điền file rỗng', () => {
    expect(parseWordList([validWord]).words).toHaveLength(1);
    expect(() => parseWordList({ words: [] })).toThrow(ContentError);
    const index = parseApiIndex({
      levels: [
        { band: 1, title: { vi: 'HSK 1' }, lessons: [{ id: 'hsk1-l01', title: { vi: 'Chào' } }] },
      ],
    });
    expect(index.levels[0].wordsFile).toBe('');
    expect(index.levels[0].lessons[0].file).toBe('');
    expect(() => parseApiIndex({ levels: 'x' })).toThrow(ContentError);
  });

  it('phiên bản HSK: mức/bài không khai version ⇒ 3.0 (mục lục API cũ, nội dung tĩnh); giữ 2.0; lạ ⇒ lỗi', () => {
    const api = parseApiIndex({
      levels: [
        { band: 1, title: { vi: 'HSK 1' }, lessons: [{ id: 'hsk1-l01', title: { vi: 'a' } }] },
        {
          version: '2.0',
          band: 1,
          title: { vi: 'HSK 1 (2.0)' },
          lessons: [{ id: 'hsk1-v2-l01', version: '2.0', title: { vi: 'b' } }],
        },
      ],
    });
    expect(api.levels.map((l) => l.version)).toEqual(['3.0', '2.0']);
    expect(api.levels.map((l) => l.lessons[0].version)).toEqual(['3.0', '2.0']);
    expect(() =>
      parseApiIndex({
        levels: [{ version: '4.0', band: 1, title: { vi: 'x' }, lessons: [] }],
      }),
    ).toThrow(/version lạ/);

    const staticIndex = parseIndex({
      schemaVersion: 1,
      levels: [
        {
          band: 1,
          title: { vi: 'x' },
          wordsFile: 'hsk1/words.json',
          lessons: [{ id: 'hsk1-l01', file: 'hsk1/l01.json', title: { vi: 'a' } }],
        },
      ],
    });
    expect(staticIndex.levels[0].version).toBe('3.0');
    expect(staticIndex.levels[0].lessons[0].version).toBe('3.0');
  });

  it('parseWords chuẩn hoá bộ thủ dạng chuỗi (schema mới) và giữ dạng {char, meaning} (nội dung cũ)', () => {
    const file = parseWords({
      schemaVersion: 1,
      words: [
        { ...validWord, radicals: ['亻', '尔'] },
        { ...validWord, id: 'w2', radicals: [{ char: '女', meaning: { vi: 'nữ' } }] },
        { ...validWord, id: 'w3', radicals: 'sai' },
      ],
    });
    expect(file.words[0].radicals).toEqual([
      { char: '亻', meaning: { vi: '' } },
      { char: '尔', meaning: { vi: '' } },
    ]);
    expect(file.words[1].radicals).toEqual([{ char: '女', meaning: { vi: 'nữ' } }]);
    expect(file.words[2].radicals).toBeUndefined();
  });

  it('parseLesson: audioUrl của lượt lời/câu ví dụ → audio.url (TTS dự phòng); fileUrl của câu nghe → audio.url', () => {
    const lesson = parseLesson({
      schemaVersion: 1,
      id: 'hsk1-l01',
      title: { vi: 'x' },
      blocks: [
        {
          id: 'l01-dialogue',
          type: 'dialogue',
          speakers: [],
          lines: [
            {
              speakerId: 'a',
              hanzi: '你好',
              pinyin: 'nǐ hǎo',
              meaning: { vi: 'x' },
              audioUrl: 'https://x/l1.mp3',
            },
            {
              speakerId: 'a',
              hanzi: '再见',
              pinyin: 'zàijiàn',
              meaning: { vi: 'x' },
              audioUrl: null,
            },
          ],
          passages: [
            { id: 'l01-dialogue-p1', fromLine: 1, toLine: 2, audioUrl: 'https://x/p1.mp3' },
          ],
        },
        {
          id: 'l01-exercises',
          type: 'exercises',
          items: [
            {
              id: 'l01-e1',
              type: 'listen',
              audio: { tts: { text: '你好', lang: 'zh-CN' }, fileUrl: 'https://x/e1.mp3' },
            },
            {
              id: 'l01-e2',
              type: 'listen',
              audio: { tts: { text: '再见', lang: 'zh-CN' }, fileUrl: null },
            },
          ],
        },
      ],
    });
    const dialogue = lesson.blocks[0];
    if (dialogue.type !== 'dialogue') throw new Error('fixture');
    expect(dialogue.lines[0].audio).toEqual({
      url: 'https://x/l1.mp3',
      tts: { text: '你好', lang: 'zh-CN' },
    });
    expect(dialogue.lines[1].audio).toEqual({ tts: { text: '再见', lang: 'zh-CN' } });
    expect(dialogue.passages?.[0].audioUrl).toBe('https://x/p1.mp3');
    const exercises = lesson.blocks[1];
    if (exercises.type !== 'exercises') throw new Error('fixture');
    const [listen1, listen2] = exercises.items;
    expect(listen1.type === 'listen' && listen1.audio.url).toBe('https://x/e1.mp3');
    expect(listen1.type === 'listen' && listen1.audio.tts?.text).toBe('你好');
    expect(listen2.type === 'listen' && listen2.audio.url).toBeUndefined();
  });

  it('parseLesson: giải khoá ảnh/âm thanh thành URL ở câu, lựa chọn và phần bài tập; bỏ qua khoá chưa có URL', () => {
    const lesson = parseLesson({
      schemaVersion: 1,
      id: 'hsk2-l01',
      title: { vi: 'x' },
      media: {
        images: [
          { key: 'pic-a', url: 'https://cdn/a.jpg', alt: 'Hình A' },
          { url: 'https://cdn/b.jpg', alt: 'pic-b: Hình B' },
          { key: 'pic-c', url: '' },
        ],
        audio: [{ key: 'full', url: 'https://cdn/full.mp3', kind: 'other', title: { vi: 'x' } }],
      },
      blocks: [
        {
          id: 'l01-exercises',
          type: 'exercises',
          items: [
            {
              id: 'l01-e1',
              type: 'mc',
              image: 'pic-a',
              options: [
                { id: 'a', text: 'A', image: 'pic-b' },
                { id: 'b', text: 'B', image: 'pic-c' },
              ],
            },
          ],
          sections: [
            {
              id: 'l01-s1',
              title: { vi: 'P1' },
              itemIds: ['l01-e1'],
              images: ['pic-a', 'pic-c'],
              audioKey: 'full',
            },
          ],
        },
      ],
    });
    const block = lesson.blocks[0];
    if (block.type !== 'exercises') throw new Error('sai loại block');
    const item = block.items[0];
    expect(item.imageUrl).toBe('https://cdn/a.jpg');
    expect(item.imageAlt).toBe('Hình A');
    if (item.type !== 'mc') throw new Error('sai loại bài');
    // Khoá suy từ alt "pic-b: Hình B"; khoá chưa có URL (pic-c) thì không có imageUrl.
    expect(item.options[0]).toMatchObject({ imageUrl: 'https://cdn/b.jpg', imageAlt: 'Hình B' });
    expect(item.options[1].imageUrl).toBeUndefined();
    expect(block.sections?.[0].gallery).toEqual([{ url: 'https://cdn/a.jpg', alt: 'Hình A' }]);
    expect(block.sections?.[0].audio).toEqual({ url: 'https://cdn/full.mp3' });
  });
});
