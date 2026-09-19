// Phân tích các tệp thu hiệu chỉnh chấm thanh điệu (xuất từ màn phát âm mở với `?debug=1`).
// Chạy:  bun run tone:calibrate -- <thư-mục-hoặc-tệp>...   [--json]
//
// Với mỗi tệp, script CHẤM LẠI từ dữ liệu cao độ thô bằng mã hiện tại trong src/app/core/speech/tone.util.ts (nên
// sửa ngưỡng xong chạy lại là thấy tác động ngay, không cần thu lại), rồi in:
//   1. đọc ĐÚNG: điểm theo từng thanh (n, trung bình, p10/p50/p90) và tỉ lệ nghe ra đúng thanh;
//   2. cố ý đọc SAI: tỉ lệ bị chấm nhầm là đúng thanh (chấp nhận nhầm) và điểm trung bình;
//   3. ngưỡng "tốt ≥ 80" / "khá ≥ 60" đang dùng ở giao diện có phân tách được hai nhóm không, kèm ngưỡng tốt nhất;
//   4. từng người nói (để phát hiện giọng/micro bất thường) và các lần không chấm được;
//   5. số lần kết quả chấm lúc thu KHÁC kết quả chấm lại (mã đã đổi từ lúc thu).
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const speechDir = join(root, 'src', 'app', 'core', 'speech');
const args = process.argv.slice(2);
const asJson = args.includes('--json');
const inputs = args.filter((a) => !a.startsWith('--'));
if (inputs.length === 0) {
  console.error('Cách dùng: node scripts/tone-calibration.mjs <thư-mục-hoặc-tệp>... [--json]');
  process.exit(2);
}

// ── nạp mã chấm hiện tại (TypeScript → ESM tạm) ─────────────────────────────
async function loadScoring() {
  const out = mkdtempSync(join(tmpdir(), 'tone-calib-'));
  for (const name of ['pitch.util', 'tone.util']) {
    const source = readFileSync(join(speechDir, `${name}.ts`), 'utf8');
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
    });
    writeFileSync(join(out, `${name}.mjs`), outputText.replace(/from '\.\/pitch\.util'/g, "from './pitch.util.mjs'"));
  }
  return import(pathToFileURL(join(out, 'tone.util.mjs')).href);
}

function collect(paths) {
  const files = [];
  for (const p of paths) {
    const full = resolve(p);
    if (statSync(full).isDirectory()) {
      for (const f of readdirSync(full)) if (f.endsWith('.json')) files.push(join(full, f));
    } else files.push(full);
  }
  return files;
}

