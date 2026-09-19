import { nearestIndex, niceScale, tickIndexes } from './chart.util';

describe('niceScale', () => {
  it.each([
    [0, 4, 4, [0, 1, 2, 3, 4]], // toàn 0: vẫn có trục để đường phẳng không sát mép
    [7, 4, 8, [0, 2, 4, 6, 8]],
    [23, 4, 30, [0, 10, 20, 30]],
    [100, 4, 100, [0, 50, 100]],
    [130, 4, 150, [0, 50, 100, 150]],
    [1, 4, 1, [0, 1]], // số đếm nguyên: bước tối thiểu là 1
  ])('max=%i → trục đến %i', (max, ticks, top, expected) => {
    const s = niceScale(max, ticks);
    expect(s.max).toBe(top);
    expect(s.ticks).toEqual(expected);
  });

  it('luôn bao trọn dữ liệu và bắt đầu từ 0, kể cả với số lẻ/âm/NaN', () => {
    for (const max of [0.3, 3.7, 999, 12345]) {
      const s = niceScale(max);
      expect(s.max).toBeGreaterThanOrEqual(max);
      expect(s.ticks[0]).toBe(0);
    }
    expect(niceScale(-5).ticks[0]).toBe(0);
    expect(niceScale(Number.NaN).max).toBeGreaterThan(0);
  });
});

describe('nearestIndex', () => {
  const xs = [0, 10, 20, 30];
  it('chọn điểm gần nhất', () => {
    expect(nearestIndex(xs, -50)).toBe(0);
    expect(nearestIndex(xs, 4)).toBe(0);
    expect(nearestIndex(xs, 6)).toBe(1);
    expect(nearestIndex(xs, 24)).toBe(2);
    expect(nearestIndex(xs, 999)).toBe(3);
  });
  it('mảng rỗng → -1', () => {
    expect(nearestIndex([], 5)).toBe(-1);
  });
});

describe('tickIndexes', () => {
  it('ít điểm thì hiện hết', () => {
    expect(tickIndexes(5, 6)).toEqual([0, 1, 2, 3, 4]);
    expect(tickIndexes(0, 6)).toEqual([]);
  });
  it('nhiều điểm thì thưa nhưng luôn có điểm đầu và điểm cuối, không quá số nhãn cho phép', () => {
    const t = tickIndexes(30, 6);
    expect(t[0]).toBe(0);
    expect(t[t.length - 1]).toBe(29);
    expect(t.length).toBeLessThanOrEqual(7);
    expect(t).toEqual([...t].sort((a, b) => a - b));
  });
  it('nhãn cuối không đè lên nhãn kế cuối', () => {
    const t = tickIndexes(14, 5);
    expect(t[t.length - 1] - t[t.length - 2]).toBeGreaterThanOrEqual(2);
  });
});
