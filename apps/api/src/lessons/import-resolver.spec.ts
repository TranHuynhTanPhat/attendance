import { exampleLesson } from './fixtures/load';
import { isValidFolder, normalizePath, resolveImport } from './import-resolver';

const lesson = exampleLesson(); // 2 đoạn hội thoại (p1, p2) + 1 media.audio (t3) — xem fixtures/example-lesson.json
const f = (path: string, size = 1000) => ({ path, size });
const base = { lesson, lessonDir: 'output/hsk1-l01' };
const files = [
  f('output/hsk1-l01/lesson.json'),
  f('output/hsk1-l01/slides.pptx', 5000),
  f('output/hsk1-l01/audio/hsk1-l01-dialogue-p1.mp3'),
  f('output/hsk1-l01/audio/hsk1-l01-dialogue-p2.MP3'),
  f('output/hsk1-l01/audio/hsk1-l01-pinyin-t3.mp3'),
  f('output/hsk1-l01/audio/spare.mp3'),
  f('output/hsk1-l02/audio/hsk1-l02-dialogue-p1.mp3'),
];
const errors = (r: ReturnType<typeof resolveImport>) =>
  r.issues.filter((i) => i.level === 'error').map((i) => i.message);
const warnings = (r: ReturnType<typeof resolveImport>) =>
  r.issues.filter((i) => i.level === 'warning').map((i) => i.message);

describe('normalizePath / isValidFolder', () => {
  it('chuẩn hoá và chặn trèo ra ngoài', () => {
    expect(normalizePath('a\\b/./c/../d.mp3')).toBe('a/b/d.mp3');
    expect(normalizePath('../x')).toBeNull();
  });

  it('chỉ nhận thư mục dưới hsk-lessons/', () => {
    expect(isValidFolder('hsk-lessons/hsk1-l01/audio')).toBe(true);
    expect(isValidFolder('other/x')).toBe(false);
    expect(isValidFolder('hsk-lessons/../etc')).toBe(false);
  });
});

