export class AudioMapFormatError extends Error {}

/** Một mục của `audio-map.json`: một file âm thanh → một vị trí (`target`) trong `lesson.json` + đích Cloudinary. */
export interface AudioMapEntry {
  lesson: string;
  /** Tên file trong thư mục bài (đã đổi tên theo quy ước), vd `hsk1-l01-dialogue-p1.mp3`. */
  file: string;
  /** Tên file gốc trong giáo trình (chỉ để tham khảo). */
  source?: string;
  kind?: string;
  title?: string;
  /** Các lượt lời mà bản ghi phủ (`"1-2"`), chỉ để đối chiếu với `passages`. */
  lines?: string;
  /** Đường dẫn trong `lesson.json` cần ghi URL, vd `blocks[dialogue].passages[0].audioUrl`, `media.audio[3].url`. */
  target: string;
  /** Public id đích trên Cloudinary (kèm đuôi), vd `hsk-lessons/hsk1-l01/audio/hsk1-l01-dialogue-p1.mp3`. */
  cloudinary: string;
}

export interface ParsedAudioMap {
  entries: AudioMapEntry[];
  /** Số mục hỏng (bỏ qua) — hiện thành cảnh báo. */
  skipped: number;
}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const LESSON_ID = /^hsk\d+-l\d+$/;
const str = (v: unknown): v is string =>
  typeof v === 'string' && v.trim() !== '';

/**
 * Đọc `audio-map.json` — MỘT file cho cả bộ bài, là mảng:
 * ```json
 * [{ "lesson": "hsk1-l01", "file": "hsk1-l01-dialogue-p1.mp3", "source": "01-1.mp3", "kind": "dialogue",
 *    "title": "Đoạn hội thoại 1", "lines": "1-2", "target": "blocks[dialogue].passages[0].audioUrl",
 *    "cloudinary": "hsk-lessons/hsk1-l01/audio/hsk1-l01-dialogue-p1.mp3" }, …]
 * ```
 * (cũng nhận `{ "entries": [...] }`). Mục thiếu `lesson`/`file`/`target`/`cloudinary` bị bỏ qua và đếm vào `skipped`.
 */
export function parseAudioMap(raw: unknown): ParsedAudioMap {
  const list = Array.isArray(raw)
    ? raw
    : isRec(raw) && Array.isArray(raw['entries'])
      ? raw['entries']
      : null;
  if (!list) {
    throw new AudioMapFormatError(
      'audio-map phải là một mảng các mục { lesson, file, target, cloudinary, … }.',
    );
  }
  const result: ParsedAudioMap = { entries: [], skipped: 0 };
  for (const item of list) {
    if (
      !isRec(item) ||
      !str(item['lesson']) ||
      !LESSON_ID.test(item['lesson']) ||
      !str(item['file']) ||
      !str(item['target']) ||
      !str(item['cloudinary'])
    ) {
      result.skipped++;
      continue;
    }
    result.entries.push({
      lesson: item['lesson'],
      file: item['file'].trim(),
      target: item['target'].trim(),
      cloudinary: item['cloudinary'].trim(),
      ...(str(item['source']) ? { source: item['source'] } : {}),
      ...(str(item['kind']) ? { kind: item['kind'] } : {}),
      ...(str(item['title']) ? { title: item['title'] } : {}),
      ...(str(item['lines']) ? { lines: item['lines'] } : {}),
    });
  }
  if (result.entries.length === 0) {
    throw new AudioMapFormatError(
      'audio-map không có mục hợp lệ nào (cần lesson, file, target, cloudinary).',
    );
  }
  return result;
}
