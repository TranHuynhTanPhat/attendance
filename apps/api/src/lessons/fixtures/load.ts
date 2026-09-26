import { readFileSync } from 'fs';
import { join } from 'path';
import type { Lesson, Word } from '@attendx/shared-types';

/** Bản sao ví dụ của skill soạn bài (đã validate sạch với cả hai schema) — dùng cho test. */
export const exampleLesson = (): Lesson =>
  JSON.parse(
    readFileSync(join(__dirname, 'example-lesson.json'), 'utf8'),
  ) as Lesson;
export const exampleWords = (): Word[] =>
  JSON.parse(
    readFileSync(join(__dirname, 'example-words.json'), 'utf8'),
  ) as Word[];
