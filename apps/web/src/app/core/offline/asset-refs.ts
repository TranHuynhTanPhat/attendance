import { ContentIndex, Lesson, LessonSummary, Word } from '../models/learning/content.model';
import { HskBand } from '../models/learning/hsk.model';
import { MockTest, MockTestSummary } from '../models/learning/mock-test.model';

/** Phạm vi một lần tải: một bài, hoặc mọi bài còn thiếu/cũ của một cấp. */
export type OfflineScope = { kind: 'lesson'; lessonId: string } | { kind: 'level'; band: HskBand };

/** Một file cần có để học ngoại tuyến. `optional`: thiếu thì bỏ qua thay vì làm hỏng cả gói (vd nét của chữ hiếm). */
export interface AssetRef {
  url: string;
  optional?: boolean;
}

export const contentPath = (relative: string) => `/content/${relative}`;

export const strokePath = (char: string): string | null => {
  const code = char.codePointAt(0);
  return code === undefined ? null : contentPath(`strokes/${code.toString(16)}.json`);
};

/** Khoá lưu trữ của một URL nội dung: bỏ query (`?v=`) để đổi phiên bản không làm mất khớp. */
export const contentKey = (url: string): string => url.split('?')[0];

export const isContentUrl = (url: string): boolean => contentKey(url).startsWith('/content/');

/** Mọi `url`/`slowUrl` của các trường `audio` ở bất kỳ độ sâu nào trong dữ liệu bài học. */
export function collectAudioUrls(value: unknown, out = new Set<string>()): string[] {
  if (Array.isArray(value)) {
    value.forEach((item) => collectAudioUrls(item, out));
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (key === 'audio' && child && typeof child === 'object') {
        const audio = child as { url?: unknown; slowUrl?: unknown };
        for (const url of [audio.url, audio.slowUrl])
          if (typeof url === 'string' && url) out.add(url);
      } else {
        collectAudioUrls(child, out);
      }
    }
  }
  return [...out];
}

const hanChars = (text: string): string[] => [...text].filter((ch) => /\p{Script=Han}/u.test(ch));

/**
 * Danh sách file để học trọn một bài khi không có mạng: mục lục (cho màn Lộ trình), file từ vựng của cấp
 * (SRS/ôn tập tra từ theo id), file bài, dữ liệu nét của mọi chữ trong bài, và âm thanh thật (nếu có `url`).
 * Bài mẫu dùng TTS của trình duyệt nên không có file âm thanh.
 */
export function lessonAssetRefs(
  index: ContentIndex,
  summary: LessonSummary,
  lesson: Lesson,
  words: Word[],
): AssetRef[] {
  const level = index.levels.find((l) => l.band === summary.band);
  const chars = new Set<string>();
  for (const word of words) {
    hanChars(word.hanzi).forEach((ch) => chars.add(ch));
    word.radicals?.forEach((r) => hanChars(r.char).forEach((ch) => chars.add(ch)));
  }
  for (const block of lesson.blocks) {
    if (block.type === 'writing') block.chars.forEach((ch) => chars.add(ch));
  }

  const refs: AssetRef[] = [{ url: contentPath('index.json') }];
  if (level) refs.push({ url: contentPath(level.wordsFile) });
  refs.push({ url: contentPath(summary.file) });
  for (const ch of chars) {
    const url = strokePath(ch);
    if (url) refs.push({ url, optional: true });
  }
  // Âm thanh KHÔNG optional: gói báo "sẵn sàng" mà thiếu tiếng thì sai ý nghĩa; URL hỏng phải làm lần tải thất bại
  // để người soạn nội dung biết và người học bấm thử lại.
  for (const url of collectAudioUrls([lesson, words])) refs.push({ url });
  return refs;
}

/**
 * Danh sách file để làm trọn một đề thi thử khi không có mạng: mục lục (màn danh sách đề đọc từ đó), file đề, và âm
 * thanh thật của các câu nghe (nếu có `url`). Câu hỏi nằm ngay trong file đề nên KHÔNG cần file từ vựng hay nét chữ.
 * Đề mẫu dùng TTS của trình duyệt nên thường không có file âm thanh.
 */
export function mockAssetRefs(summary: MockTestSummary, test: MockTest): AssetRef[] {
  const refs: AssetRef[] = [{ url: contentPath('index.json') }, { url: contentPath(summary.file) }];
  // Âm thanh KHÔNG optional: đề báo "sẵn sàng" mà thiếu tiếng thì thí sinh mất câu nghe giữa giờ thi.
  for (const url of collectAudioUrls(test)) refs.push({ url });
  return refs;
}
