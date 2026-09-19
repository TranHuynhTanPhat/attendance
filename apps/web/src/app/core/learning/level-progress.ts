import { LessonSummary, LevelSummary } from '../models/learning/content.model';

export interface LevelProgress {
  percent: number;
  blocksDone: number;
  blocks: number;
  lessonsDone: number;
  lessons: number;
}

/** Số block đã hoàn thành của một bài (bị chặn trên bởi tổng số block để dữ liệu cũ không làm % vượt 100). */
function doneOf(lesson: LessonSummary, done: (lessonId: string) => number): number {
  return Math.min(lesson.blockTypes.length, done(lesson.id));
}

/** Tiến độ hoàn thành một cấp HSK = số block đã xong / tổng số block của mọi bài trong cấp. */
export function levelProgress(
  level: LevelSummary | null | undefined,
  done: (lessonId: string) => number,
): LevelProgress {
  const lessons = level?.lessons ?? [];
  const blocks = lessons.reduce((sum, l) => sum + l.blockTypes.length, 0);
  const blocksDone = lessons.reduce((sum, l) => sum + doneOf(l, done), 0);
  return {
    percent: blocks === 0 ? 0 : Math.round((blocksDone / blocks) * 100),
    blocksDone,
    blocks,
    lessonsDone: lessons.filter(
      (l) => l.blockTypes.length > 0 && doneOf(l, done) === l.blockTypes.length,
    ).length,
    lessons: lessons.length,
  };
}

/** Bài kế tiếp nên học: bài đầu tiên chưa xong (ưu tiên bài đã học dở). null nếu đã xong hết. */
export function nextLesson(
  level: LevelSummary | null | undefined,
  done: (lessonId: string) => number,
): LessonSummary | null {
  const lessons = [...(level?.lessons ?? [])].sort((a, b) => a.order - b.order);
  const unfinished = lessons.filter((l) => doneOf(l, done) < l.blockTypes.length);
  return unfinished.find((l) => doneOf(l, done) > 0) ?? unfinished[0] ?? null;
}
