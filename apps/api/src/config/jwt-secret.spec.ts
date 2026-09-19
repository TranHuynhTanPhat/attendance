import { DEV_JWT_SECRET, resolveJwtSecret } from './jwt-secret';

describe('resolveJwtSecret', () => {
  it('dùng khoá được cấu hình', () => {
    expect(resolveJwtSecret('khoa-that', 'production')).toBe('khoa-that');
    expect(resolveJwtSecret('khoa-that', 'development')).toBe('khoa-that');
  });

  it('dev/test: thiếu khoá thì dùng giá trị dự phòng', () => {
    expect(resolveJwtSecret(undefined, 'development')).toBe(DEV_JWT_SECRET);
    expect(resolveJwtSecret('', undefined)).toBe(DEV_JWT_SECRET);
  });

  it('production: thiếu khoá thì ném lỗi khi khởi động', () => {
    expect(() => resolveJwtSecret(undefined, 'production')).toThrow(
      'JWT_SECRET',
    );
    expect(() => resolveJwtSecret('', 'production')).toThrow('JWT_SECRET');
  });

  it('production: khoá còn là giá trị mặc định công khai cũng bị từ chối', () => {
    expect(() => resolveJwtSecret(DEV_JWT_SECRET, 'production')).toThrow(
      'JWT_SECRET',
    );
  });
});
