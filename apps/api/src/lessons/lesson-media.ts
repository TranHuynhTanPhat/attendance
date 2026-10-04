import type { LessonMedia } from '@attendx/shared-types';

/** Phần đầu của `alt` theo quy ước tác giả (`"listen-p1-q1: Nghe phần 1…"`) — dùng khi ảnh chưa khai `key`. */
const ALT_KEY = /^([a-z0-9]+(?:-[a-z0-9]+)*):\s/;

/** Khoá của một ảnh trong `media.images[]`: `key` tường minh, không có thì lấy phần trước dấu `:` ở `alt`. */
export function imageKeyOf(image: {
  key?: string;
  alt?: string;
}): string | null {
  return image.key ?? ALT_KEY.exec(image.alt ?? '')?.[1] ?? null;
}

/** Khoá suy ra từ TÊN FILE ảnh: bỏ đuôi và tiền tố `<lessonId>-` (`hsk2-l01-listen-p1-q1.jpg` → `listen-p1-q1`). */
export function imageKeyFromFileName(
  fileName: string,
  lessonId: string,
): string {
  const stem = fileName.replace(/\.[^.]+$/, '').toLowerCase();
  const prefix = `${lessonId.toLowerCase()}-`;
  return stem.startsWith(prefix) ? stem.slice(prefix.length) : stem;
}

/** Tập khoá ảnh đã khai (có `key` hoặc suy ra từ `alt`). */
export function imageKeys(media: LessonMedia | undefined): Set<string> {
  return new Set(
    (media?.images ?? []).flatMap((i) => {
      const k = imageKeyOf(i);
      return k ? [k] : [];
    }),
  );
}

/** Bảng khoá → URL của những ảnh đã có URL. */
export function imageUrlByKey(
  media: LessonMedia | undefined,
): Map<string, string> {
  const out = new Map<string, string>();
  for (const i of media?.images ?? []) {
    const k = imageKeyOf(i);
    if (k && i.url) out.set(k, i.url);
  }
  return out;
}
