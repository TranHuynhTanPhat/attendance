/// <reference types="node" />
// Spec này đọc file thật dưới public/content bằng Node fs (chỉ chạy trong `ng test`).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ContentBundle, lintContent } from './content.lint';

// `ng test` chạy với cwd = apps/web.
const dir = join(process.cwd(), 'public', 'content');
const read = <T>(rel: string): T => JSON.parse(readFileSync(join(dir, rel), 'utf8')) as T;

function loadBundle(): ContentBundle {
  const index = read<ContentBundle['index']>('index.json');
  const words: ContentBundle['words'] = {};
  const lessons: ContentBundle['lessons'] = {};
  const mocks: NonNullable<ContentBundle['mocks']> = {};
  for (const test of index.mockTests ?? []) {
    if (existsSync(join(dir, test.file))) mocks[test.file] = read(test.file);
  }
  for (const level of index.levels) {
    words[level.wordsFile] = read(level.wordsFile);
    for (const lesson of level.lessons) {
      if (existsSync(join(dir, lesson.file))) lessons[lesson.file] = read(lesson.file);
    }
  }
  const strokeChars = new Set<string>(
    readdirSync(join(dir, 'strokes'))
      .filter((f) => /^[0-9a-f]+\.json$/.test(f))
      .map((f) => String.fromCodePoint(parseInt(f.replace('.json', ''), 16))),
  );
  return { index, words, lessons, mocks, strokeChars };
}

describe('nội dung mẫu (public/content)', () => {
  it('nhất quán: pinyin khớp chữ Hán, id tham chiếu tồn tại, đáp án hợp lệ, đủ dữ liệu nét', () => {
    expect(lintContent(loadBundle())).toEqual([]);
  });

  it('lint thật sự bắt lỗi (không phải luôn xanh)', () => {
    const bundle = loadBundle();
    const first = Object.values(bundle.words)[0].words[0];
    const broken = structuredClone(bundle);
    Object.values(broken.words)[0].words[0] = { ...first, pinyin: 'nǐ' }; // 你好 nhưng chỉ 1 âm tiết
    const lesson = Object.values(broken.lessons)[0];
    const vocab = lesson.blocks.find((b) => b.type === 'vocabulary');
    if (vocab?.type === 'vocabulary') vocab.wordIds.push('w-khong-ton-tai');

    const problems = lintContent(broken);
    expect(problems.some((p) => p.includes('không khớp số chữ Hán'))).toBe(true);
    expect(problems.some((p) => p.includes('w-khong-ton-tai'))).toBe(true);
  });

  it('đề thi thử được nạp và kiểm tra (không bỏ sót)', () => {
    const bundle = loadBundle();
    expect(Object.keys(bundle.mocks ?? {})).toEqual(['mock/hsk1-mini.json']);
    const broken = structuredClone(bundle);
    const test = Object.values(broken.mocks ?? {})[0];
    test.sections[0].questions[0].skill = 'writing'; // sai kỹ năng so với phần
    test.sections[1].questions[0].id = test.sections[0].questions[1].id; // trùng id
    const problems = lintContent(broken);
    expect(problems.some((p) => p.includes('nằm trong phần'))).toBe(true);
    expect(problems.some((p) => p.includes('trùng id'))).toBe(true);
  });
});
