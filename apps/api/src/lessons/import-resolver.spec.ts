import { exampleLesson } from './fixtures/load';
import {
  isValidFolder,
  normalizePath,
  resolveImport,
  splitCloudinaryPath,
} from './import-resolver';

const lesson = exampleLesson();
const f = (path: string, size = 1000) => ({ path, size });
const base = { lesson, lessonDir: 'output/hsk1-l01', audioMapDir: 'output' };
const files = [
  f('output/hsk1-l01/lesson.json'),
  f('output/hsk1-l01/slides.pptx', 5000),
  f('output/hsk1-l01/audio/hsk1-l01-dialogue-p1.mp3'),
  f('output/hsk1-l01/audio/hsk1-l01-pinyin-t4.MP3'),
  f('output/hsk1-l01/audio/spare.mp3'),
  f('output/hsk1-l02/audio/hsk1-l02-dialogue-p1.mp3'),
  f('output/audio-map.json'),
];
const dialogueEntry = (over: object = {}) => ({
  lesson: 'hsk1-l01',
  file: 'hsk1-l01-dialogue-p1.mp3',
  lines: '1-2',
  target: 'blocks[dialogue].passages[0].audioUrl',
  cloudinary: 'hsk-lessons/hsk1-l01/audio/hsk1-l01-dialogue-p1.mp3',
  ...over,
});
const pinyinEntry = (over: object = {}) => ({
  lesson: 'hsk1-l01',
  file: 'hsk1-l01-pinyin-t4.mp3',
  target: 'media.audio[0].url',
  cloudinary: 'hsk-lessons/hsk1-l01/audio/hsk1-l01-pinyin-t4.mp3',
  ...over,
});
const otherLesson = {
  ...dialogueEntry({
    lesson: 'hsk1-l02',
    file: 'hsk1-l02-dialogue-p1.mp3',
    cloudinary: 'hsk-lessons/hsk1-l02/audio/hsk1-l02-dialogue-p1.mp3',
  }),
};
const errors = (r: ReturnType<typeof resolveImport>) =>
  r.issues.filter((i) => i.level === 'error').map((i) => i.message);

describe('normalizePath / splitCloudinaryPath', () => {
  it('chuẩn hoá và chặn trèo ra ngoài', () => {
    expect(normalizePath('a\\b/./c/../d.mp3')).toBe('a/b/d.mp3');
    expect(normalizePath('../x')).toBeNull();
  });

  it('tách thư mục + tên (bỏ đuôi) từ public id có đuôi của audio-map', () => {
    expect(
      splitCloudinaryPath(
        'hsk-lessons/hsk1-l01/audio/hsk1-l01-dialogue-p1.mp3',
      ),
    ).toEqual({
      folder: 'hsk-lessons/hsk1-l01/audio',
      name: 'hsk1-l01-dialogue-p1',
    });
  });

  it('chỉ nhận thư mục dưới hsk-lessons/', () => {
    expect(isValidFolder('hsk-lessons/hsk1-l01/audio')).toBe(true);
    expect(isValidFolder('other/x')).toBe(false);
    expect(isValidFolder('hsk-lessons/../etc')).toBe(false);
  });
});

