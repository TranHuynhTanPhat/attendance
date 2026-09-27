import { ImportBundle, ImportFileInfo } from '../../../core/models/lesson-import.model';

/** Kết quả đọc một file JSON: giá trị đã parse, hoặc lỗi cú pháp để báo đúng tên file. */
export class JsonReadError {
  constructor(readonly message: string) {}
}

export type JsonKind = 'lesson' | 'words' | 'unknown';

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);

export const dirOf = (path: string): string => path.split('/').slice(0, -1).join('/');
export const baseOf = (path: string): string => path.split('/').pop() ?? path;
const isUnder = (path: string, dir: string): boolean => dir === '' || path.startsWith(`${dir}/`);
const isAncestorOrSame = (dir: string, of: string): boolean => dir === of || isUnder(of, dir);

/** File rác của hệ điều hành/trình soạn thảo: bỏ qua ngay từ lúc quét. */
export function isIgnoredPath(path: string): boolean {
  const parts = path.split('/');
  return parts.some(
    (p) => p.startsWith('.') || p === '__MACOSX' || p === 'Thumbs.db' || p === 'desktop.ini',
  );
}

const isWordLike = (v: unknown): boolean =>
  isRec(v) && typeof v['id'] === 'string' && /^w-/.test(v['id']) && typeof v['hanzi'] === 'string';

/**
 * Phân loại JSON theo NỘI DUNG (không theo tên file): lesson có `blocks`; words là mảng từ `w-…` (hoặc `{words}`).
 * Không còn phân loại "audio-map" — bản soạn mới không có file cấu hình audio riêng, xem `scanFolder`.
 */
export function classifyJson(_path: string, json: unknown): JsonKind {
  if (Array.isArray(json)) {
    return json.length > 0 && json.every(isWordLike) ? 'words' : 'unknown';
  }
  if (!isRec(json)) return 'unknown';
  if (typeof json['id'] === 'string' && Array.isArray(json['blocks'])) return 'lesson';
  if (Array.isArray(json['words'])) return 'words';
  return 'unknown';
}

export interface ScannedLesson {
  lessonPath: string;
  lessonDir: string;
  lessonId: string | null;
  title: string;
  bundle: ImportBundle;
  /** Lỗi/cảnh báo phát hiện ở bước quét (trước khi hỏi server). */
  problems: string[];
}

export interface ScanResult {
  lessons: ScannedLesson[];
  problems: string[];
}

const wordsOf = (json: unknown): unknown[] =>
  Array.isArray(json) ? json : isRec(json) && Array.isArray(json['words']) ? json['words'] : [];

const vocabIds = (lesson: unknown): string[] => {
  if (!isRec(lesson) || !Array.isArray(lesson['blocks'])) return [];
  return (lesson['blocks'] as unknown[]).flatMap((b) =>
    isRec(b) && b['type'] === 'vocabulary' && Array.isArray(b['wordIds'])
      ? (b['wordIds'] as unknown[]).filter((id): id is string => typeof id === 'string')
      : [],
  );
};

/**
 * Gom thư mục được kéo vào thành các gói "một bài". Hàm thuần: nhận danh sách file (đã bỏ file rác) và JSON đã
 * đọc. Cấu trúc điển hình (khớp `docs/hsk3-l01` — KHÔNG còn `audio-map.json`, ghép audio hoàn toàn theo tên file,
 * xem `apps/api/src/lessons/audio-filename.ts`):
 *   output/hsk1-l01/{lesson.json, words.json, slides.pptx, audio/*.mp3} … + output/all-words.json (tuỳ chọn)
 * - Thư mục chứa `lesson.json` = một bài; id bài lấy từ JSON (tên thư mục chỉ để đối chiếu).
 * - Từ vựng: `words.json` của chính bài + các file words ở thư mục cha (all-words, nếu có) — chỉ lấy từ có trong
 *   block vocabulary để gói gửi đi gọn; từ của thư mục bài thắng khi trùng id.
 * - File gửi kèm cho server: mọi file nằm dưới thư mục bài (server tự nhận diện pptx/ảnh/audio và tự ghép audio
 *   theo tên).
 */
export function scanFolder(
  files: readonly ImportFileInfo[],
  jsons: ReadonlyMap<string, unknown>,
): ScanResult {
  const problems: string[] = [];
  const kinds = new Map<string, JsonKind>();
  for (const file of files) {
    if (!file.path.toLowerCase().endsWith('.json')) continue;
    const json = jsons.get(file.path);
    if (json instanceof JsonReadError) {
      problems.push(`${file.path}: không đọc được JSON (${json.message})`);
      continue;
    }
    if (json === undefined) continue;
    kinds.set(file.path, classifyJson(file.path, json));
  }
  const pathsOf = (kind: JsonKind) => [...kinds].filter(([, k]) => k === kind).map(([p]) => p);

  const lessonPaths = pathsOf('lesson');
  const wordsPaths = pathsOf('words');
  if (lessonPaths.length === 0)
    problems.push('Không tìm thấy lesson.json nào trong thư mục đã kéo.');

  const lessons: ScannedLesson[] = lessonPaths.map((lessonPath) => {
    const lessonDir = dirOf(lessonPath);
    const lesson = jsons.get(lessonPath);
    const lessonProblems: string[] = [];
    const lessonId = isRec(lesson) && typeof lesson['id'] === 'string' ? lesson['id'] : null;
    const title =
      isRec(lesson) && isRec(lesson['title']) && typeof lesson['title']['vi'] === 'string'
        ? lesson['title']['vi']
        : '';
    if (lessonPaths.filter((p) => dirOf(p) === lessonDir).length > 1) {
      lessonProblems.push(`Thư mục ${lessonDir || '(gốc)'} có hơn một lesson.json.`);
    }
    if (lessonId && baseOf(lessonDir) !== lessonId) {
      lessonProblems.push(
        `Tên thư mục "${baseOf(lessonDir)}" khác id bài "${lessonId}" (dùng id trong lesson.json).`,
      );
    }

    // Từ vựng: của bài trước, rồi tới các file ở thư mục tổ tiên (gần nhất trước); chỉ lấy id có trong vocabulary.
    const wanted = new Set(vocabIds(lesson));
    const own = wordsPaths.filter((p) => dirOf(p) === lessonDir);
    const shared = wordsPaths
      .filter((p) => dirOf(p) !== lessonDir && isAncestorOrSame(dirOf(p), lessonDir))
      .sort((a, b) => dirOf(b).length - dirOf(a).length);
    const words = new Map<string, unknown>();
    for (const path of [...own, ...shared]) {
      for (const word of wordsOf(jsons.get(path))) {
        const id = isRec(word) && typeof word['id'] === 'string' ? word['id'] : null;
        if (!id || words.has(id)) continue;
        if (own.includes(path) || wanted.has(id)) words.set(id, word);
      }
    }

    const listed = files.filter((f) => isUnder(f.path, lessonDir));

    return {
      lessonPath,
      lessonDir,
      lessonId,
      title,
      problems: lessonProblems,
      bundle: {
        lesson,
        words: [...words.values()],
        lessonDir,
        files: listed.map((f) => ({ path: f.path, size: f.size })),
      },
    };
  });

  lessons.sort((a, b) =>
    (a.lessonId ?? a.lessonDir).localeCompare(b.lessonId ?? b.lessonDir, undefined, {
      numeric: true,
    }),
  );
  return { lessons, problems };
}
