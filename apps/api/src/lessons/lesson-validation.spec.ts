import type { Lesson } from '@attendx/shared-types';

type ExercisesBlock = Extract<Lesson['blocks'][number], { type: 'exercises' }>;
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
    expect(mutate((l) => (l.order = 9)).join()).toMatch(/không khớp version/);
  });

  describe('phiên bản HSK', () => {
    const v2 = (l: Lesson, band = l.band, order = l.order) => {
      l.version = '2.0';
      l.band = band;
      l.order = order;
      l.id = `hsk${band}-v2-l${String(order).padStart(2, '0')}`;
    };

    it('schema nhận id có -v2 và version 2.0, từ chối version lạ', () => {
      const l = exampleLesson();
      v2(l);
      expect(validateLessonSchema(l)).toEqual([]);
      const bad = { ...exampleLesson(), version: '4.0' };
      expect(validateLessonSchema(bad).length).toBeGreaterThan(0);
      expect(
        validateWordSchema({ ...exampleWords()[0], version: '2.0' }),
      ).toEqual([]);
      expect(
        validateWordSchema({ ...exampleWords()[0], version: 'x' }).length,
      ).toBeGreaterThan(0);
    });

    it('id đúng dạng cho từng phiên bản thì sạch', () => {
      expect(mutate((l) => v2(l))).toEqual([]);
    });

    it('bài 3.0 không khai version vẫn hiểu là 3.0 (bài cũ)', () => {
      expect(mutate((l) => delete l.version)).toEqual([]);
    });

    it('bắt id không có -v2 nhưng khai version 2.0, và ngược lại', () => {
      expect(mutate((l) => (l.version = '2.0')).join()).toMatch(
        /không khớp version=2\.0/,
      );
      expect(
        mutate((l) => {
          v2(l);
          l.version = '3.0';
        }).join(),
      ).toMatch(/không khớp version=3\.0/);
    });

    it('HSK 2.0 chỉ có band 1–6', () => {
      expect(mutate((l) => v2(l, 7)).join()).toMatch(/chỉ có band 1–6/);
      expect(
        mutate((l) => {
          l.band = 7;
          l.id = 'hsk7-l01';
        }),
      ).toEqual([]);
    });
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

  describe('phần bài tập, ảnh và âm thanh theo khoá (2026-10-04)', () => {
    const withSections = (fn: (l: Lesson, ex: ExercisesBlock) => void) =>
      mutate((l) => {
        const ex = l.blocks.find(
          (b): b is ExercisesBlock => b.type === 'exercises',
        )!;
        fn(l, ex);
      });

    it('bài hợp lệ có sections + ảnh + audioKey qua schema', () => {
      const l = exampleLesson();
      const ex = l.blocks.find(
        (b): b is ExercisesBlock => b.type === 'exercises',
      )!;
      l.media = {
        images: [{ key: 'pic-a', url: '', alt: 'A' }],
        audio: [
          {
            key: 'full-track',
            url: null,
            kind: 'other',
            title: { vi: 'x', en: 'x' },
          },
        ],
      };
      ex.items[0].image = 'pic-a';
      ex.sections = [
        {
          id: 'l01-s1',
          title: { vi: 'Phần 1', en: 'Part 1' },
          itemIds: ex.items.map((i) => i.id),
          images: ['pic-a'],
          audioKey: 'full-track',
        },
      ];
      expect(validateLessonSchema(l)).toEqual([]);
      expect(crossCheckLesson(l).filter((i) => i.level === 'error')).toEqual(
        [],
      );
    });

    it('bắt itemIds không tồn tại, bài tập nằm hai phần và phần khai hai lần', () => {
      const errors = withSections((_l, ex) => {
        const [a, b] = ex.items;
        ex.sections = [
          { id: 'l01-s1', title: { vi: 'A' }, itemIds: [a.id, 'l01-e99'] },
          { id: 'l01-s2', title: { vi: 'B' }, itemIds: [a.id, b.id] },
          { id: 'l01-s2', title: { vi: 'C' }, itemIds: [b.id] },
        ];
      }).join('|');
      expect(errors).toMatch(/"l01-e99" không có trong items/);
      expect(errors).toMatch(/nằm trong hai phần/);
      expect(errors).toMatch(/khai báo hai lần/);
    });

    it('bắt khoá ảnh/âm thanh được tham chiếu mà chưa khai, và khoá ảnh trùng', () => {
      const errors = withSections((l, ex) => {
        ex.items[0].image = 'khong-co';
        ex.sections = [
          {
            id: 'l01-s1',
            title: { vi: 'A' },
            itemIds: [ex.items[0].id],
            audioKey: 'khong-co-am',
          },
        ];
        l.media = {
          images: [
            { key: 'trung', url: '' },
            { url: '', alt: 'trung: lại một ảnh' },
          ],
        };
      }).join('|');
      expect(errors).toMatch(/ảnh "khong-co" không có trong media\.images/);
      expect(errors).toMatch(/audioKey "khong-co-am"/);
      expect(errors).toMatch(/khoá ảnh trùng: "trung"/);
    });

    it('nhận khoá ảnh suy từ alt "khoá: mô tả" của bản soạn cũ', () => {
      const errors = withSections((l, ex) => {
        l.media = { images: [{ url: '', alt: 'pic-a: hình A' }] };
        ex.items[0].image = 'pic-a';
      });
      expect(errors).toEqual([]);
    });
  });
});
