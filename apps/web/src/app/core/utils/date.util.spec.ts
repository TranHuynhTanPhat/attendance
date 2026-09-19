import {
  addDaysToKey,
  dayKey,
  fromDatetimeLocal,
  toDatetimeLocal,
  todayIso,
  toHhMm,
} from './date.util';

describe('date.util', () => {
  it('dayKey theo giờ ĐỊA PHƯƠNG, không lệch sang ngày UTC', () => {
    // 23:30 giờ địa phương ngày 31/12 vẫn phải là ngày 31/12 dù UTC có thể đã sang ngày khác.
    const local = new Date(2026, 11, 31, 23, 30).getTime();
    expect(dayKey(local)).toBe('2026-12-31');
    // 00:15 sáng 1/1 địa phương là ngày mới.
    expect(dayKey(new Date(2027, 0, 1, 0, 15).getTime())).toBe('2027-01-01');
  });

  it('todayIso khớp dayKey hiện tại', () => {
    expect(todayIso()).toBe(dayKey());
  });

  it('addDaysToKey cộng/trừ ngày qua ranh giới tháng và năm', () => {
    expect(addDaysToKey('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDaysToKey('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDaysToKey('2028-02-28', 1)).toBe('2028-02-29'); // năm nhuận
    expect(addDaysToKey('2026-03-15', 0)).toBe('2026-03-15');
  });

  it('toHhMm cắt giây', () => {
    expect(toHhMm('08:00:00')).toBe('08:00');
    expect(toHhMm(null)).toBe('');
  });
});

describe('datetime-local', () => {
  it('khứ hồi: ISO → ô nhập → ISO giữ nguyên tới phút (theo giờ địa phương)', () => {
    const iso = new Date(2026, 8, 19, 14, 30).toISOString();
    const local = toDatetimeLocal(iso);
    expect(local).toBe('2026-09-19T14:30');
    expect(fromDatetimeLocal(local)).toBe(iso);
  });

  it('rỗng/không hợp lệ → chuỗi rỗng hoặc null, không ném lỗi', () => {
    expect(toDatetimeLocal(null)).toBe('');
    expect(toDatetimeLocal(undefined)).toBe('');
    expect(toDatetimeLocal('không phải ngày')).toBe('');
    expect(fromDatetimeLocal('')).toBeNull();
    expect(fromDatetimeLocal('xxx')).toBeNull();
  });
});
