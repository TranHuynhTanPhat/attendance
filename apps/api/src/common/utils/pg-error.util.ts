/** Mã lỗi PostgreSQL `unique_violation`. */
const UNIQUE_VIOLATION = '23505';

/**
 * Lỗi do vi phạm ràng buộc UNIQUE (TypeORM bọc lỗi của `pg` trong `QueryFailedError.driverError`).
 * Dùng để đổi cuộc đua "hai request cùng lọt qua kiểm tra trùng ở service" thành 409 thay vì 500.
 */
export function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; driverError?: { code?: string } } | null;
  return (
    e?.code === UNIQUE_VIOLATION || e?.driverError?.code === UNIQUE_VIOLATION
  );
}
