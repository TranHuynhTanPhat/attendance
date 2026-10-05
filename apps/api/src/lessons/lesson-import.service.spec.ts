import type { HskVersion, Lesson as WireLesson } from '@attendx/shared-types';
import { LessonImportService } from './lesson-import.service';
import { exampleLesson, exampleWords } from './fixtures/load';
import { Lesson } from './lesson.entity';
import { Word } from './word.entity';

/** Bản HSK 2.0 của bài ví dụ: id `hsk1-v2-l01` + `version: "2.0"`. */
const v2Lesson = (): WireLesson => ({
  ...exampleLesson(),
  id: 'hsk1-v2-l01',
  version: '2.0',
});

const wordRow = (id: string, version: HskVersion): Word => {
  const w = exampleWords().find((x) => x.id === id)!;
  return {
    ...w,
    version,
    radicals: null,
    partOfSpeech: null,
  } as unknown as Word;
};

describe('LessonImportService.plan — phiên bản HSK', () => {
  let lessonRows: Lesson[];
  let wordRows: Word[];
  let service: LessonImportService;
  let lessonsFindOne: jest.Mock;

  beforeEach(() => {
    lessonRows = [];
    wordRows = [];
    lessonsFindOne = jest.fn(
      ({
        where,
      }: {
        where: { id?: string; version?: string; band?: number; order?: number };
      }) =>
        Promise.resolve(
          lessonRows.find((l) =>
            where.id
              ? l.id === where.id
              : l.version === where.version &&
                l.band === where.band &&
                l.order === where.order,
          ) ?? null,
        ),
    );
    service = new LessonImportService(
      { findOne: lessonsFindOne } as never,
      { find: () => Promise.resolve(wordRows) } as never,
      {} as never,
      {} as never,
      {} as never,
    );
  });

  const plan = (lesson: WireLesson, words: unknown[] = exampleWords()) =>
    service.plan({ lesson, words, lessonDir: lesson.id, files: [] });
  const errors = (r: Awaited<ReturnType<typeof plan>>) =>
    r.issues.filter((i) => i.level === 'error').map((i) => i.message);

  it('bài 3.0 cũ (không khai version) nhập như trước', async () => {
    expect(errors(await plan(exampleLesson()))).toEqual([]);
  });

  it('bài 2.0 hợp lệ; từ không khai version thừa hưởng 2.0', async () => {
    const report = await plan(v2Lesson());
    expect(errors(report)).toEqual([]);
    expect(report.lessonId).toBe('hsk1-v2-l01');
  });

  it('(version, band, order) trùng bài khác → lỗi; khác version thì không trùng', async () => {
    lessonRows = [
      { id: 'hsk1-l01', version: '3.0', band: 1, order: 1 } as Lesson,
    ];
    // 2.0 cùng band/order với bài 3.0 đã có → KHÔNG trùng
    expect(errors(await plan(v2Lesson()))).toEqual([]);
    // cùng (2.0, 1, 1) nhưng id khác (dữ liệu bẩn) → báo trùng
    lessonRows = [
      { id: 'hsk1-v2-l99', version: '2.0', band: 1, order: 1 } as Lesson,
    ];
    expect(errors(await plan(v2Lesson())).join()).toMatch(
      /HSK 2\.0 band 1, thứ tự 1 đã thuộc bài "hsk1-v2-l99"/,
    );
  });

  it('từ khai version khác bài → lỗi', async () => {
    const words = exampleWords().map((w, i) =>
      i === 0 ? { ...w, version: '3.0' } : w,
    );
    expect(errors(await plan(v2Lesson(), words)).join()).toMatch(
      /khai version 3\.0 nhưng bài là HSK 2\.0/,
    );
  });

  it('từ HSK 2.0 vượt band 6 → lỗi', async () => {
    const words = exampleWords().map((w, i) =>
      i === 0 ? { ...w, band: 7 } : w,
    );
    expect(errors(await plan(v2Lesson(), words)).join()).toMatch(
      /HSK 2\.0 chỉ có band 1–6/,
    );
  });

  it('id từ đã thuộc phiên bản khác trong CSDL → lỗi yêu cầu đặt id khác', async () => {
    const id = exampleWords()[0].id;
    wordRows = [wordRow(id, '3.0')];
    expect(errors(await plan(v2Lesson())).join()).toMatch(
      new RegExp(`Từ "${id}" đã thuộc HSK 3\\.0`),
    );
  });

  it('cùng id từ cùng phiên bản trong CSDL thì không lỗi (dùng lại từ)', async () => {
    const id = exampleWords()[0].id;
    wordRows = [wordRow(id, '2.0')];
    expect(errors(await plan(v2Lesson()))).toEqual([]);
  });
});
