import type { Lesson } from '@attendx/shared-types';
import { exampleLesson, exampleWords } from './fixtures/load';
import {
  collectStableIds,
  crossCheckLesson,
  estimateMinutes,
  validateLessonSchema,
  validateWordSchema,
  wordIdsOf,
} from './lesson-validation';

describe('lesson-validation', () => {
  it('ví dụ của skill qua schema và kiểm chéo sạch', () => {
    const lesson = exampleLesson();
    expect(validateLessonSchema(lesson)).toEqual([]);
    expect(crossCheckLesson(lesson).filter((i) => i.level === 'error')).toEqual(
      [],
    );
    for (const w of exampleWords()) expect(validateWordSchema(w)).toEqual([]);
  });

  it('bắt thiếu trường bắt buộc và sai enum', () => {
    const bad = exampleLesson() as unknown as Record<string, unknown>;
    delete bad['summary'];
    expect(validateLessonSchema(bad).length).toBeGreaterThan(0);
    const w = { ...exampleWords()[0], partOfSpeech: 'adj' };
    expect(validateWordSchema(w).length).toBeGreaterThan(0);
  });

  const mutate = (fn: (l: Lesson) => void): string[] => {
    const l = exampleLesson();
    fn(l);
    return crossCheckLesson(l)
      .filter((i) => i.level === 'error')
      .map((i) => i.message);
  };

  it('bắt id không khớp band/order', () => {
    expect(mutate((l) => (l.order = 9)).join()).toMatch(/không khớp band/);
  });

  it('bắt answerId ngoài options và order không phải hoán vị', () => {
    const errors = mutate((l) => {
      for (const b of l.blocks) {
        if (b.type !== 'exercises') continue;
        for (const ex of b.items) {
          if (ex.type === 'mc') ex.answerId = 'f';
          if (ex.type === 'order') ex.answer = [...ex.answer.slice(1), 'lạ'];
        }
      }
    });
    expect(errors.join('\n')).toMatch(/answerId/);
    expect(errors.join('\n')).toMatch(/hoán vị/);
  });

  it('bắt id trùng và speaker không tồn tại', () => {
    const errors = mutate((l) => {
      const dialogue = l.blocks.find((b) => b.type === 'dialogue');
      if (dialogue?.type === 'dialogue') dialogue.lines[0].speakerId = 'z';
      l.blocks.push({ ...l.blocks[0] });
    });
    expect(errors.join('\n')).toMatch(/speakerId/);
    expect(errors.join('\n')).toMatch(/trùng/);
  });

  it('id bền vững và wordIds', () => {
    const l = exampleLesson();
    const ids = collectStableIds(l);
    expect(ids).toContain(l.blocks[0].id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(wordIdsOf(l).length).toBeGreaterThan(0);
    expect(estimateMinutes(l) % 5).toBe(0);
  });
});
