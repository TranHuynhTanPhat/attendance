import { Observable, of } from 'rxjs';
import { Paginated, PaginationParams } from '../models/paginated.model';
import { fetchAllPages, toPaginationParams } from './pagination.util';

describe('toPaginationParams', () => {
  it('bỏ qua giá trị rỗng/undefined, giữ phân trang và mọi bộ lọc', () => {
    const params = toPaginationParams({
      page: 2,
      limit: 10,
      search: '',
      classId: 'c1',
      role: undefined,
    });
    expect(params.keys().sort()).toEqual(['classId', 'limit', 'page']);
    expect(params.get('page')).toBe('2');
    expect(params.get('classId')).toBe('c1');
  });

  it('không có tham số → rỗng', () => {
    expect(toPaginationParams().keys()).toEqual([]);
  });
});

describe('fetchAllPages', () => {
  /** Nguồn giả có `total` phần tử, trả theo trang, ghi lại các lời gọi. */
  function source(total: number) {
    const calls: PaginationParams[] = [];
    const fetchPage = (p: PaginationParams): Observable<Paginated<number>> => {
      calls.push(p);
      const page = p.page ?? 1;
      const limit = p.limit ?? 100;
      const start = (page - 1) * limit;
      const items = Array.from(
        { length: Math.max(0, Math.min(limit, total - start)) },
        (_, i) => start + i,
      );
      return of({ items, total, page, limit });
    };
    return { fetchPage, calls };
  }

  it('gom đủ mọi trang, đúng thứ tự (250 phần tử, trang 100 → 3 lần gọi)', async () => {
    const { fetchPage, calls } = source(250);
    const all = await new Promise<number[]>((resolve) =>
      fetchAllPages(fetchPage).subscribe(resolve),
    );
    expect(all).toHaveLength(250);
    expect(all[0]).toBe(0);
    expect(all[249]).toBe(249);
    expect(calls.map((c) => c.page)).toEqual([1, 2, 3]);
  });

  it('đúng một trang thì chỉ gọi một lần (100 phần tử, không gọi thừa trang 2)', async () => {
    const { fetchPage, calls } = source(100);
    const all = await new Promise<number[]>((resolve) =>
      fetchAllPages(fetchPage).subscribe(resolve),
    );
    expect(all).toHaveLength(100);
    expect(calls).toHaveLength(1);
  });

  it('danh sách rỗng → mảng rỗng', async () => {
    const all = await new Promise<number[]>((resolve) =>
      fetchAllPages(source(0).fetchPage).subscribe(resolve),
    );
    expect(all).toEqual([]);
  });

  it('dừng ở trần 50 trang dù server báo total lớn bất thường', async () => {
    const calls: number[] = [];
    const fetchPage = (p: PaginationParams) => {
      calls.push(p.page ?? 1);
      return of({ items: [1], total: 1_000_000, page: p.page ?? 1, limit: 1 });
    };
    await new Promise<void>((resolve) =>
      fetchAllPages(fetchPage, 1).subscribe({ complete: resolve }),
    );
    expect(calls).toHaveLength(50);
  });
});
