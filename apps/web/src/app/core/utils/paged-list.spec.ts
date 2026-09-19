import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { Paginated, PaginationParams } from '../models/paginated.model';
import { PagedList, pagedList } from './paged-list';

interface Row {
  id: number;
}

/** Component giả chỉ để có ngữ cảnh injection (DestroyRef) khi tạo pagedList. */
@Component({ selector: 'app-host', template: '' })
class Host {
  fetch = vi.fn<(p: PaginationParams & { role?: string }) => Observable<Paginated<Row>>>();
  list: PagedList<Row, { role?: string }> = pagedList<Row, { role?: string }>({
    fetch: (p) => this.fetch(p),
    errorText: 'Không tải được.',
    pageSize: 10,
  });
}

describe('PagedList', () => {
  const pageOf = (ids: number[], total: number, page = 1): Paginated<Row> => ({
    items: ids.map((id) => ({ id })),
    total,
    page,
    limit: 10,
  });

  function setup() {
    const fixture = TestBed.createComponent(Host);
    return { host: fixture.componentInstance, fixture };
  }

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('tải trang, ghi items/total và tắt loading', () => {
    const { host } = setup();
    host.fetch.mockReturnValue(of(pageOf([1, 2], 25)));
    host.list.load(1);
    expect(host.list.items().map((r) => r.id)).toEqual([1, 2]);
    expect(host.list.total()).toBe(25);
    expect(host.list.totalPages()).toBe(3);
    expect(host.list.loading()).toBe(false);
    expect(host.fetch).toHaveBeenCalledWith({ page: 1, limit: 10, search: undefined });
  });

  it('lỗi → ghi thông báo (ưu tiên message của server), tắt loading', () => {
    const { host } = setup();
    host.fetch.mockReturnValue(throwError(() => ({ error: { message: 'Hết phiên' } })));
    host.list.load(1);
    expect(host.list.error()).toBe('Hết phiên');
    expect(host.list.loading()).toBe(false);
    host.fetch.mockReturnValue(throwError(() => new Error('x')));
    host.list.load(1);
    expect(host.list.error()).toBe('Không tải được.');
  });

  it('gõ tìm kiếm: chờ 350 ms, gộp nhiều lần gõ thành MỘT lần tải và về trang 1', () => {
    const { host } = setup();
    host.fetch.mockReturnValue(of(pageOf([1], 1)));
    host.list.load(3);
    host.fetch.mockClear();
    host.list.setKeyword('a');
    vi.advanceTimersByTime(200);
    host.list.setKeyword('an');
    vi.advanceTimersByTime(349);
    expect(host.fetch).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(host.fetch).toHaveBeenCalledTimes(1);
    expect(host.fetch).toHaveBeenCalledWith({ page: 1, limit: 10, search: 'an' });
  });

  it('bộ lọc: gộp vào tham số, tải lại từ trang 1 ngay (không debounce)', () => {
    const { host } = setup();
    host.fetch.mockReturnValue(of(pageOf([1], 1)));
    host.list.load(2);
    host.list.setFilters({ role: 'admin' });
    expect(host.list.page()).toBe(1);
    expect(host.fetch).toHaveBeenLastCalledWith({
      role: 'admin',
      page: 1,
      limit: 10,
      search: undefined,
    });
  });

  it('kết quả muộn của request CŨ không ghi đè request mới', () => {
    const { host } = setup();
    const first = new Subject<Paginated<Row>>();
    host.fetch.mockReturnValueOnce(first);
    host.list.load(1);
    host.fetch.mockReturnValueOnce(of(pageOf([9], 1)));
    host.list.load(1);
    first.next(pageOf([1, 2, 3], 3));
    expect(host.list.items().map((r) => r.id)).toEqual([9]);
  });

  it('xoá hết phần tử ở trang cuối → tự lùi về trang cuối còn dữ liệu', () => {
    const { host } = setup();
    host.fetch.mockImplementation((p) =>
      of(p.page === 3 ? pageOf([], 20, 3) : pageOf([1, 2], 20, p.page)),
    );
    host.list.load(3);
    expect(host.list.page()).toBe(2);
    expect(host.list.items()).toHaveLength(2);
  });

  it('reload tải lại đúng trang hiện tại', () => {
    const { host } = setup();
    host.fetch.mockReturnValue(of(pageOf([1], 30)));
    host.list.load(2);
    host.fetch.mockClear();
    host.list.reload();
    expect(host.fetch).toHaveBeenCalledWith({ page: 2, limit: 10, search: undefined });
  });

  it('huỷ component thì huỷ debounce đang chờ (không gọi API sau khi đã rời màn hình)', () => {
    const { host, fixture } = setup();
    host.fetch.mockReturnValue(of(pageOf([], 0)));
    host.list.setKeyword('x');
    fixture.destroy();
    vi.advanceTimersByTime(1000);
    expect(host.fetch).not.toHaveBeenCalled();
  });
});
