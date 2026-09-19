import { HttpParams } from '@angular/common/http';
import { EMPTY, Observable, expand, reduce } from 'rxjs';
import { Paginated, PaginationParams } from '../models/paginated.model';

/**
 * Chuyển tham số danh sách thành HttpParams, bỏ qua giá trị rỗng/undefined. Nhận `object` (không phải chỉ
 * `PaginationParams`) vì mỗi endpoint có thêm bộ lọc riêng: classId, role, type, force…
 */
export function toPaginationParams(params?: object): HttpParams {
  let httpParams = new HttpParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value === undefined || value === null || value === '') continue;
    httpParams = httpParams.set(key, String(value));
  }
  return httpParams;
}

/** Trần số trang để một danh sách bất thường (hoặc lỗi phân trang) không lặp vô hạn. */
const MAX_PAGES = 50;

/**
 * Tải HẾT các trang của một danh sách phân trang. Dùng cho danh sách tham chiếu nhỏ đổ vào ô chọn (topic, người
 * hướng dẫn) — tránh cắt cụt âm thầm ở `limit` tối đa của API (100).
 */
export function fetchAllPages<T>(
  fetchPage: (params: PaginationParams) => Observable<Paginated<T>>,
  pageSize = 100,
): Observable<T[]> {
  return fetchPage({ page: 1, limit: pageSize }).pipe(
    expand((result) =>
      result.page < MAX_PAGES && result.page * result.limit < result.total
        ? fetchPage({ page: result.page + 1, limit: pageSize })
        : EMPTY,
    ),
    reduce((all, result) => all.concat(result.items), [] as T[]),
  );
}
