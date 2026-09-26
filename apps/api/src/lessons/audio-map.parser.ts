export class AudioMapFormatError extends Error {}

/** Cấu hình âm thanh của MỘT bài trong `audio-map.json`. */
export interface LessonAudioConfig {
  /** Thư mục đích trên Cloudinary (`cloudinaryFolder`), chưa chuẩn hoá; null nếu map không nêu. */
  folder: string | null;
  /** Bản ghi bài khoá (`dialogueTracks`), theo thứ tự. Là tên/đường dẫn file. */
  dialogue: string[];
  /** Các bản ghi còn lại (`otherTracks`), theo thứ tự. */
  other: string[];
}

export interface ParsedAudioMap {
  lessons: Record<string, LessonAudioConfig>;
  /** Số bài/mục không hiểu được (bỏ qua) — hiện thành cảnh báo. */
  skipped: number;
}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const LESSON_ID = /^hsk\d+-l\d+$/;

const names = (value: unknown): string[] | null =>
  Array.isArray(value) &&
  value.every((v) => typeof v === 'string' && v.trim() !== '')
    ? (value as string[]).map((v) => v.trim())
    : null;

/**
 * Đọc `audio-map.json`. Định dạng thật (một file cho cả bộ bài):
 * ```json
 * { "hsk1-l01": { "cloudinaryFolder": "hsk-lessons/hsk1-l01/audio/",
 *                 "dialogueTracks": ["01-1.mp3", "01-2.mp3"], "otherTracks": ["01-4.mp3"] } }
 * ```
 * Các file là bản ghi âm NGUYÊN ĐOẠN (không map từng câu). Khoá gốc không phải id bài (vd `schemaVersion`) bị bỏ qua.
 */
export function parseAudioMap(raw: unknown): ParsedAudioMap {
  if (!isRec(raw))
    throw new AudioMapFormatError(
      'audio-map phải là một object JSON {id bài: {...}}.',
    );
  const result: ParsedAudioMap = { lessons: {}, skipped: 0 };
  for (const [id, value] of Object.entries(raw)) {
    if (!LESSON_ID.test(id)) continue;
    if (!isRec(value)) {
      result.skipped++;
      continue;
    }
    const dialogue =
      value['dialogueTracks'] === undefined
        ? []
        : names(value['dialogueTracks']);
    const other =
      value['otherTracks'] === undefined ? [] : names(value['otherTracks']);
    if (!dialogue || !other) {
      result.skipped++; // dialogueTracks/otherTracks phải là mảng tên file
      continue;
    }
    const folder =
      typeof value['cloudinaryFolder'] === 'string'
        ? value['cloudinaryFolder']
        : null;
    result.lessons[id] = { folder, dialogue, other };
  }
  if (Object.keys(result.lessons).length === 0) {
    throw new AudioMapFormatError(
      'Không nhận ra định dạng audio-map: cần khoá là id bài (hsk1-l01…) với cloudinaryFolder/dialogueTracks/otherTracks.',
    );
  }
  return result;
}
