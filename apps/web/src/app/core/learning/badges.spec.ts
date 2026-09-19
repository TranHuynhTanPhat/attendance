import { BADGES, BadgeContext, evaluateBadges } from './badges';

const empty: BadgeContext = {
  streakBest: 0,
  wordsLearned: 0,
  reviews: 0,
  blocksDone: 0,
  lessonsDone: 0,
  mockAttempts: 0,
  mockPassed: 0,
};
const earnedIds = (ctx: BadgeContext) =>
  evaluateBadges(ctx)
    .filter((b) => b.earned)
    .map((b) => b.def.id);

describe('badges', () => {
  it('người mới chưa có huy hiệu nào và mọi tiến độ bằng 0', () => {
    expect(earnedIds(empty)).toEqual([]);
    expect(evaluateBadges(empty).every((b) => b.percent === 0)).toBe(true);
  });

  it('id huy hiệu là duy nhất', () => {
    const ids = BADGES.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('đạt đúng ngưỡng thì có huy hiệu, thiếu 1 thì chưa', () => {
    expect(earnedIds({ ...empty, wordsLearned: 9 })).not.toContain('words-10');
    expect(earnedIds({ ...empty, wordsLearned: 10 })).toContain('words-10');
    expect(earnedIds({ ...empty, wordsLearned: 10 })).not.toContain('words-50');
  });

  it('huy hiệu streak dựa trên KỶ LỤC nên không mất khi chuỗi đứt', () => {
    expect(earnedIds({ ...empty, streakBest: 7 })).toEqual(
      expect.arrayContaining(['streak-3', 'streak-7']),
    );
    expect(earnedIds({ ...empty, streakBest: 7 })).not.toContain('streak-30');
  });

  it('tiến độ tới huy hiệu chưa đạt là phần trăm, tối đa 100', () => {
    const words50 = evaluateBadges({ ...empty, wordsLearned: 25 }).find(
      (b) => b.def.id === 'words-50',
    );
    expect(words50).toMatchObject({ earned: false, percent: 50, value: 25 });
    const done = evaluateBadges({ ...empty, wordsLearned: 500 }).find(
      (b) => b.def.id === 'words-50',
    );
    expect(done?.percent).toBe(100);
  });

  it('huy hiệu thi thử: làm bài và đạt điểm là hai mốc riêng', () => {
    expect(earnedIds({ ...empty, mockAttempts: 1 })).toEqual(['mock-first']);
    expect(earnedIds({ ...empty, mockAttempts: 2, mockPassed: 1 })).toEqual(
      expect.arrayContaining(['mock-first', 'mock-pass']),
    );
  });
});
