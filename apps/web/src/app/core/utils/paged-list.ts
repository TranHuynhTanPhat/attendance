import { DestroyRef, WritableSignal, computed, inject, signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { Paginated, PaginationParams } from '../models/paginated.model';
import { apiErrorMessage } from './http-error.util';

export const SEARCH_DEBOUNCE_MS = 350;

export interface PagedListConfig<T, F extends object> {
  fetch: (params: PaginationParams & F) => Observable<Paginated<T>>;
  /** Thông báo khi tải lỗi và server không trả message. */
  errorText: string;
  pageSize?: number;
  /** Giá trị ban đầu của các bộ lọc (classId, role…). */
  filters?: F;
}

/**
 * Trạng thái của một màn danh sách phân trang + tìm kiếm (debounce) + bộ lọc: rút ra từ mẫu lặp ở `classes-admin`.
 * Chỉ tạo trong ngữ cảnh injection (field của component) để tự huỷ debounce/request đang chờ khi component bị huỷ.
 * Kết quả đến muộn của request cũ không ghi đè kết quả của request mới (mỗi lần tải huỷ lần trước).
 */
export class PagedList<T, F extends object = object> {
  readonly items = signal<T[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly keyword = signal('');
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly filters: WritableSignal<F>;
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));

  private readonly pageSize: number;
  private timer?: ReturnType<typeof setTimeout>;
  private inFlight?: Subscription;

  constructor(
    private readonly config: PagedListConfig<T, F>,
    destroyRef: DestroyRef,
  ) {
    this.pageSize = config.pageSize ?? 10;
    this.filters = signal((config.filters ?? {}) as F);
    destroyRef.onDestroy(() => {
      clearTimeout(this.timer);
      this.inFlight?.unsubscribe();
    });
  }

  /** Tải một trang (mặc định trang hiện tại). */
  load(page: number = this.page()): void {
    this.inFlight?.unsubscribe();
    this.page.set(page);
    this.loading.set(true);
    this.error.set(null);

    this.inFlight = this.config
      .fetch({
        ...this.filters(),
        page,
        limit: this.pageSize,
        search: this.keyword().trim() || undefined,
      } as PaginationParams & F)
      .subscribe({
        next: (result) => {
          // Xoá hết phần tử của trang cuối → lùi về trang cuối còn dữ liệu thay vì hiện trang trống.
          if (result.items.length === 0 && result.total > 0 && page > 1) {
            this.load(Math.max(1, Math.ceil(result.total / this.pageSize)));
            return;
          }
          this.items.set(result.items);
          this.total.set(result.total);
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(apiErrorMessage(err, this.config.errorText));
          this.loading.set(false);
        },
      });
  }

  /** Đổi từ khoá; chờ người dùng ngừng gõ rồi mới tải lại từ trang 1. */
  setKeyword(value: string): void {
    this.keyword.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.load(1), SEARCH_DEBOUNCE_MS);
  }

  /** Đổi bộ lọc và tải lại từ trang 1 ngay (không debounce). */
  setFilters(patch: Partial<F>): void {
    clearTimeout(this.timer);
    this.filters.update((f) => ({ ...f, ...patch }));
    this.load(1);
  }

  /** Tải lại trang hiện tại (sau khi tạo/sửa/xoá). */
  reload(): void {
    this.load(this.page());
  }
}

/** Tạo `PagedList` gắn với vòng đời của component hiện tại. Gọi ở field initializer/constructor. */
export function pagedList<T, F extends object = object>(
  config: PagedListConfig<T, F>,
): PagedList<T, F> {
  return new PagedList<T, F>(config, inject(DestroyRef));
}
