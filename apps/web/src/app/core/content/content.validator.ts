import {
  CONTENT_SCHEMA_VERSION,
  ContentIndex,
  Lesson,
  WordsFile,
} from '../models/learning/content.model';
import { MockTest } from '../models/learning/mock-test.model';

/** Lỗi nội dung: file thiếu (Vercel trả HTML 200 cho URL không tồn tại), sai schema, sai version. */
export class ContentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContentError';
  }
}

type Rec = Record<string, unknown>;

const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);

function need(cond: unknown, what: string): asserts cond {
  if (!cond) throw new ContentError(`Nội dung không hợp lệ: ${what}`);
}

function checkVersion(raw: unknown, what: string): Rec {
  need(isRec(raw), `${what} không phải object JSON (có thể file không tồn tại)`);
  need(
    raw['schemaVersion'] === CONTENT_SCHEMA_VERSION,
    `${what} có schemaVersion không được hỗ trợ`,
  );
  return raw;
}

const tts = (text: string) => ({ tts: { text, lang: 'zh-CN' as const } });

/** Nội dung JSON được phép bỏ `audio`; điền TTS từ chữ Hán để JSON gọn mà UI luôn có nguồn âm thanh. */
function fillAudio(item: Rec | undefined, hanzi: unknown): void {
  if (item && !item['audio'] && typeof hanzi === 'string') item['audio'] = tts(hanzi);
}

export function parseIndex(raw: unknown): ContentIndex {
  const json = checkVersion(raw, 'index.json');
  need(Array.isArray(json['levels']), 'index.json thiếu levels');
  for (const level of json['levels'] as Rec[]) {
    need(isRec(level) && typeof level['band'] === 'number', 'level thiếu band');
    need(typeof level['wordsFile'] === 'string', `level ${String(level['band'])} thiếu wordsFile`);
    need(Array.isArray(level['lessons']), `level ${String(level['band'])} thiếu lessons`);
    for (const lesson of level['lessons'] as Rec[]) {
      need(
        typeof lesson['id'] === 'string' && typeof lesson['file'] === 'string',
        'lesson thiếu id/file',
      );
    }
  }
  json['mockTests'] ??= [];
  need(Array.isArray(json['mockTests']), 'index.json: mockTests phải là mảng');
  for (const test of json['mockTests'] as Rec[]) {
    need(
      isRec(test) && typeof test['id'] === 'string' && typeof test['file'] === 'string',
      'mockTest thiếu id/file',
    );
  }
  return json as unknown as ContentIndex;
}

export function parseWords(raw: unknown): WordsFile {
  const json = checkVersion(raw, 'words.json');
  need(Array.isArray(json['words']), 'words.json thiếu words');
  for (const word of json['words'] as Rec[]) {
    need(
      isRec(word) &&
        typeof word['id'] === 'string' &&
        typeof word['hanzi'] === 'string' &&
        typeof word['pinyin'] === 'string' &&
        isRec(word['meaning']),
      `từ không hợp lệ: ${String((word as Rec)?.['id'])}`,
    );
    fillAudio(word, word['hanzi']);
    if (isRec(word['example'])) fillAudio(word['example'], word['example']['hanzi']);
  }
  return json as unknown as WordsFile;
}

const BLOCK_TYPES = ['vocabulary', 'grammar', 'dialogue', 'writing', 'exercises'];

export function parseLesson(raw: unknown): Lesson {
  const json = checkVersion(raw, 'bài học');
  need(typeof json['id'] === 'string' && isRec(json['title']), 'bài học thiếu id/title');
  need(Array.isArray(json['blocks']), `bài ${String(json['id'])} thiếu blocks`);

  const seen = new Set<string>();
  for (const block of json['blocks'] as Rec[]) {
    need(isRec(block) && typeof block['id'] === 'string', 'block thiếu id');
    need(BLOCK_TYPES.includes(block['type'] as string), `block ${String(block['id'])} có type lạ`);
    need(!seen.has(block['id'] as string), `block id trùng: ${String(block['id'])}`);
    seen.add(block['id'] as string);

    if (block['type'] === 'vocabulary')
      need(Array.isArray(block['wordIds']), 'vocabulary thiếu wordIds');
    if (block['type'] === 'grammar') {
      need(Array.isArray(block['points']), 'grammar thiếu points');
      for (const point of block['points'] as Rec[]) {
        for (const ex of (point['examples'] as Rec[] | undefined) ?? []) fillAudio(ex, ex['hanzi']);
      }
    }
    if (block['type'] === 'dialogue') {
      need(
        Array.isArray(block['speakers']) && Array.isArray(block['lines']),
        'dialogue thiếu speakers/lines',
      );
      for (const line of block['lines'] as Rec[]) fillAudio(line, line['hanzi']);
    }
    if (block['type'] === 'writing') need(Array.isArray(block['chars']), 'writing thiếu chars');
    if (block['type'] === 'exercises') need(Array.isArray(block['items']), 'exercises thiếu items');
  }
  return json as unknown as Lesson;
}

/** Dữ liệu nét chữ: hanzi-writer cần `strokes` và `medians` cùng độ dài. */
export function parseStrokeData(raw: unknown): unknown {
  need(
    isRec(raw) && Array.isArray(raw['strokes']) && Array.isArray(raw['medians']),
    'dữ liệu nét chữ',
  );
  return raw;
}

export function parseMockTest(raw: unknown): MockTest {
  const json = checkVersion(raw, 'đề thi thử');
  need(typeof json['id'] === 'string' && isRec(json['title']), 'đề thi thiếu id/title');
  need(
    typeof json['durationSec'] === 'number' && json['durationSec'] > 0,
    `đề ${String(json['id'])} thiếu durationSec hợp lệ`,
  );
  need(
    Array.isArray(json['sections']) && json['sections'].length > 0,
    `đề ${String(json['id'])} thiếu sections`,
  );
  for (const section of json['sections'] as Rec[]) {
    need(isRec(section) && Array.isArray(section['questions']), 'phần thi thiếu questions');
  }
  json['passPercent'] ??= 60;
  return json as unknown as MockTest;
}
