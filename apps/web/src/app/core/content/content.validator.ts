import {
  CONTENT_SCHEMA_VERSION,
  ContentIndex,
  Lesson,
  LevelSummary,
  WordsFile,
} from '../models/learning/content.model';
import { DEFAULT_HSK_VERSION, isHskVersion } from '../models/learning/hsk.model';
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

/** `version` vắng ⇒ 3.0 (nội dung/bài cũ); có mà không phải phiên bản đã biết ⇒ lỗi (không đoán). */
function fillVersion(item: Rec, what: string): void {
  if (item['version'] === undefined || item['version'] === null) {
    item['version'] = DEFAULT_HSK_VERSION;
    return;
  }
  need(isHskVersion(item['version']), `${what} có version lạ: ${String(item['version'])}`);
}

const tts = (text: string) => ({ tts: { text, lang: 'zh-CN' as const } });

/**
 * Nội dung JSON được phép bỏ `audio`; điền TTS từ chữ Hán để JSON gọn mà UI luôn có nguồn âm thanh.
 * Từ vựng theo schema mới chỉ có `audioUrl` (mp3, có thể null): có URL thì dùng file thật kèm TTS dự phòng.
 */
function fillAudio(item: Rec | undefined, hanzi: unknown): void {
  if (!item || item['audio'] || typeof hanzi !== 'string') return;
  const url = item['audioUrl'];
  item['audio'] = typeof url === 'string' && url ? { url, ...tts(hanzi) } : tts(hanzi);
}

