export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface PaginationParams {
  page?: number;
  limit?: number;
  search?: string;
}

/**
 * Hình dạng của một entity sau khi qua JSON: `Date` thành chuỗi ISO. Dùng ở API để kiểm tra
 * entity TypeORM còn khớp hợp đồng (xem `apps/api/src/contract.spec.ts`).
 */
export type Serialized<T> = T extends Date
  ? string
  : T extends readonly (infer U)[]
    ? Serialized<U>[]
    : T extends object
      ? { [K in keyof T]: Serialized<T[K]> }
      : T;
