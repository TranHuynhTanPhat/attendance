import { JsonReadError, classifyJson, isIgnoredPath, scanFolder } from './folder-scanner';

const lesson = (id: string, wordIds: string[]) => ({
  id,
  blocks: [{ id: `l${id.slice(-2)}-vocab`, type: 'vocabulary', wordIds }],
  title: { vi: `Bài ${id}`, en: id },
});
const word = (id: string) => ({
  id,
  hanzi: '好',
  pinyin: 'hǎo',
  band: 1,
  meaning: { vi: 'tốt', en: 'good' },
});
const f = (path: string, size = 10) => ({ path, size });

describe('folder-scanner', () => {
  it('phân loại JSON theo nội dung', () => {
    expect(classifyJson('a/x.json', lesson('hsk1-l01', []))).toBe('lesson');
    expect(classifyJson('a/y.json', [word('w-a')])).toBe('words');
    expect(classifyJson('a/y.json', { words: [] })).toBe('words');
    const entry = {
      lesson: 'hsk1-l01',
      file: 'a.mp3',
      target: 'media.audio[0].url',
      cloudinary: 'x',
    };
    expect(classifyJson('a/audio-map.json', [entry])).toBe('audio-map');
    expect(classifyJson('a/m.json', { entries: [entry] })).toBe('audio-map');
    expect(classifyJson('a/m.json', [entry, { foo: 1 }])).toBe('unknown');
    expect(classifyJson('a/audio-map.json', { anything: 1 })).toBe('unknown');
    expect(classifyJson('a/z.json', { foo: 1 })).toBe('unknown');
    expect(classifyJson('a/z.json', 42)).toBe('unknown');
  });

  it('bỏ file rác', () => {
    expect(isIgnoredPath('output/.DS_Store')).toBe(true);
    expect(isIgnoredPath('__MACOSX/output/a.json')).toBe(true);
    expect(isIgnoredPath('output/hsk1-l01/audio/a.mp3')).toBe(false);
  });

  const files = [
    f('output/hsk1-l01/lesson.json'),
    f('output/hsk1-l01/words.json'),
    f('output/hsk1-l01/slides.pptx'),
    f('output/hsk1-l01/audio/a.mp3'),
    f('output/hsk1-l02/lesson.json'),
    f('output/hsk1-l02/audio/b.mp3'),
    f('output/all-words.json'),
    f('output/audio-map.json'),
  ];
  const jsons = new Map<string, unknown>([
    ['output/hsk1-l01/lesson.json', lesson('hsk1-l01', ['w-a', 'w-b'])],
    ['output/hsk1-l01/words.json', [word('w-a')]],
    ['output/hsk1-l02/lesson.json', lesson('hsk1-l02', ['w-b', 'w-c'])],
    ['output/all-words.json', [word('w-a'), word('w-b'), word('w-c'), word('w-zzz')]],
    [
      'output/audio-map.json',
      [
        {
          lesson: 'hsk1-l01',
          file: 'a.mp3',
          target: 'media.audio[0].url',
          cloudinary: 'hsk-lessons/hsk1-l01/audio/a.mp3',
        },
        {
          lesson: 'hsk1-l01',
          file: 'b.mp3',
          target: 'media.audio[1].url',
          cloudinary: 'hsk-lessons/hsk1-l01/audio/b.mp3',
        },
        {
          lesson: 'hsk1-l02',
          file: 'c.mp3',
          target: 'media.audio[0].url',
          cloudinary: 'hsk-lessons/hsk1-l02/audio/c.mp3',
        },
      ],
    ],
  ]);

  it('một lượt nhiều bài: words riêng + all-words (chỉ từ cần), audio-map ở gốc, file gửi kèm', () => {
    const { lessons, problems } = scanFolder(files, jsons);
    expect(problems).toEqual([]);
    expect(lessons.map((l) => l.lessonId)).toEqual(['hsk1-l01', 'hsk1-l02']);
    const [l1, l2] = lessons;
    expect((l1.bundle.words as { id: string }[]).map((w) => w.id).sort()).toEqual(['w-a', 'w-b']);
    expect((l2.bundle.words as { id: string }[]).map((w) => w.id).sort()).toEqual(['w-b', 'w-c']);
    expect(l1.bundle.audioMapDir).toBe('output');
    // audio-map chung cho cả bộ: mỗi bài chỉ nhận các mục của chính nó
    expect((l1.bundle.audioMap as { file: string }[]).map((e) => e.file)).toEqual([
      'a.mp3',
      'b.mp3',
    ]);
    expect((l2.bundle.audioMap as { file: string }[]).map((e) => e.file)).toEqual(['c.mp3']);
    expect(l1.bundle.lessonDir).toBe('output/hsk1-l01');
    // file của bài 1 không lẫn file của bài 2
    expect(l1.bundle.files.map((x) => x.path)).toContain('output/hsk1-l01/slides.pptx');
    expect(l1.bundle.files.map((x) => x.path)).not.toContain('output/hsk1-l02/audio/b.mp3');
    expect(l1.problems).toEqual([]);
  });

  it('báo JSON hỏng, thiếu audio-map, thư mục khác id', () => {
    const broken = new Map(jsons);
    broken.set('output/hsk1-l02/lesson.json', lesson('hsk1-l09', []));
    broken.delete('output/audio-map.json');
    broken.set('output/hsk1-l01/words.json', new JsonReadError('Unexpected token'));
    const { lessons, problems } = scanFolder(files, broken);
    expect(problems.some((p) => p.includes('hsk1-l01/words.json'))).toBe(true);
    const l9 = lessons.find((l) => l.lessonId === 'hsk1-l09')!;
    expect(l9.problems.join('\n')).toMatch(/khác id bài/);
    expect(l9.problems.join('\n')).toMatch(/Không có audio-map/);
  });

  it('chỉ thả một thư mục bài: vẫn nhận, không có audio-map/words chung thì báo', () => {
    const one = scanFolder(
      [f('hsk1-l01/lesson.json'), f('hsk1-l01/words.json')],
      new Map<string, unknown>([
        ['hsk1-l01/lesson.json', lesson('hsk1-l01', ['w-a'])],
        ['hsk1-l01/words.json', [word('w-a')]],
      ]),
    );
    expect(one.lessons).toHaveLength(1);
    expect(one.lessons[0].bundle.lessonDir).toBe('hsk1-l01');
  });

  it('không có lesson.json nào', () => {
    expect(scanFolder([f('a/b.txt')], new Map()).problems[0]).toMatch(/Không tìm thấy lesson.json/);
  });
});
