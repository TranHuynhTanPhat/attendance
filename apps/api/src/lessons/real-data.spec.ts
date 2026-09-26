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
 * Bộ soạn thật ở `docs/` gốc repo (tuỳ chọn — bỏ qua nếu không có): lesson qua schema, mọi từ qua schema, audio-map
 * ghép đủ file mp3 của thư mục bài, mọi `target` hợp lệ và URL ghi vào xong lesson vẫn đúng schema.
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
  const lesson = () => readJson<Lesson>(join(lessonDir, 'lesson.json'));

  it('lesson.json qua schema và kiểm chéo', () => {
    expect(validateLessonSchema(lesson())).toEqual([]);
    expect(
      crossCheckLesson(lesson()).filter((i) => i.level === 'error'),
    ).toEqual([]);
  });

  it('mọi từ trong all-words.json và words.json qua schema; từ trùng id giống hệt', () => {
    const all = readJson<Word[]>(join(docs, 'all-words.json'));
    for (const w of all) expect(validateWordSchema(w)).toEqual([]);
    const byId = new Map(all.map((w) => [w.id, JSON.stringify(w)]));
    for (const w of readJson<Word[]>(join(lessonDir, 'words.json')))
      expect(byId.get(w.id)).toBe(JSON.stringify(w));
  });

  it('audio-map ghép đủ mp3 + pptx của hsk1-l01, không lỗi, và URL ghi vào đúng chỗ vẫn qua schema', () => {
    const l = lesson();
    const audioMap = readJson<{ lesson: string }[]>(
      join(docs, 'audio-map.json'),
    );
    const r = resolveImport({
      lesson: l,
      lessonDir: 'hsk1-l01',
      audioMap,
      audioMapDir: '',
      files: listFiles(docs).filter(
        (f) => f.path.startsWith('hsk1-l01/') || !f.path.includes('/'),
      ),
    });
    expect(r.issues.filter((i) => i.level === 'error')).toEqual([]);
    const expected = audioMap.filter((e) => e.lesson === 'hsk1-l01').length;
    expect([r.audioEntries, r.audioMatched]).toEqual([expected, expected]);
    expect(r.unusedFiles).toEqual([]);
    expect(r.pptxPath).toBe('hsk1-l01/slides.pptx');
    expect(r.uploads.filter((u) => u.kind === 'audio')[0]).toMatchObject({
      folder: 'hsk-lessons/hsk1-l01/audio',
    });
    for (const a of r.audio)
      setTarget(
        l,
        a.target,
        `https://res.cloudinary.com/x/${a.entry.cloudinary}`,
      );
    expect(validateLessonSchema(l)).toEqual([]);
  });

  it('mọi bài trong audio-map: target hợp lệ với lesson.json của bài đó (nếu bài có trong docs)', () => {
    const audioMap = readJson<{ lesson: string }[]>(
      join(docs, 'audio-map.json'),
    );
    for (const id of new Set(audioMap.map((e) => e.lesson))) {
      const path = join(docs, id, 'lesson.json');
      if (!existsSync(path)) continue;
      const r = resolveImport({
        lesson: readJson<Lesson>(path),
        lessonDir: id,
        audioMap,
        audioMapDir: '',
        files: listFiles(docs).filter((f) => f.path.startsWith(`${id}/`)),
      });
      expect(r.issues.filter((i) => i.level === 'error')).toEqual([]);
    }
  });
});
