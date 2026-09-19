// Xuất TOÀN BỘ nội dung học tập (từ vựng, ví dụ, ngữ pháp, hội thoại, bài tập, đề thi thử) ra MỘT file CSV để giáo viên
// tiếng Trung rà pinyin / nghĩa / ví dụ. Nội dung mẫu do AI soạn nên PHẢI được rà trước khi cho học sinh thật dùng.
//
// Chạy:  bun run content:review [-- --out đường/dẫn/content-review.csv]
// Mở file bằng Excel/Google Sheets (đã có BOM UTF-8 và dấu phẩy phân cột). Giáo viên chỉ cần điền 3 cột cuối:
//   "Kết luận" (Đúng / Sửa / Xoá), "Sửa lại thành", "Ghi chú". Gửi lại file để áp dụng vào JSON.
//
// Cột "Vị trí" cho biết chính xác nơi sửa: file JSON + đường dẫn trường (vd hsk1/l01.json › blocks[2].points[0].examples[1]).
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = join(root, 'public', 'content');
const argOut = process.argv.indexOf('--out');
const outPath = resolve(argOut > 0 ? process.argv[argOut + 1] : join(root, 'content-review.csv'));

const read = (rel) => JSON.parse(readFileSync(join(contentDir, rel), 'utf8'));
const loc = (v, lang) => (v && typeof v === 'object' ? (v[lang] ?? '') : '');
const HEADER = [
  'Loại', 'Vị trí', 'Mã', 'Chữ Hán', 'Pinyin', 'Nghĩa (Việt)', 'Nghĩa (Anh)', 'Ghi chú của nội dung',
  'Kết luận (Đúng/Sửa/Xoá)', 'Sửa lại thành', 'Ghi chú của giáo viên',
];
const rows = [];
const add = (kind, place, id, hanzi, pinyin, vi, en, note = '') =>
  rows.push([kind, place, id, hanzi, pinyin, vi, en, note, '', '', '']);

// ── Từ vựng và câu ví dụ theo cấp ─────────────────────────────────────────
const index = read('index.json');
for (const level of index.levels) {
  const words = read(level.wordsFile).words;
  words.forEach((w, i) => {
    const at = `${level.wordsFile} › words[${i}]`;
    add('Từ vựng', at, w.id, w.hanzi, w.pinyin, loc(w.meaning, 'vi'), loc(w.meaning, 'en'), `loại từ: ${w.pos}`);
    (w.radicals ?? []).forEach((r, k) =>
      add('Bộ thủ', `${at}.radicals[${k}]`, w.id, r.char, '', loc(r.meaning, 'vi'), loc(r.meaning, 'en')),
    );
    if (w.example) {
      add('Câu ví dụ của từ', `${at}.example`, w.id, w.example.hanzi, w.example.pinyin, loc(w.example.meaning, 'vi'), loc(w.example.meaning, 'en'));
    }
  });
}

// ── Bài học ───────────────────────────────────────────────────────────────
const exerciseRows = (file, base, items) =>
  items.forEach((ex, i) => {
    const at = `${file} › ${base}[${i}]`;
    const options = (ex.options ?? []).map((o) => `${o.id}) ${o.text ?? ''}`).join(' | ');
    const detail = {
      mc: `${ex.stem} — đáp án: ${ex.answerId} — ${options}`,
      'fill-in': `${ex.sentence} — đáp án: ${(ex.accepted ?? []).join(' / ')}${ex.pinyinHint ? ` — gợi ý: ${ex.pinyinHint}` : ''}`,
      order: `Sắp xếp: ${(ex.tokens ?? []).join(' ')} — đáp án: ${(ex.answer ?? []).join(' ')}`,
      listen: `Nghe: ${ex.audio?.tts?.text ?? ex.audio?.url ?? ''} — đáp án: ${ex.answerId} — ${options}`,
    }[ex.type] ?? '';
    add(`Bài tập (${ex.type})`, at, ex.id, '', '', detail, '', `giải thích (vi): ${loc(ex.explanation, 'vi')}`);
  });

for (const level of index.levels) {
  for (const summary of level.lessons) {
    const lesson = read(summary.file);
    add('Bài học', summary.file, lesson.id, '', '', loc(lesson.title, 'vi'), loc(lesson.title, 'en'), loc(lesson.summary, 'vi'));
    lesson.blocks.forEach((block, b) => {
      const base = `blocks[${b}]`;
      if (block.type === 'grammar') {
        block.points.forEach((p, i) => {
          const at = `${summary.file} › ${base}.points[${i}]`;
          const pattern = p.pattern.map((part) => part.text).join(' + ');
          add('Ngữ pháp', at, p.id, pattern, '', loc(p.title, 'vi'), loc(p.title, 'en'), `giải thích: ${loc(p.explanation, 'vi')}`);
          if (p.vsVietnamese) add('Ngữ pháp · so với tiếng Việt', at, p.id, '', '', loc(p.vsVietnamese, 'vi'), loc(p.vsVietnamese, 'en'));
          (p.commonMistakes ?? []).forEach((m, k) => add('Ngữ pháp · lỗi thường gặp', `${at}.commonMistakes[${k}]`, p.id, '', '', loc(m, 'vi'), loc(m, 'en')));
          p.examples.forEach((e, k) => add(`Ví dụ ngữ pháp (mức ${e.level})`, `${at}.examples[${k}]`, p.id, e.hanzi, e.pinyin, loc(e.meaning, 'vi'), loc(e.meaning, 'en')));
        });
      } else if (block.type === 'dialogue') {
        const name = (id) => block.speakers.find((s) => s.id === id)?.name ?? id;
        block.lines.forEach((l, i) =>
          add('Hội thoại', `${summary.file} › ${base}.lines[${i}]`, block.id, l.hanzi, l.pinyin, loc(l.meaning, 'vi'), loc(l.meaning, 'en'), `người nói: ${name(l.speakerId)}`),
        );
      } else if (block.type === 'exercises') {
        exerciseRows(summary.file, `${base}.items`, block.items);
      }
    });
  }
}

// ── Đề thi thử ────────────────────────────────────────────────────────────
for (const test of index.mockTests ?? []) {
  const data = read(test.file);
  add('Đề thi thử', test.file, data.id, '', '', loc(data.title, 'vi'), loc(data.title, 'en'), `${data.durationSec / 60} phút, đạt ≥ ${data.passPercent}%`);
  data.sections.forEach((section, s) => exerciseRows(test.file, `sections[${s}].questions`, section.questions));
}

// ── Ghi CSV (RFC 4180, BOM để Excel mở đúng tiếng Việt) ────────────────────
const cell = (v) => {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = `﻿${[HEADER, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, csv);

const byKind = {};
for (const r of rows) byKind[r[0].replace(/ \(.*\)$/, '')] = (byKind[r[0].replace(/ \(.*\)$/, '')] ?? 0) + 1;
console.log(`Đã ghi ${rows.length} dòng cần rà vào ${outPath}`);
console.log(Object.entries(byKind).map(([k, n]) => `  ${k}: ${n}`).join('\n'));
