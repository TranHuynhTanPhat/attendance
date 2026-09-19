/// <reference types="node" />
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseCsvText } from '../../features/admin/exam-detail/question-import';
import { ContentIndex, WordsFile } from '../models/learning/content.model';

const root = process.cwd();
const read = <T>(rel: string): T =>
  JSON.parse(readFileSync(join(root, 'public', 'content', rel), 'utf8')) as T;

describe('scripts/export-content-review.mjs', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'review-')), 'review.csv');
  execFileSync('node', ['scripts/export-content-review.mjs', '--out', out], { cwd: root });
  const text = readFileSync(out, 'utf8');
  const table = parseCsvText(text);
  const [header, ...rows] = table;

  it('CSV có BOM (Excel mở đúng tiếng Việt), tiêu đề 11 cột và 3 cột cuối để giáo viên điền', () => {
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(header).toHaveLength(11);
    expect(header.slice(-3)).toEqual([
      'Kết luận (Đúng/Sửa/Xoá)',
      'Sửa lại thành',
      'Ghi chú của giáo viên',
    ]);
  });

  it('mọi dòng đủ 11 cột (dấu phẩy/xuống dòng trong ô được đóng ngoặc kép đúng) và 3 cột cuối để trống', () => {
    expect(rows.length).toBeGreaterThan(100);
    for (const row of rows) {
      expect(row, row.join('|')).toHaveLength(11);
      expect(row.slice(-3)).toEqual(['', '', '']);
    }
  });

  it('không sót nội dung: số dòng "Từ vựng" và "Câu ví dụ của từ" khớp file từ vựng thật', () => {
    const index = read<ContentIndex>('index.json');
    const words = index.levels.flatMap((l) => read<WordsFile>(l.wordsFile).words);
    expect(rows.filter((r) => r[0] === 'Từ vựng')).toHaveLength(words.length);
    expect(rows.filter((r) => r[0] === 'Câu ví dụ của từ')).toHaveLength(
      words.filter((w) => w.example).length,
    );
    expect(rows.filter((r) => r[0] === 'Bài học')).toHaveLength(
      index.levels.reduce((n, l) => n + l.lessons.length, 0),
    );
  });

  it('cột "Vị trí" chỉ đúng file + đường dẫn trường; pinyin/hán tự giữ nguyên dấu thanh', () => {
    const ni = rows.find((r) => r[0] === 'Từ vựng' && r[3] === '你好');
    expect(ni?.[1]).toMatch(/^hsk1\/words\.json › words\[\d+\]$/);
    expect(ni?.[4]).toBe('nǐ hǎo');
    expect(rows.some((r) => r[0] === 'Đề thi thử')).toBe(true);
  });
});
