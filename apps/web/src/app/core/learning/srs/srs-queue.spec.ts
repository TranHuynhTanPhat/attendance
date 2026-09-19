import { SrsCard } from './srs.model';
import { DAY_MS, MINUTE_MS } from './srs.scheduler';
import { LEARN_AHEAD_MS, buildQueue, deckCounts, intervalUnit, pickNext } from './srs-queue';

const NOW = new Date(2026, 8, 19, 10, 0).getTime();
const card = (wordId: string, over: Partial<SrsCard> = {}): SrsCard => ({
  wordId,
  state: 'review',
  step: 0,
  ease: 2.5,
  intervalDays: 5,
  due: NOW - 1,
  reps: 3,
  lapses: 0,
  ...over,
});

const cards: SrsCard[] = [
  card('due-late', { due: NOW - 2 * DAY_MS }),
  card('due-now', { due: NOW - 1 }),
  card('future', { due: NOW + DAY_MS }),
  card('learn-soon', { state: 'learning', due: NOW + 5 * MINUTE_MS }),
  card('learn-far', { state: 'learning', due: NOW + 60 * MINUTE_MS }),
  card('new-1', { state: 'new', reps: 0, due: NOW }),
  card('new-2', { state: 'new', reps: 0, due: NOW }),
  card('new-3', { state: 'new', reps: 0, due: NOW }),
  card('leech-a', { lapses: 4, due: NOW + DAY_MS }),
  card('leech-b', { lapses: 3, due: NOW + DAY_MS }),
];

describe('buildQueue', () => {
  it('scope due: đang học (trong 20 phút) → ôn đến hạn (cũ nhất trước) → thẻ mới trong ngân sách', () => {
    expect(buildQueue(cards, 'due', NOW, 2)).toEqual([
      'learn-soon',
      'due-late',
      'due-now',
      'new-1',
      'new-2',
    ]);
  });

  it('không lấy thẻ chưa đến hạn hay thẻ đang học còn quá xa', () => {
    const q = buildQueue(cards, 'due', NOW, 0);
    expect(q).not.toContain('future');
    expect(q).not.toContain('learn-far');
    expect(q).not.toContain('leech-a'); // đến hạn ngày mai
  });

  it('ngân sách thẻ mới = 0 hoặc âm → không có thẻ mới', () => {
    expect(buildQueue(cards, 'due', NOW, 0).some((id) => id.startsWith('new'))).toBe(false);
    expect(buildQueue(cards, 'due', NOW, -5).some((id) => id.startsWith('new'))).toBe(false);
  });

  it('thẻ đang học đến hạn đúng biên 20 phút vẫn được lấy, quá biên thì không', () => {
    const edge = [
      card('edge', { state: 'learning', due: NOW + LEARN_AHEAD_MS }),
      card('over', { state: 'learning', due: NOW + LEARN_AHEAD_MS + 1 }),
    ];
    expect(buildQueue(edge, 'due', NOW, 0)).toEqual(['edge']);
  });

  it('scope new: chỉ thẻ mới, đúng ngân sách', () => {
    expect(buildQueue(cards, 'new', NOW, 2)).toEqual(['new-1', 'new-2']);
  });

  it('scope leeches: mọi từ hay quên bất kể lịch, quên nhiều nhất trước', () => {
    expect(buildQueue(cards, 'leeches', NOW, 10)).toEqual(['leech-a', 'leech-b']);
  });

  it('kết quả ổn định (cùng đầu vào → cùng thứ tự) và không sửa mảng đầu vào', () => {
    const copy = structuredClone(cards);
    expect(buildQueue(cards, 'due', NOW, 3)).toEqual(buildQueue(cards, 'due', NOW, 3));
    expect(cards).toEqual(copy);
  });
});

describe('deckCounts', () => {
  it('đếm đúng và giới hạn thẻ mới theo ngân sách', () => {
    expect(deckCounts(cards, NOW, 2)).toEqual({
      due: 3, // learn-soon + due-late + due-now
      learning: 2,
      review: 5,
      newAvailable: 2,
      leeches: 2,
      total: 10,
    });
  });

  it('newAvailable không vượt số thẻ mới thực có', () => {
    expect(deckCounts(cards, NOW, 99).newAvailable).toBe(3);
  });
});

describe('pickNext', () => {
  it('bỏ qua thẻ vừa làm nếu còn thẻ khác', () => {
    expect(pickNext(['a', 'b', 'c'], 'a')).toBe('b');
  });
  it('chỉ còn đúng thẻ vừa làm thì vẫn trả về thẻ đó', () => {
    expect(pickNext(['a'], 'a')).toBe('a');
  });
  it('hàng đợi rỗng → null', () => {
    expect(pickNext([], null)).toBeNull();
  });
});

describe('intervalUnit', () => {
  it.each([
    [MINUTE_MS, 'min', 1],
    [10 * MINUTE_MS, 'min', 10],
    [90 * MINUTE_MS, 'hour', 2],
    [DAY_MS, 'day', 1],
    [25 * DAY_MS, 'day', 25],
    [60 * DAY_MS, 'month', 2],
  ])('%i ms → %s %i', (ms, unit, n) => {
    expect(intervalUnit(ms)).toEqual({ unit, n });
  });
});
