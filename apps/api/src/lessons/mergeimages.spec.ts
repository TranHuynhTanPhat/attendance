import { mergeImages } from './lesson-import.service';

describe('mergeImages', () => {
  it('điền URL file mới vào ảnh tác giả đã khai, giữ alt và key', () => {
    const out = mergeImages(
      [{ key: 'pic-a', url: '', alt: 'Hình A' }],
      [],
      [{ key: 'pic-a', url: 'https://cdn/a.jpg' }],
    );
    expect(out).toEqual([
      { key: 'pic-a', url: 'https://cdn/a.jpg', alt: 'Hình A' },
    ]);
  });

  it('thêm mới file không khớp ảnh nào; không có file mới thì lấy URL bản đã lưu cùng khoá', () => {
    const out = mergeImages(
      [{ key: 'pic-a', url: '', alt: 'A' }],
      [{ key: 'pic-a', url: 'https://cdn/old.jpg' }],
      [{ key: 'extra', url: 'https://cdn/extra.jpg' }],
    );
    expect(out).toEqual([
      { key: 'pic-a', url: 'https://cdn/old.jpg', alt: 'A' },
      { key: 'extra', url: 'https://cdn/extra.jpg' },
    ]);
  });

  it('nhận khoá từ alt "khoá: mô tả" và ghi `key` tường minh', () => {
    const out = mergeImages(
      [{ url: '', alt: 'pic-b: Hình B' }],
      [],
      [{ key: 'pic-b', url: 'https://cdn/b.jpg' }],
    );
    expect(out[0]).toMatchObject({ key: 'pic-b', url: 'https://cdn/b.jpg' });
  });

  it('không khai ảnh và không có file: giữ nguyên bản đã lưu (hành vi cũ)', () => {
    const previous = [{ url: 'https://cdn/old.jpg' }];
    expect(mergeImages([], previous, [])).toBe(previous);
  });
});