describe('resolveImport (đặt tên file theo khe, không còn audio-map.json)', () => {
  it('ghép mọi audio theo tên file, đích luôn hsk-lessons/<id>/audio, tự nhận slides.pptx', () => {
    const r = resolveImport({ ...base, files });
    expect(errors(r)).toEqual([]);
    expect(r.audio.map((a) => [a.target, a.path])).toEqual([
      [
        'blocks[dialogue].passages[0].audioUrl',
        'output/hsk1-l01/audio/hsk1-l01-dialogue-p1.mp3',
      ],
      [
        'blocks[dialogue].passages[1].audioUrl',
        'output/hsk1-l01/audio/hsk1-l01-dialogue-p2.MP3',
      ],
      ['media.audio[0].url', 'output/hsk1-l01/audio/hsk1-l01-pinyin-t3.mp3'],
    ]);
    expect(r.pptxPath).toBe('output/hsk1-l01/slides.pptx');
    expect(r.uploads.map((u) => `${u.kind}:${u.folder}/${u.name}`)).toEqual([
      'audio:hsk-lessons/hsk1-l01/audio/hsk1-l01-dialogue-p1',
      'audio:hsk-lessons/hsk1-l01/audio/hsk1-l01-dialogue-p2',
      'audio:hsk-lessons/hsk1-l01/audio/hsk1-l01-pinyin-t3',
      'pptx:hsk-lessons/hsk1-l01/slides.pptx',
    ]);
    expect(r.unusedFiles).toEqual(['output/hsk1-l01/audio/spare.mp3']);
    expect([r.audioEntries, r.audioMatched]).toEqual([3, 3]);
  });

  it('file không theo quy ước đặt tên chỉ cảnh báo, không chặn nhập', () => {
    const r = resolveImport({
      ...base,
      files: files.filter((f) => !f.path.endsWith('pinyin-t3.mp3')),
    });
    expect(errors(r)).toEqual([]);
    expect(warnings(r).join()).toMatch(/không theo quy ước đặt tên/);
    expect(r.audioMatched).toBe(2);
  });

  it('số vượt quá tổng số khe hoặc chữ cái sai loại khe là LỖI (không đoán)', () => {
    const wrongNumber = resolveImport({
      ...base,
      files: [...files, f('output/hsk1-l01/audio/hsk1-l01-extra-t9.mp3')],
    });
    expect(errors(wrongNumber).join()).toMatch(/vượt quá tổng số khe/);

    const wrongLetter = resolveImport({
      ...base,
      files: [...files, f('output/hsk1-l01/audio/hsk1-l01-oops-p9.mp3')],
    });
    expect(errors(wrongLetter).join()).toMatch(/vượt quá tổng số khe/); // p9 cũng không có khe nào

    const swapped = resolveImport({
      ...base,
      files: files.map((f) =>
        f.path.endsWith('pinyin-t3.mp3')
          ? { ...f, path: f.path.replace('t3', 'p3') }
          : f,
      ),
    });
    expect(errors(swapped).join()).toMatch(/không phải "p3"/);
  });

  it('hai file khác tên nhưng cùng số/chữ cái thì cùng khớp vào một khe — lỗi', () => {
    const r = resolveImport({
      ...base,
      files: [...files, f('output/hsk1-l01/audio/other-name-p1.mp3')],
    });
    expect(errors(r).join()).toMatch(/Hai file cùng khớp vào một chỗ/);
  });

  it('hai file pptx trong thư mục bài là lỗi', () => {
    const r = resolveImport({
      ...base,
      files: [...files, f('output/hsk1-l01/other.pptx')],
    });
    expect(errors(r).join()).toMatch(/2 file PowerPoint/);
  });

  it('bài khác trong cùng lượt kéo không ảnh hưởng bài này', () => {
    const r = resolveImport({ ...base, files });
    expect(r.audio.every((a) => a.path.startsWith('output/hsk1-l01/'))).toBe(
      true,
    );
  });
});

describe('ảnh theo khoá (2026-10-04)', () => {
  const l = { ...exampleLesson(), id: 'hsk1-l01' };
  const dir = 'output/hsk1-l01';

  it('khoá ảnh suy từ tên file, bỏ tiền tố <id>- và đuôi', () => {
    const r = resolveImport({
      lesson: l,
      lessonDir: dir,
      files: [f(`${dir}/hsk1-l01-listen-p1-q1.jpg`), f(`${dir}/Cover.PNG`)],
    });
    expect(r.images).toEqual([
      { path: `${dir}/hsk1-l01-listen-p1-q1.jpg`, key: 'listen-p1-q1' },
      { path: `${dir}/Cover.PNG`, key: 'cover' },
    ]);
  });

  it('hai file cùng khoá là lỗi', () => {
    const r = resolveImport({
      lesson: l,
      lessonDir: dir,
      files: [f(`${dir}/hsk1-l01-pic.jpg`), f(`${dir}/pic.png`)],
    });
    expect(errors(r).join()).toMatch(/cùng khoá "pic"/);
  });

  it('cảnh báo ảnh được bài tập tham chiếu mà chưa có file lẫn URL', () => {
    const lesson = structuredClone(l);
    lesson.media = { images: [{ key: 'pic-a', url: '' }] };
    const ex = lesson.blocks.find((b) => b.type === 'exercises')!;
    if (ex.type === 'exercises') ex.items[0].image = 'pic-a';
    const r = resolveImport({ lesson, lessonDir: dir, files: [] });
    expect(warnings(r).join()).toMatch(/pic-a/);
    const withFile = resolveImport({
      lesson,
      lessonDir: dir,
      files: [f(`${dir}/hsk1-l01-pic-a.jpg`)],
    });
    expect(warnings(withFile).join()).not.toMatch(/pic-a/);
  });
});
