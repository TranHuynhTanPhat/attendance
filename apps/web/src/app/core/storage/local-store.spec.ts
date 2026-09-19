import { TestBed } from '@angular/core/testing';
import { LocalStore } from './local-store';

describe('LocalStore', () => {
  let store: LocalStore;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    store = TestBed.inject(LocalStore);
  });

  it('ghi rồi đọc lại đúng giá trị (có envelope version)', () => {
    expect(store.write('k', { a: 1 })).toBe(true);
    expect(store.read('k', () => ({ a: 0 }))).toEqual({ a: 1 });
    expect(JSON.parse(localStorage.getItem('k') as string)).toEqual({ v: 1, d: { a: 1 } });
  });

  it('trả fallback khi chưa có dữ liệu', () => {
    expect(store.read('none', () => 'mặc định')).toBe('mặc định');
  });

  it('trả fallback khi JSON hỏng thay vì ném lỗi', () => {
    localStorage.setItem('bad', '{không phải json');
    expect(store.read('bad', () => 42)).toBe(42);
  });

  it('trả fallback khi thiếu envelope hợp lệ', () => {
    localStorage.setItem('raw', JSON.stringify({ a: 1 }));
    expect(store.read('raw', () => 'fb')).toBe('fb');
  });

  it('đưa dữ liệu cũ qua migrate khi version thấp hơn', () => {
    store.write('m', { old: true }, 1);
    const result = store.read<{ migrated: number }>(
      'm',
      () => ({ migrated: 0 }),
      2,
      (_old, from) => ({ migrated: from }),
    );
    expect(result).toEqual({ migrated: 1 });
  });

  it('không đọc dữ liệu của version MỚI hơn (tránh phá dữ liệu do bản app cũ hơn)', () => {
    store.write('future', { x: 1 }, 5);
    expect(store.read('future', () => 'fb', 1)).toBe('fb');
  });

  it('write trả false (không ném) khi quota đầy', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    expect(store.write('q', 1)).toBe(false);
    spy.mockRestore();
  });

  it('onChange được gọi khi có sự kiện storage từ tab khác và huỷ được', () => {
    const handler = vi.fn();
    const off = store.onChange(handler);
    window.dispatchEvent(new StorageEvent('storage', { key: 'abc' }));
    expect(handler).toHaveBeenCalledWith('abc');
    off();
    window.dispatchEvent(new StorageEvent('storage', { key: 'abc' }));
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
