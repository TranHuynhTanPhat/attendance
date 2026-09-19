import { formatBytes } from './format-bytes.util';

describe('formatBytes', () => {
  it('chọn đơn vị phù hợp và làm tròn: <10 giữ 1 số lẻ, ≥10 làm tròn số nguyên', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1536, 'en')).toBe('1.5 KB');
    expect(formatBytes(12.4 * 1024, 'en')).toBe('12 KB');
    expect(formatBytes(3.14 * 1024 * 1024, 'en')).toBe('3.1 MB');
    expect(formatBytes(5 * 1024 ** 3, 'en')).toBe('5 GB');
  });

  it('dấu thập phân theo locale (vi dùng dấu phẩy)', () => {
    expect(formatBytes(1536, 'vi')).toBe('1,5 KB');
  });

  it('giá trị không hợp lệ → gạch ngang thay vì "NaN KB"', () => {
    expect(formatBytes(NaN)).toBe('—');
    expect(formatBytes(-5)).toBe('—');
    expect(formatBytes(Infinity)).toBe('—');
  });
});
