import { derange } from './derangement';

/** Bộ sinh giả ngẫu nhiên có seed (mulberry32) để test lặp lại được. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('derange', () => {
  it('không phần tử nào ở lại vị trí cũ, với mọi kích thước ≥ 2 và nhiều lần bốc thăm', () => {
    for (let n = 2; n <= 12; n++) {
      const items = Array.from({ length: n }, (_, i) => i);
      for (let seed = 0; seed < 300; seed++) {
        const out = derange(items, seeded(seed * 97 + n));
        expect(out.every((v, i) => v !== i)).toBe(true);
      }
    }
  });

  it('vẫn là hoán vị của đầu vào (đủ phần tử, không trùng, không sửa mảng gốc)', () => {
    const items = ['a', 'b', 'c', 'd', 'e'];
    const copy = [...items];
    const out = derange(items, seeded(7));
    expect([...out].sort()).toEqual(copy);
    expect(items).toEqual(copy);
  });

  it('hai phần tử: luôn là đổi chỗ', () => {
    expect(derange(['x', 'y'])).toEqual(['y', 'x']);
  });

  it('không thể thoả (0 hoặc 1 phần tử) thì trả nguyên bản, không lỗi', () => {
    expect(derange([])).toEqual([]);
    expect(derange(['only'])).toEqual(['only']);
  });

  it('bộ sinh tệ nhất (luôn 0 → xáo ra đúng thứ tự ban đầu) vẫn ra kết quả hợp lệ nhờ đường lùi', () => {
    const items = [1, 2, 3, 4];
    const out = derange(items, () => 0.999999);
    expect(out.every((v, i) => v !== items[i])).toBe(true);
    expect([...out].sort()).toEqual(items);
  });

  it('có ngẫu nhiên thật: nhiều hoán vị khác nhau xuất hiện (không cố định một kiểu)', () => {
    const items = [0, 1, 2, 3];
    const seen = new Set<string>();
    for (let seed = 0; seed < 200; seed++) seen.add(derange(items, seeded(seed)).join());
    expect(seen.size).toBe(9); // 4 phần tử có đúng 9 derangement
  });
});
