import type { HskVersion } from '@attendx/shared-types';

export const HSK_VERSIONS: readonly HskVersion[] = ['3.0', '2.0'];
export const DEFAULT_HSK_VERSION: HskVersion = '3.0';

/** HSK 3.0 có 9 band; HSK 2.0 chỉ có 6 cấp. */
export const MAX_BAND: Record<HskVersion, number> = { '3.0': 9, '2.0': 6 };

/** Hậu tố id cho bản KHÔNG mặc định (`hsk2-v2-l03`); 3.0 giữ id cũ (`hsk2-l03`) để tiến độ đã lưu không vỡ. */
const ID_SUFFIX: Record<HskVersion, string> = { '3.0': '', '2.0': '-v2' };

/** Khớp cả hai dạng id bài. Dùng chung cho schema và DTO. */
export const LESSON_ID_PATTERN = '^hsk\\d+(-v2)?-l\\d+$';
const LESSON_ID_RE = /^hsk(\d+)(-v2)?-l(\d+)$/;

const pad = (n: number) => String(n).padStart(2, '0');

export function lessonIdOf(
  version: HskVersion,
  band: number,
  order: number,
): string {
  return `hsk${band}${ID_SUFFIX[version]}-l${pad(order)}`;
}

/** Tách id bài; null nếu không đúng dạng. `order` lấy theo số (không quan tâm đệm 0). */
export function parseLessonId(
  id: string,
): { version: HskVersion; band: number; order: number } | null {
  const m = LESSON_ID_RE.exec(id);
  if (!m) return null;
  return {
    version: m[2] ? '2.0' : '3.0',
    band: Number(m[1]),
    order: Number(m[3]),
  };
}

export const versionOf = (x: { version?: HskVersion | null }): HskVersion =>
  x.version ?? DEFAULT_HSK_VERSION;