describe('resolveImport', () => {
  it('ghép mục theo tên file (không phân biệt hoa/thường), đích Cloudinary theo `cloudinary`, tự nhận slides.pptx', () => {
    const r = resolveImport({
      ...base,
      files,
      audioMap: [dialogueEntry(), pinyinEntry(), otherLesson],
    });
    expect(errors(r)).toEqual([]);
    expect(r.audio.map((a) => [a.target, a.path])).toEqual([
      [
        'blocks[dialogue].passages[0].audioUrl',
        'output/hsk1-l01/audio/hsk1-l01-dialogue-p1.mp3',
      ],
      ['media.audio[0].url', 'output/hsk1-l01/audio/hsk1-l01-pinyin-t4.MP3'],
    ]);
    expect(r.uploads.map((u) => `${u.kind}:${u.folder}/${u.name}`)).toEqual([
      'audio:hsk-lessons/hsk1-l01/audio/hsk1-l01-dialogue-p1',
      'audio:hsk-lessons/hsk1-l01/audio/hsk1-l01-pinyin-t4',
      'pptx:hsk-lessons/hsk1-l01/slides.pptx',
    ]);
    expect(r.unusedFiles).toEqual(['output/hsk1-l01/audio/spare.mp3']);
    expect([r.audioEntries, r.audioMatched]).toEqual([2, 2]);
    expect(
      r.issues
        .filter((i) => i.level === 'warning')
        .map((i) => i.message)
        .join(),
    ).toMatch(/1 file âm thanh.*không được audio-map nhắc/);
  });

  it('không có mục của bài trong map thì cảnh báo, vẫn nhận pptx (đích mặc định hsk-lessons/<id>)', () => {
    const r = resolveImport({ ...base, files, audioMap: [otherLesson] });
    expect(errors(r)).toEqual([]);
    expect(
      r.issues.some((i) => /không có mục nào cho bài hsk1-l01/.test(i.message)),
    ).toBe(true);
    expect(r.uploads).toEqual([
      expect.objectContaining({
        kind: 'pptx',
        folder: 'hsk-lessons/hsk1-l01',
        name: 'slides.pptx',
      }),
    ]);
  });

  it('lỗi: file thiếu, target sai, không phải audio, cloudinary sai, tên mơ hồ, hai pptx', () => {
    const run = (entries: object[], extra = files) =>
      errors(resolveImport({ ...base, files: extra, audioMap: entries })).join(
        '\n',
      );
    expect(run([dialogueEntry({ file: 'nope.mp3' })])).toMatch(
      /Không thấy file "nope.mp3"/,
    );
    expect(
      run([dialogueEntry({ target: 'blocks[dialogue].passages[9].audioUrl' })]),
    ).toMatch(/không có passages\[9\]/);
    expect(run([dialogueEntry({ target: 'title.vi' })])).toMatch(
      /audioUrl, url hoặc fileUrl/,
    );
    expect(run([dialogueEntry({ file: 'x.txt' })])).toMatch(
      /không phải file âm thanh/,
    );
    expect(run([dialogueEntry({ cloudinary: 'evil/../x.mp3' })])).toMatch(
      /không hợp lệ/,
    );
    expect(
      run(
        [dialogueEntry()],
        [...files, f('output/hsk1-l01/extra/hsk1-l01-dialogue-p1.mp3')],
      ),
    ).toMatch(/khớp 2 file/);
    expect(
      run([dialogueEntry()], [...files, f('output/hsk1-l01/b.pptx')]),
    ).toMatch(/2 file PowerPoint/);
  });

  it('hai mục cùng target hoặc hai file cùng đích Cloudinary là lỗi', () => {
    const run = (entries: object[]) =>
      errors(resolveImport({ ...base, files, audioMap: entries })).join('\n');
    expect(
      run([dialogueEntry(), dialogueEntry({ file: 'hsk1-l01-pinyin-t4.mp3' })]),
    ).toMatch(/cùng ghi vào/);
    expect(
      run([
        dialogueEntry(),
        pinyinEntry({ cloudinary: dialogueEntry().cloudinary }),
      ]),
    ).toMatch(/cùng đích Cloudinary/);
  });

  it('cảnh báo khi `lines` của audio-map lệch fromLine/toLine của đoạn', () => {
    const r = resolveImport({
      ...base,
      files,
      audioMap: [dialogueEntry({ lines: '3-9' })],
    });
    expect(
      r.issues.some(
        (i) => i.level === 'warning' && /lines 3-9/.test(i.message),
      ),
    ).toBe(true);
  });

  it('audio-map sai định dạng là lỗi', () => {
    expect(
      errors(resolveImport({ ...base, files, audioMap: { foo: 1 } })).join(),
    ).toMatch(/audio-map/);
  });
});
