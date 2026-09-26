import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import type { Lesson, Word } from '@attendx/shared-types';
import { resolveImport } from './import-resolver';
import {
  crossCheckLesson,
  validateLessonSchema,
  validateWordSchema,
} from './lesson-validation';

/**
 * Bộ dữ liệu soạn thật ở `docs/` gốc repo (tuỳ chọn — bỏ qua nếu không có): lesson qua schema, mọi từ qua schema,
 * audio-map ghép đủ file mp3 của thư mục bài.
 */
const docs = join(__dirname, '../../../../docs');
const lessonDir = join(docs, 'hsk1-l01');
const describeReal =
  existsSync(join(lessonDir, 'lesson.json')) &&
  existsSync(join(docs, 'audio-map.json'))
    ? describe
    : describe.skip;

const readJson = <T>(p: string) => JSON.parse(readFileSync(p, 'utf8')) as T;
const listFiles = (dir: string, rel = ''): { path: string; size: number }[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    const path = rel ? `${rel}/${name}` : name;
    return statSync(full).isDirectory()
      ? listFiles(full, path)
      : [{ path, size: statSync(full).size }];
  });

describeReal('bộ soạn thật trong docs/', () => {
  it('lesson.json qua schema và kiểm chéo', () => {
    const lesson = readJson<Lesson>(join(lessonDir, 'lesson.json'));
    expect(validateLessonSchema(lesson)).toEqual([]);
    expect(crossCheckLesson(lesson).filter((i) => i.level === 'error')).toEqual(
      [],
    );
  });

  it('mọi từ trong all-words.json và words.json qua schema; từ trùng id giống hệt', () => {
    const all = readJson<Word[]>(join(docs, 'all-words.json'));
    for (const w of all) expect(validateWordSchema(w)).toEqual([]);
    const byId = new Map(all.map((w) => [w.id, JSON.stringify(w)]));
    for (const w of readJson<Word[]>(join(lessonDir, 'words.json')))
      expect(byId.get(w.id)).toBe(JSON.stringify(w));
  });

  it('audio-map ghép đủ 9 file mp3 và pptx của hsk1-l01, không lỗi', () => {
    const lesson = readJson<Lesson>(join(lessonDir, 'lesson.json'));
    const r = resolveImport({
      lessonId: lesson.id,
      lessonDir: 'hsk1-l01',
      audioMap: readJson<unknown>(join(docs, 'audio-map.json')),
      audioMapDir: '',
      files: listFiles(docs).filter(
        (f) => f.path.startsWith('hsk1-l01/') || !f.path.includes('/'),
      ),
    });
    expect(r.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect([r.audioEntries, r.audioMatched]).toEqual([9, 9]);
    expect(r.pptxPath).toBe('hsk1-l01/slides.pptx');
    expect(r.uploads.filter((u) => u.kind === 'audio')[0]).toMatchObject({
      folder: 'hsk-lessons/hsk1-l01/audio',
      name: '01-1',
    });
  });
});
