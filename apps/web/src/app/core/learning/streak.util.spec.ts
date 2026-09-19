import { computeStreak, lastDays } from './streak.util';

const TODAY = '2026-09-19';

describe('computeStreak', () => {
  it('không có hoạt động → 0', () => {
    expect(computeStreak([], TODAY)).toEqual({ current: 0, best: 0, activeToday: false });
  });

  it('đếm các ngày liên tiếp kết thúc hôm nay', () => {
    const s = computeStreak(['2026-09-17', '2026-09-18', '2026-09-19'], TODAY);
    expect(s).toEqual({ current: 3, best: 3, activeToday: true });
  });

  it('hôm nay CHƯA học nhưng hôm qua có học: chuỗi vẫn còn (còn cả ngày để giữ)', () => {
    const s = computeStreak(['2026-09-17', '2026-09-18'], TODAY);
    expect(s).toEqual({ current: 2, best: 2, activeToday: false });
  });

  it('bỏ lỡ nguyên một ngày → chuỗi hiện tại về 0 nhưng kỷ lục vẫn giữ', () => {
    const s = computeStreak(['2026-09-14', '2026-09-15', '2026-09-16'], TODAY); // cuối cùng học 16, hôm nay 19
    expect(s.current).toBe(0);
    expect(s.best).toBe(3);
  });

  it('kỷ lục là chuỗi dài nhất, không phải chuỗi hiện tại', () => {
    const days = [
      '2026-09-01',
      '2026-09-02',
      '2026-09-03',
      '2026-09-04',
      '2026-09-18',
      '2026-09-19',
    ];
    expect(computeStreak(days, TODAY)).toEqual({ current: 2, best: 4, activeToday: true });
  });

  it('chuỗi vắt qua ranh giới tháng, năm và năm nhuận', () => {
    expect(computeStreak(['2026-08-31', '2026-09-01', '2026-09-02'], '2026-09-02').current).toBe(3);
    expect(computeStreak(['2027-12-31', '2028-01-01'], '2028-01-01').current).toBe(2);
    expect(computeStreak(['2028-02-28', '2028-02-29', '2028-03-01'], '2028-03-01').current).toBe(3);
  });

  it('không phụ thuộc thứ tự đầu vào và bỏ trùng lặp', () => {
    const s = computeStreak(['2026-09-19', '2026-09-18', '2026-09-19', '2026-09-17'], TODAY);
    expect(s.current).toBe(3);
  });
});

describe('lastDays', () => {
  it('trả về N ngày liên tiếp cũ → mới, kết thúc đúng ngày chỉ định', () => {
    expect(lastDays('2026-03-02', 4)).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
      '2026-03-02',
    ]);
    expect(lastDays(TODAY, 1)).toEqual([TODAY]);
  });
});