const pct = (n, d) => (d === 0 ? '—' : `${Math.round((100 * n) / d)}%`);
const mean = (xs) => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length);
const quantile = (xs, q) => {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
const f1 = (x) => (x === null ? '—' : x.toFixed(1));
const pad = (v, w) => String(v).padEnd(w);
function table(title, header, rows) {
  console.log(`\n${title}`);
  if (rows.length === 0) return console.log('  (chưa có dữ liệu)');
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
  console.log('  ' + header.map((h, i) => pad(h, widths[i])).join('  '));
  console.log('  ' + widths.map((w) => '-'.repeat(w)).join('  '));
  for (const r of rows) console.log('  ' + r.map((c, i) => pad(c, widths[i])).join('  '));
}

const { analyzeUtterance, WRONG_TONE_CAP } = await loadScoring();
const records = [];
const skipped = [];
for (const file of collect(inputs)) {
  try {
    const json = JSON.parse(readFileSync(file, 'utf8'));
    if (json.format !== 'attendx-tone-calibration') throw new Error('sai định dạng');
    records.push({ file, ...json });
  } catch (e) {
    skipped.push(`${file}: ${e.message}`);
  }
}

// ── chấm lại ────────────────────────────────────────────────────────────────
const rows = []; // một dòng cho mỗi âm tiết được chấm
const failures = [];
let changed = 0;
for (const rec of records) {
  const analysis = analyzeUtterance(rec.frames, rec.word.syllables);
  if (!analysis.ok) {
    failures.push({ speaker: rec.speaker, intent: rec.intent, reason: analysis.reason, file: rec.file });
    continue;
  }
  if (rec.result?.ok && rec.result.overall !== analysis.overall) changed++;
  for (const s of analysis.syllables) {
    if (s.skipped || !s.score) continue;
    rows.push({
      speaker: rec.speaker,
      intent: rec.intent,
      expected: s.target.actual,
      detected: s.score.detected,
      score: s.score.score,
      error: s.score.error,
    });
  }
}

const tones = [1, 2, 3, 4];
const correct = rows.filter((r) => r.intent === 'correct');
const wrong = rows.filter((r) => r.intent === 'wrong');

const summary = {
  files: records.length,
  speakers: [...new Set(records.map((r) => r.speaker))].length,
  scoredSyllables: rows.length,
  failures: failures.length,
  changedSinceCapture: changed,
  wrongToneCap: WRONG_TONE_CAP,
};
console.log(`Đã đọc ${records.length} tệp thu (${summary.speakers} người nói), chấm được ${rows.length} âm tiết.`);
console.log(`Ngưỡng đang dùng trong mã: WRONG_TONE_CAP = ${WRONG_TONE_CAP}.`);
if (skipped.length) console.log(`Bỏ qua ${skipped.length} tệp không hợp lệ:\n  ${skipped.join('\n  ')}`);
if (rows.length === 0) console.log('\nChưa đủ dữ liệu: hãy thu ≥ 5 người nói × 4 thanh (đọc đúng + cố ý đọc sai) trên vài loại micro.');

table(
  '1. ĐỌC ĐÚNG — điểm theo thanh cần đọc (mong muốn: p10 cao, nghe ra đúng gần 100%)',
  ['Thanh', 'n', 'TB', 'p10', 'p50', 'p90', 'Nghe ra đúng'],
  tones
    .map((t) => [t, correct.filter((r) => r.expected === t)])
    .filter(([, xs]) => xs.length)
    .map(([t, xs]) => {
      const scores = xs.map((r) => r.score);
      return [t, xs.length, f1(mean(scores)), quantile(scores, 0.1), quantile(scores, 0.5), quantile(scores, 0.9), pct(xs.filter((r) => r.detected === r.expected).length, xs.length)];
    }),
);

table(
  '2. CỐ Ý ĐỌC SAI — mong muốn: tỉ lệ bị chấp nhận nhầm thấp, điểm thấp',
  ['Thanh cần đọc', 'n', 'TB', 'Nhầm là đúng thanh', 'Nghe ra thanh khác'],
  tones
    .map((t) => [t, wrong.filter((r) => r.expected === t)])
    .filter(([, xs]) => xs.length)
    .map(([t, xs]) => [t, xs.length, f1(mean(xs.map((r) => r.score))), pct(xs.filter((r) => r.detected === r.expected).length, xs.length), pct(xs.filter((r) => r.detected !== r.expected).length, xs.length)]),
);

if (correct.length && wrong.length) {
  const accuracyAt = (cut) =>
    (correct.filter((r) => r.score >= cut).length / correct.length + wrong.filter((r) => r.score < cut).length / wrong.length) / 2;
  const best = [...Array(101).keys()].map((cut) => ({ cut, acc: accuracyAt(cut) })).reduce((a, b) => (b.acc > a.acc ? b : a));
  table(
    '3. Ngưỡng ở giao diện (tốt ≥ 80, khá ≥ 60) có tách được "đúng" và "sai" không? (độ chính xác cân bằng)',
    ['Ngưỡng', 'Đúng đạt ngưỡng', 'Sai bị loại', 'Cân bằng'],
    [80, 60, best.cut].map((cut, i) => [
      i === 2 ? `${cut} (tốt nhất)` : cut,
      pct(correct.filter((r) => r.score >= cut).length, correct.length),
      pct(wrong.filter((r) => r.score < cut).length, wrong.length),
      `${Math.round(100 * accuracyAt(cut))}%`,
    ]),
  );
}

const speakers = [...new Set(rows.map((r) => r.speaker))];
table(
  '4. Theo người nói (đọc đúng) — phát hiện giọng/micro bất thường',
  ['Người nói', 'n', 'TB', 'p10', 'Nghe ra đúng'],
  speakers.map((sp) => {
    const xs = correct.filter((r) => r.speaker === sp);
    return [sp, xs.length, f1(mean(xs.map((r) => r.score))), xs.length ? quantile(xs.map((r) => r.score), 0.1) : '—', pct(xs.filter((r) => r.detected === r.expected).length, xs.length)];
  }),
);

if (failures.length) {
  const by = {};
  for (const f of failures) by[`${f.intent}/${f.reason}`] = (by[`${f.intent}/${f.reason}`] ?? 0) + 1;
  table('5. Lần thu KHÔNG chấm được (tách âm tiết/quá ngắn/không có tiếng)', ['Ý định/lý do', 'Số lần'], Object.entries(by));
}
if (changed) console.log(`\nLưu ý: ${changed} tệp có điểm tổng khác lúc thu — mã chấm đã đổi từ khi thu (đây là chủ ý nếu bạn vừa chỉnh ngưỡng).`);

if (asJson) console.log('\n' + JSON.stringify({ summary, rows, failures }, null, 2));
