import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { LucideSearch } from '@lucide/angular';
import { User } from '../../../core/models/user.model';
import { UserRole, UsersService } from '../../../core/services/users.service';

/** Chờ người dùng ngừng gõ rồi mới gọi API. */
const SEARCH_DELAY_MS = 300;
/** Xin dư để vẫn đủ kết quả sau khi loại người đã có trong danh sách. */
const FETCH_LIMIT = 20;
const SHOW_LIMIT = 8;

let nextId = 0;

/**
 * Chọn một người dùng bằng cách tìm theo tên/email (gọi API mỗi lần, không tải cả danh sách): dùng khi số người
 * có thể lớn — thêm học sinh vào lớp, chọn học sinh để chấm điểm. Bấm một kết quả thì phát `picked`.
 */
@Component({
  selector: 'app-user-picker',
  imports: [LucideSearch],
  template: `
    <label [for]="inputId" class="mb-1.5 block text-sm text-fg">{{ label() }}</label>
    <div class="relative">
      <svg
        lucideSearch
        [size]="16"
        aria-hidden="true"
        class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle"
      ></svg>
      <input
        [id]="inputId"
        type="search"
        autocomplete="off"
        [placeholder]="placeholder()"
        [value]="keyword()"
        [disabled]="disabled()"
        [attr.aria-controls]="open() ? listId : null"
        [attr.aria-expanded]="open()"
        (input)="onInput($event)"
        (keydown.escape)="close()"
        class="w-full rounded-lg border border-line bg-surface py-2 pl-9 pr-3 text-sm text-fg placeholder:text-fg-subtle focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-60"
      />
    </div>
    @if (open()) {
      <ul
        [id]="listId"
        role="listbox"
        [attr.aria-label]="label()"
        class="mt-1 max-h-56 overflow-auto rounded-lg border border-line bg-surface shadow-sm"
      >
        @if (loading()) {
          <li role="presentation" class="px-3 py-2 text-sm text-fg-muted">Đang tìm...</li>
        } @else {
          @for (user of results(); track user.id) {
            <li role="presentation">
              <button
                type="button"
                role="option"
                aria-selected="false"
                (click)="pick(user)"
                class="flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-surface-muted focus:bg-surface-muted focus:outline-none"
              >
                <span class="text-fg">{{ user.fullName }}</span>
                <span class="text-xs text-fg-muted">{{ user.email }}</span>
              </button>
            </li>
          } @empty {
            <li role="presentation" class="px-3 py-2 text-sm text-fg-muted">{{ emptyText() }}</li>
          }
        }
      </ul>
    }
  `,
})
export class UserPicker {
  private readonly users = inject(UsersService);
  private timer?: ReturnType<typeof setTimeout>;
  private inFlight?: Subscription;

  readonly label = input('Tìm người dùng');
  readonly placeholder = input('Nhập tên hoặc email...');
  readonly emptyText = input('Không tìm thấy người dùng phù hợp.');
  /** Chỉ tìm trong một vai trò (vd 'student' khi thêm học sinh vào lớp). */
  readonly role = input<UserRole | undefined>(undefined);
  /** Người đã có (đã trong lớp…) — loại khỏi kết quả. */
  readonly excludeIds = input<readonly string[]>([]);
  readonly disabled = input(false);

  readonly picked = output<User>();

  protected readonly inputId = `user-picker-${nextId}`;
  protected readonly listId = `user-picker-list-${nextId++}`;
  protected readonly keyword = signal('');
  protected readonly results = signal<User[]>([]);
  protected readonly loading = signal(false);
  protected readonly open = signal(false);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      this.inFlight?.unsubscribe();
    });
  }

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.keyword.set(value);
    clearTimeout(this.timer);
    if (!value.trim()) {
      this.close();
      return;
    }
    this.open.set(true);
    this.loading.set(true);
    this.timer = setTimeout(() => this.search(value.trim()), SEARCH_DELAY_MS);
  }

  protected pick(user: User): void {
    this.picked.emit(user);
    this.keyword.set('');
    this.close();
  }

  protected close(): void {
    clearTimeout(this.timer);
    this.inFlight?.unsubscribe();
    this.open.set(false);
    this.loading.set(false);
    this.results.set([]);
  }

  private search(keyword: string): void {
    this.inFlight?.unsubscribe();
    this.inFlight = this.users
      .list({ search: keyword, role: this.role(), limit: FETCH_LIMIT })
      .subscribe({
        next: (page) => {
          const excluded = new Set(this.excludeIds());
          this.results.set(page.items.filter((u) => !excluded.has(u.id)).slice(0, SHOW_LIMIT));
          this.loading.set(false);
        },
        error: () => {
          this.results.set([]);
          this.loading.set(false);
        },
      });
  }
}
