import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import type { Lesson, Word } from '@attendx/shared-types';
import { setTarget } from './audio-target';
import { resolveImport } from './import-resolver';
import {
  crossCheckLesson,
  validateLessonSchema,
  validateWordSchema,
} from './lesson-validation';

/**
 * Bộ soạn thật ở `docs/` gốc repo (tuỳ chọn — bỏ qua nếu không có bài nào): mỗi thư mục con có `lesson.json` được
 * kiểm qua schema, `words.json` của nó qua schema, và mọi file audio trong thư mục ghép hết (không lỗi) theo quy ước
 * đặt tên `-p<N>`/`-t<N>` (`audio-filename.ts` — không còn `audio-map.json`), rồi URL ghi vào vẫn đúng schema.
 */
const docs = join(__dirname, '../../../../docs');
const readJson = <T>(p: string): T => JSON.parse(readFileSync(p, 'utf8')) as T;
const listFiles = (dir: string, rel = ''): { path: string; size: number }[] =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    const path = rel ? `${rel}/${name}` : name;
    return statSync(full).isDirectory()
      ? listFiles(full, path)
      : [{ path, size: statSync(full).size }];
  });

const lessonDirs = existsSync(docs)
  ? readdirSync(docs).filter((name) =>
      existsSync(join(docs, name, 'lesson.json')),
    )
  : [];
const describeReal = lessonDirs.length > 0 ? describe : describe.skip;

describeReal('bộ soạn thật trong docs/', () => {
  it.each(lessonDirs)('%s: lesson.json qua schema và kiểm chéo', (dir) => {
    const lesson = readJson<Lesson>(join(docs, dir, 'lesson.json'));
    expect(validateLessonSchema(lesson)).toEqual([]);
    expect(crossCheckLesson(lesson).filter((i) => i.level === 'error')).toEqual(
      [],
    );
  });

  it.each(lessonDirs)('%s: mọi từ trong words.json qua schema', (dir) => {
    const words = readJson<Word[]>(join(docs, dir, 'words.json'));
    for (const w of words) expect(validateWordSchema(w)).toEqual([]);
  });

  it.each(lessonDirs)(
    '%s: mọi file audio trong thư mục ghép hết theo tên file, không lỗi, URL ghi vào vẫn đúng schema',
    (dir) => {
      const lesson = readJson<Lesson>(join(docs, dir, 'lesson.json'));
      const files = listFiles(join(docs, dir), dir);
      const r = resolveImport({ lesson, lessonDir: dir, files });
      expect(r.issues.filter((i) => i.level === 'error')).toEqual([]);
      expect(r.unusedFiles).toEqual([]);
      // Mọi file âm thanh trong thư mục đều ghép được (khe khai trong bài mà chưa có file thì được phép — soạn dở).
      expect(r.audioMatched).toBe(
        files.filter((f) => /\.(mp3|m4a|wav|ogg|aac)$/i.test(f.path)).length,
      );

      const withUrls = structuredClone(lesson);
      for (const a of r.audio) {
        setTarget(withUrls, a.target, `https://res.cloudinary.com/x/${a.path}`);
      }
      expect(validateLessonSchema(withUrls)).toEqual([]);
    },
  );
});
