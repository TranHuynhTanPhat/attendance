import { Lesson, LessonBlockType } from '../models/learning/content.model';
import {
  blockRoute,
  hasPronunciation,
  isBlockAvailable,
  nextAvailableBlock,
  orderedBlocks,
  pronounceRoute,
} from './lesson-routes';

const lesson = (types: LessonBlockType[]): Lesson =>
  ({
    schemaVersion: 1,
    id: 'hsk1-l01',
    band: 1,
    order: 1,
    title: { vi: 't' },
    blocks: types.map((type) => ({ id: `b-${type}`, type })),
  }) as unknown as Lesson;

describe('lesson-routes', () => {
  it('blockRoute: bài tập tổng hợp có đường dẫn "practice"', () => {
    expect(blockRoute('hsk1-l01', 'vocabulary')).toEqual(['/learn', 'hsk1-l01', 'vocabulary']);
    expect(blockRoute('hsk1-l01', 'exercises')).toEqual(['/learn', 'hsk1-l01', 'practice']);
  });

  it('orderedBlocks sắp theo thứ tự học chuẩn dù JSON khai báo lộn xộn', () => {
    const types = orderedBlocks(lesson(['exercises', 'vocabulary', 'dialogue', 'grammar'])).map(
      (b) => b.type,
    );
    expect(types).toEqual(['vocabulary', 'grammar', 'dialogue', 'exercises']);
  });

  it('nextAvailableBlock chỉ trả block đã có màn hình và bỏ qua block chưa có', () => {
    const l = lesson(['vocabulary', 'grammar', 'dialogue', 'writing', 'exercises']);
    expect(nextAvailableBlock(l, 'vocabulary')?.type).toBe('grammar');
    expect(nextAvailableBlock(l, 'grammar')?.type).toBe('dialogue');
    expect(nextAvailableBlock(l, 'dialogue')?.type).toBe('writing');
    expect(nextAvailableBlock(l, 'writing')?.type).toBe('exercises');
    expect(nextAvailableBlock(l, 'exercises')).toBeNull();
  });

  it('mọi loại block đều đã có màn hình (không còn liên kết chết)', () => {
    for (const type of ['vocabulary', 'grammar', 'dialogue', 'writing', 'exercises'] as const) {
      expect(isBlockAvailable(type), type).toBe(true);
    }
  });

  it('nextAvailableBlock trả null khi hết block', () => {
    expect(nextAvailableBlock(lesson(['vocabulary']), 'vocabulary')).toBeNull();
  });
});

describe('luyện phát âm', () => {
  it('có đường dẫn riêng (không thuộc BLOCK_ORDER nên không ảnh hưởng thứ tự học / nút "tiếp tục")', () => {
    expect(pronounceRoute('hsk1-l01')).toEqual(['/learn', 'hsk1-l01', 'pronounce']);
    expect(orderedBlocks(lesson(['vocabulary'])).map((b) => b.type)).toEqual(['vocabulary']);
  });

  it('chỉ bài có block từ vựng KHÔNG rỗng mới có luyện phát âm', () => {
    const withWords = {
      ...lesson([]),
      blocks: [{ id: 'v', type: 'vocabulary', wordIds: ['w1'] }],
    } as unknown as Lesson;
    const empty = {
      ...lesson([]),
      blocks: [{ id: 'v', type: 'vocabulary', wordIds: [] }],
    } as unknown as Lesson;
    expect(hasPronunciation(withWords)).toBe(true);
    expect(hasPronunciation(empty)).toBe(false);
    expect(hasPronunciation(lesson(['grammar', 'dialogue']))).toBe(false);
  });
});
