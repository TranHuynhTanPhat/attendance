import {
  cloudinaryTarget,
  isValidFolder,
  normalizePath,
  resolveImport,
} from './import-resolver';

const f = (path: string, size = 1000) => ({ path, size });
const base = { lessonId: 'hsk1-l01', lessonDir: 'output/hsk1-l01' };
const files = [
  f('output/hsk1-l01/lesson.json'),
  f('output/hsk1-l01/slides.pptx', 5000),
  f('output/hsk1-l01/audio/01-1.mp3'),
  f('output/hsk1-l01/audio/01-2.MP3'),
  f('output/hsk1-l01/audio/01-4.mp3'),
  f('output/hsk1-l01/audio/spare.mp3'),
  f('output/hsk1-l02/audio/02-1.mp3'),
  f('output/audio-map.json'),
];
const map = (over: object = {}) => ({
  'hsk1-l01': {
    cloudinaryFolder: 'hsk-lessons/hsk1-l01/audio/',
    dialogueTracks: ['01-1.mp3', '01-2.mp3'],
    otherTracks: ['01-4.mp3'],
    ...over,
  },
  'hsk1-l02': { dialogueTracks: ['02-1.mp3'] },
});
const errors = (r: ReturnType<typeof resolveImport>) =>
  r.issues.filter((i) => i.level === 'error').map((i) => i.message);

describe('normalizePath / cloudinaryTarget', () => {
  it('chuẩn hoá và chặn trèo ra ngoài', () => {
    expect(normalizePath('a\\b/./c/../d.mp3')).toBe('a/b/d.mp3');
    expect(normalizePath('../x')).toBeNull();
  });

  it('đích Cloudinary theo cloudinaryFolder (audio), thư mục cha (pptx), images/ (ảnh)', () => {
    const folder = 'hsk-lessons/hsk1-l01/audio/';
    expect(cloudinaryTarget('hsk1-l01', 'audio', 'x/01-1.mp3', folder)).toEqual(
      { folder: 'hsk-lessons/hsk1-l01/audio', name: '01-1' },
    );
    expect(
      cloudinaryTarget('hsk1-l01', 'pptx', 'x/slides.pptx', folder),
    ).toEqual({ folder: 'hsk-lessons/hsk1-l01', name: 'slides.pptx' });
    expect(cloudinaryTarget('hsk1-l01', 'image', 'x/a.png', folder)).toEqual({
      folder: 'hsk-lessons/hsk1-l01/images',
      name: 'a',
    });
    expect(cloudinaryTarget('hsk1-l09', 'audio', 'x/a.mp3', null).folder).toBe(
      'hsk-lessons/hsk1-l09/audio',
    );
  });

  it('chỉ nhận thư mục dưới hsk-lessons/', () => {
    expect(isValidFolder('hsk-lessons/hsk1-l01/audio')).toBe(true);
    expect(isValidFolder('other/x')).toBe(false);
    expect(isValidFolder('hsk-lessons/../etc')).toBe(false);
  });
});

describe('resolveImport', () => {
  it('ghép track theo tên file trong thư mục bài, giữ thứ tự nhóm, tự nhận slides.pptx', () => {
    const r = resolveImport({
      ...base,
      files,
      audioMap: map(),
      audioMapDir: 'output',
    });
    expect(errors(r)).toEqual([]);
    expect(r.tracks.map((t) => [t.group, t.index, t.path])).toEqual([
      ['dialogue', 1, 'output/hsk1-l01/audio/01-1.mp3'],
      ['dialogue', 2, 'output/hsk1-l01/audio/01-2.MP3'],
      ['other', 1, 'output/hsk1-l01/audio/01-4.mp3'],
    ]);
    expect(r.pptxPath).toBe('output/hsk1-l01/slides.pptx');
    expect(r.uploads.map((u) => `${u.kind}:${u.folder}/${u.name}`)).toEqual([
      'audio:hsk-lessons/hsk1-l01/audio/01-1',
      'audio:hsk-lessons/hsk1-l01/audio/01-2',
      'audio:hsk-lessons/hsk1-l01/audio/01-4',
      'pptx:hsk-lessons/hsk1-l01/slides.pptx',
    ]);
    expect(r.unusedFiles).toEqual(['output/hsk1-l01/audio/spare.mp3']);
    expect([r.audioEntries, r.audioMatched]).toEqual([3, 3]);
  });

  it('không có mục của bài trong map thì cảnh báo, vẫn nhận pptx', () => {
    const r = resolveImport({
      ...base,
      lessonId: 'hsk1-l09',
      lessonDir: 'output/hsk1-l09',
      files: [f('output/hsk1-l09/slides.pptx')],
      audioMap: map(),
    });
    expect(errors(r)).toEqual([]);
    expect(
      r.issues.some((i) => /không có mục cho bài hsk1-l09/.test(i.message)),
    ).toBe(true);
    expect(r.uploads[0]).toMatchObject({
      kind: 'pptx',
      folder: 'hsk-lessons/hsk1-l09',
      name: 'slides.pptx',
    });
  });

  it('lỗi: file thiếu, tên mơ hồ, không phải audio, thư mục Cloudinary sai, hai pptx', () => {
    expect(
      errors(
        resolveImport({
          ...base,
          files,
          audioMap: map({ otherTracks: ['nope.mp3'] }),
        }),
      ).join(),
    ).toMatch(/Không thấy file "nope.mp3"/);
    expect(
      errors(
        resolveImport({
          ...base,
          files: [...files, f('output/hsk1-l01/extra/01-4.mp3')],
          audioMap: map(),
        }),
      ).join(),
    ).toMatch(/khớp 2 file/);
    expect(
      errors(
        resolveImport({
          ...base,
          files,
          audioMap: map({ otherTracks: ['x.txt'] }),
        }),
      ).join(),
    ).toMatch(/không phải file âm thanh/);
    expect(
      errors(
        resolveImport({
          ...base,
          files,
          audioMap: map({ cloudinaryFolder: 'evil/../x' }),
        }),
      ).join(),
    ).toMatch(/cloudinaryFolder/);
    expect(
      errors(
        resolveImport({
          ...base,
          files: [...files, f('output/hsk1-l01/b.pptx')],
          audioMap: map(),
        }),
      ).join(),
    ).toMatch(/2 file PowerPoint/);
  });

  it('cùng file ở hai mục hoặc hai file cùng đích Cloudinary là lỗi', () => {
    expect(
      errors(
        resolveImport({
          ...base,
          files,
          audioMap: map({ otherTracks: ['01-1.mp3'] }),
        }),
      ).join(),
    ).toMatch(/hai lần/);
    const dup = [...files, f('output/hsk1-l01/audio/sub/01-4.mp3')];
    // đường dẫn đầy đủ để không bị coi là tên mơ hồ, nhưng vẫn cùng đích 01-4
    const r = resolveImport({
      ...base,
      files: dup,
      audioMap: map({
        dialogueTracks: ['audio/sub/01-4.mp3'],
        otherTracks: ['audio/01-4.mp3'],
      }),
      audioMapDir: 'output/hsk1-l01',
    });
    expect(errors(r).join()).toMatch(/cùng đích Cloudinary/);
  });

  it('audio-map sai định dạng là lỗi', () => {
    expect(
      errors(resolveImport({ ...base, files, audioMap: { foo: 1 } })).join(),
    ).toMatch(/audio-map/);
  });
});
