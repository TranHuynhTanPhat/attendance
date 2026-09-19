import { Lesson, LessonBlock, LessonBlockType } from '../models/learning/content.model';

/** Đoạn URL của từng loại block: /learn/:lessonId/<đoạn>. Bài tập tổng hợp có đường dẫn là "practice". */
const SEGMENT: Record<LessonBlockType, string> = {
  vocabulary: 'vocabulary',
  grammar: 'grammar',
  dialogue: 'dialogue',
  writing: 'writing',
  exercises: 'practice',
};

/** Thứ tự học chuẩn của một bài. */
export const BLOCK_ORDER: readonly LessonBlockType[] = [
  'vocabulary',
  'grammar',
  'dialogue',
  'writing',
  'exercises',
];

/**
 * Các loại block ĐÃ có màn hình. Thêm vào đây khi làm xong màn tương ứng — lesson-overview và nút
 * "tiếp tục" chỉ dẫn tới các loại này nên không bao giờ sinh liên kết chết.
 */
export const AVAILABLE_BLOCK_TYPES: readonly LessonBlockType[] = [
  'vocabulary',
  'grammar',
  'dialogue',
  'writing',
  'exercises',
];

/** Các block hiển thị thành tab ở đầu trang bài học (màn nằm trong khung chính). Luyện viết/bài tập mở ở khung tập trung. */
export const TAB_BLOCK_TYPES: readonly LessonBlockType[] = ['vocabulary', 'grammar', 'dialogue'];

export function blockRoute(lessonId: string, type: LessonBlockType): string[] {
  return ['/learn', lessonId, SEGMENT[type]];
}

export function isBlockAvailable(type: LessonBlockType): boolean {
  return AVAILABLE_BLOCK_TYPES.includes(type);
}

/** Các block của bài theo thứ tự học chuẩn (mỗi loại tối đa một block). */
export function orderedBlocks(lesson: Lesson): LessonBlock[] {
  return BLOCK_ORDER.map((type) => lesson.blocks.find((b) => b.type === type)).filter(
    (b): b is LessonBlock => !!b,
  );
}

/** Block kế tiếp (đã có màn hình) sau `current`; null nếu hết. */
export function nextAvailableBlock(lesson: Lesson, current: LessonBlockType): LessonBlock | null {
  const ordered = orderedBlocks(lesson);
  const at = ordered.findIndex((b) => b.type === current);
  return ordered.slice(at + 1).find((b) => isBlockAvailable(b.type)) ?? null;
}

/** Luyện phát âm không phải block của bài (nội dung lấy từ block từ vựng) nên có đường dẫn riêng ở khung tập trung. */
export function pronounceRoute(lessonId: string): string[] {
  return ['/learn', lessonId, 'pronounce'];
}

/** Bài có từ vựng để luyện phát âm không. */
export function hasPronunciation(lesson: Lesson): boolean {
  return lesson.blocks.some((b) => b.type === 'vocabulary' && b.wordIds.length > 0);
}
