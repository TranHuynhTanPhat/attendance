import { HttpParams } from '@angular/common/http';
import { PaginationParams } from '../models/paginated.model';

/** Chuyển { page, limit, search } thành HttpParams, bỏ qua field rỗng/undefined. */
export function toPaginationParams(params?: PaginationParams): HttpParams {
  let httpParams = new HttpParams();
  if (params?.page) httpParams = httpParams.set('page', params.page);
  if (params?.limit) httpParams = httpParams.set('limit', params.limit);
  if (params?.search) httpParams = httpParams.set('search', params.search);
  return httpParams;
}
