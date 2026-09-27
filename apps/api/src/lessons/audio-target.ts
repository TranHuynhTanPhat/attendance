/**
 * Đường dẫn ghi URL âm thanh trong `lesson.json` (sinh bởi `audio-filename.ts` từ tên file, không còn qua
 * `audio-map.json`), vd:
 *   `blocks[dialogue].passages[0].audioUrl`   — `[dialogue]` = khối có `type === 'dialogue'`, `[0]` = chỉ số mảng
 *   `media.audio[3].url`
 * Chỉ được ghi vào các thuộc tính chứa URL âm thanh (`audioUrl`, `url`, `fileUrl`) của phần tử ĐÃ CÓ trong bài.
 */
interface Segment {
  key: string;
  /** Chỉ số mảng (số) hoặc `type` của khối (chuỗi). */
  selector?: number | string;
}

const SEGMENT = /^([A-Za-z_]\w*)(?:\[(\d+|[A-Za-z][\w-]*)\])?$/;
const LEAF_KEYS = new Set(['audioUrl', 'url', 'fileUrl']);

export function parseTarget(target: string): Segment[] | null {
  const segments: Segment[] = [];
  for (const part of target.split('.')) {
    const m = SEGMENT.exec(part);
    if (!m) return null;
    segments.push({
      key: m[1],
      ...(m[2] === undefined
        ? {}
        : { selector: /^\d+$/.test(m[2]) ? Number(m[2]) : m[2] }),
    });
  }
  return segments.length >= 2 ? segments : null;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Tìm phần tử mà `target` trỏ tới. Trả về chuỗi lỗi (tiếng Việt) nếu đường dẫn sai. */
function locate(
  root: unknown,
  target: string,
): { holder: Record<string, unknown>; leaf: string } | string {
  const segments = parseTarget(target);
  if (!segments)
    return `target "${target}" sai cú pháp (vd blocks[dialogue].passages[0].audioUrl).`;
  const leafSeg = segments[segments.length - 1];
  if (leafSeg.selector !== undefined || !LEAF_KEYS.has(leafSeg.key)) {
    return `target "${target}" phải kết thúc bằng audioUrl, url hoặc fileUrl.`;
  }
  let current: unknown = root;
  for (const seg of segments.slice(0, -1)) {
    if (!isRec(current))
      return `target "${target}": "${seg.key}" không nằm trong một object.`;
    const value = current[seg.key];
    if (seg.selector === undefined) {
      current = value;
    } else if (!Array.isArray(value)) {
      return `target "${target}": "${seg.key}" không phải mảng.`;
    } else if (typeof seg.selector === 'number') {
      current = value[seg.selector];
      if (current === undefined)
        return `target "${target}": không có ${seg.key}[${seg.selector}] (mảng chỉ có ${value.length} phần tử).`;
    } else {
      const matches = value.filter(
        (v) => isRec(v) && v['type'] === seg.selector,
      );
      if (matches.length !== 1)
        return `target "${target}": ${matches.length === 0 ? 'không có' : 'có nhiều hơn một'} khối "${seg.selector}".`;
      current = matches[0];
    }
    if (current === undefined || current === null)
      return `target "${target}": "${seg.key}" không tồn tại trong bài.`;
  }
  if (!isRec(current)) return `target "${target}" không trỏ tới một object.`;
  return { holder: current, leaf: leafSeg.key };
}

/** null nếu `target` hợp lệ với bài này, ngược lại là thông báo lỗi. */
export function validateTarget(lesson: unknown, target: string): string | null {
  const found = locate(lesson, target);
  return typeof found === 'string' ? found : null;
}

/** Ghi `url` vào `target` của `lesson` (sửa tại chỗ — truyền bản sao). */
export function setTarget(lesson: unknown, target: string, url: string): void {
  const found = locate(lesson, target);
  if (typeof found === 'string') throw new Error(found);
  found.holder[found.leaf] = url;
}

/** Giá trị hiện có tại `target` (để báo "sẽ đổi từ X → Y"). */
export function getTarget(lesson: unknown, target: string): unknown {
  const found = locate(lesson, target);
  return typeof found === 'string' ? undefined : found.holder[found.leaf];
}