export function parseIndex(raw: unknown): ContentIndex {
  const json = checkVersion(raw, 'index.json');
  need(Array.isArray(json['levels']), 'index.json thiếu levels');
  for (const level of json['levels'] as Rec[]) {
    need(isRec(level) && typeof level['band'] === 'number', 'level thiếu band');
    need(typeof level['wordsFile'] === 'string', `level ${String(level['band'])} thiếu wordsFile`);
    need(Array.isArray(level['lessons']), `level ${String(level['band'])} thiếu lessons`);
    fillVersion(level, `level ${String(level['band'])}`);
    for (const lesson of level['lessons'] as Rec[]) {
      need(
        typeof lesson['id'] === 'string' && typeof lesson['file'] === 'string',
        'lesson thiếu id/file',
      );
      fillVersion(lesson, `lesson ${String(lesson['id'])}`);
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

/**
 * Bộ thủ: nội dung tĩnh cũ là `{char, meaning}`, bản soạn theo schema mới là mảng chuỗi (`["亻","尔"]`, không có nghĩa).
 * Chuẩn hoá về `{char, meaning}` (nghĩa rỗng thì giao diện chỉ hiện chữ).
 */
function normalizeRadicals(word: Rec): void {
  const radicals = word['radicals'];
  if (!Array.isArray(radicals)) {
    delete word['radicals'];
    return;
  }
  word['radicals'] = radicals.flatMap((r: unknown) =>
    typeof r === 'string' && r
      ? [{ char: r, meaning: { vi: '' } }]
      : isRec(r) && typeof r['char'] === 'string'
        ? [r]
        : [],
  );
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
    normalizeRadicals(word);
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
    if (block['type'] === 'exercises') {
      need(Array.isArray(block['items']), 'exercises thiếu items');
      resolveExerciseMedia(block, json['media']);
      // Câu nghe: bản ghi âm thật (`audio.fileUrl`) được ưu tiên, TTS là đường lùi.
      for (const item of block['items'] as Rec[]) {
        const audio = item['audio'];
        if (
          item['type'] === 'listen' &&
          isRec(audio) &&
          typeof audio['fileUrl'] === 'string' &&
          audio['fileUrl'] &&
          !audio['url']
        ) {
          audio['url'] = audio['fileUrl'];
        }
      }
    }
  }
  return json as unknown as Lesson;
}

/** Khoá ảnh: `key` tường minh, không có thì phần trước dấu `:` ở `alt` ("listen-p1-q1: mô tả"). */
const ALT_KEY = /^([a-z0-9]+(?:-[a-z0-9]+)*):\s*(.*)$/s;

/**
 * Dựng URL cho ảnh/âm thanh mà bài tập và phần bài tập tham chiếu theo KHOÁ (`image`, `images`, `audioKey`):
 * `imageUrl`/`imageAlt` ở câu và lựa chọn, `gallery`/`audio` ở phần. Khoá chưa có URL (file chưa tải lên) thì bỏ
 * qua im lặng — bài vẫn làm được bằng chữ.
 */
function resolveExerciseMedia(block: Rec, media: unknown): void {
  const images = new Map<string, { url: string; alt?: string }>();
  const audio = new Map<string, string>();
  if (isRec(media)) {
    for (const img of (Array.isArray(media['images']) ? media['images'] : []) as Rec[]) {
      if (!isRec(img) || typeof img['url'] !== 'string' || !img['url']) continue;
      const alt = typeof img['alt'] === 'string' ? img['alt'] : '';
      const fromAlt = ALT_KEY.exec(alt);
      const key = typeof img['key'] === 'string' ? img['key'] : fromAlt?.[1];
      if (!key) continue;
      images.set(key, { url: img['url'], alt: (img['key'] ? alt : fromAlt?.[2]) || undefined });
    }
    for (const a of (Array.isArray(media['audio']) ? media['audio'] : []) as Rec[]) {
      if (isRec(a) && typeof a['key'] === 'string' && typeof a['url'] === 'string' && a['url'])
        audio.set(a['key'], a['url']);
    }
  }
  const apply = (target: Rec, key: unknown): void => {
    const image = typeof key === 'string' ? images.get(key) : undefined;
    if (!image) return;
    target['imageUrl'] = image.url;
    if (image.alt) target['imageAlt'] = image.alt;
  };
  for (const item of block['items'] as Rec[]) {
    apply(item, item['image']);
    if (Array.isArray(item['options']))
      for (const o of item['options'] as Rec[]) apply(o, o['image']);
  }
  if (!Array.isArray(block['sections'])) return;
  for (const sec of block['sections'] as Rec[]) {
    need(
      isRec(sec) && typeof sec['id'] === 'string' && Array.isArray(sec['itemIds']),
      'phần bài tập không hợp lệ',
    );
    const gallery = ((sec['images'] as unknown[] | undefined) ?? []).flatMap((k) => {
      const image = typeof k === 'string' ? images.get(k) : undefined;
      return image ? [image] : [];
    });
    if (gallery.length > 0) sec['gallery'] = gallery;
    const url = typeof sec['audioKey'] === 'string' ? audio.get(sec['audioKey']) : undefined;
    if (url) sec['audio'] = { url };
  }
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

/** Mục lục từ API (`GET /content/index`): chỉ có `levels`, không có file/đề thi thử. */
export function parseApiIndex(raw: unknown): { levels: LevelSummary[] } {
  need(isRec(raw) && Array.isArray(raw['levels']), 'mục lục thiếu levels');
  for (const level of raw['levels'] as Rec[]) {
    need(isRec(level) && typeof level['band'] === 'number', 'level thiếu band');
    need(Array.isArray(level['lessons']), `level ${String(level['band'])} thiếu lessons`);
    for (const lesson of level['lessons'] as Rec[]) {
      need(
        typeof lesson['id'] === 'string' && isRec(lesson['title']),
        'bài trong mục lục thiếu id/title',
      );
    }
  }
  // API không có file tĩnh: điền chuỗi rỗng để dùng chung kiểu với nội dung tĩnh. Bản lưu offline từ trước khi có
  // phiên bản không có `version` ⇒ 3.0.
  const levels = (raw['levels'] as Rec[]).map((level) => {
    const out: Rec = {
      ...level,
      wordsFile: '',
      lessons: (level['lessons'] as Rec[]).map((lesson) => {
        const l: Rec = { ...lesson, file: '' };
        fillVersion(l, `bài ${String(l['id'])}`);
        return l;
      }),
    };
    fillVersion(out, `level ${String(level['band'])}`);
    return out;
  });
  return { levels } as unknown as { levels: LevelSummary[] };
}

/** Danh sách từ từ API (`GET /content/words`): một mảng, được bọc để dùng chung `parseWords`. */
export function parseWordList(raw: unknown): WordsFile {
  need(Array.isArray(raw), 'danh sách từ vựng không phải mảng');
  return parseWords({ schemaVersion: CONTENT_SCHEMA_VERSION, words: raw });
}
