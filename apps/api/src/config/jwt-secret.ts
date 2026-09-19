/** Giá trị dự phòng cho môi trường dev/test — KHÔNG được dùng ở production (ai cũng đoán được → giả mạo token). */
export const DEV_JWT_SECRET = 'default_secret';

/**
 * Chọn khoá ký JWT. Dùng chung cho `JwtModule` (ký) và `JwtStrategy` (xác thực) để hai nơi không bao giờ lệch nhau.
 * Production mà thiếu `JWT_SECRET` (hoặc còn là giá trị mặc định) thì **ném lỗi lúc khởi động** thay vì chạy êm với
 * khoá công khai.
 */
export function resolveJwtSecret(
  secret: string | undefined,
  nodeEnv: string | undefined,
): string {
  if (secret && secret !== DEV_JWT_SECRET) return secret;
  if (nodeEnv === 'production') {
    throw new Error(
      'JWT_SECRET chưa được đặt (hoặc còn là giá trị mặc định) — bắt buộc phải có khi NODE_ENV=production',
    );
  }
  return secret || DEV_JWT_SECRET;
}
