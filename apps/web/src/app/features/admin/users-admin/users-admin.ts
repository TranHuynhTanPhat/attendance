import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { LucideCheck, LucideCopy, LucideSearch, LucideUserPlus } from '@lucide/angular';
import { UsersService, UserRole } from '../../../core/services/users.service';
import { User } from '../../../core/models/user.model';
import { CreateStudentRequest } from '../../../core/models/requests/create-student.request';
import { Badge } from '../../../shared/ui/badge/badge';
import { Button } from '../../../shared/ui/button/button';
import { Modal } from '../../../shared/ui/modal/modal';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { Segmented, SegmentedOption } from '../../../shared/ui/segmented/segmented';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { pagedList } from '../../../core/utils/paged-list';

type RoleFilter = 'all' | UserRole;

const EMPTY_FORM: CreateStudentRequest = { fullName: '', email: '', phone: '' };

/** Thông tin đăng nhập vừa tạo — mật khẩu chỉ tồn tại trong bộ nhớ của màn này và biến mất khi đóng hộp thoại. */
interface CreatedCredentials {
  fullName: string;
  email: string;
  temporaryPassword: string;
}

@Component({
  selector: 'app-users-admin',
  imports: [
    DatePipe,
    Badge,
    Button,
    Modal,
    Pagination,
    Segmented,
    StateBlock,
    LucideSearch,
    LucideUserPlus,
    LucideCopy,
    LucideCheck,
  ],
  templateUrl: './users-admin.html',
})
export class UsersAdmin {
  private readonly usersService = inject(UsersService);

  readonly list = pagedList<User, { role?: UserRole }>({
    fetch: (params) => this.usersService.list(params),
    errorText: 'Không tải được danh sách người dùng.',
  });

  readonly roleFilter = signal<RoleFilter>('all');
  readonly roleOptions: SegmentedOption<RoleFilter>[] = [
    { value: 'all', label: 'Tất cả' },
    { value: 'student', label: 'Học sinh' },
    { value: 'admin', label: 'Giáo viên' },
  ];

  readonly modalOpen = signal(false);
  readonly form = signal<CreateStudentRequest>({ ...EMPTY_FORM });
  readonly formError = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly created = signal<CreatedCredentials | null>(null);
  readonly copied = signal(false);
  readonly copyFailed = signal(false);

  private copiedTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.list.load(1);
  }

  onKeywordInput(event: Event): void {
    this.list.setKeyword((event.target as HTMLInputElement).value);
  }

  setRole(role: RoleFilter): void {
    this.roleFilter.set(role);
    this.list.setFilters({ role: role === 'all' ? undefined : role });
  }

  roleLabel(role: string): string {
    return role === 'admin' ? 'Giáo viên' : 'Học sinh';
  }

  // ─── Tạo học sinh ───────────────────────────────────────────────────────

  openCreate(): void {
    this.form.set({ ...EMPTY_FORM });
    this.formError.set(null);
    this.created.set(null);
    this.modalOpen.set(true);
  }

  /** Đóng hộp thoại: xoá mật khẩu tạm khỏi bộ nhớ và tải lại danh sách nếu vừa tạo. */
  closeModal(): void {
    const hadCreated = this.created() !== null;
    this.modalOpen.set(false);
    this.created.set(null);
    this.copied.set(false);
    this.copyFailed.set(false);
    clearTimeout(this.copiedTimer);
    if (hadCreated) this.list.load(1);
  }

  onFieldInput(field: keyof CreateStudentRequest, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.form.update((f) => ({ ...f, [field]: value }));
  }

  submit(): void {
    const dto = this.form();
    const fullName = dto.fullName.trim();
    const email = dto.email.trim();
    if (!fullName || !email) {
      this.formError.set('Vui lòng nhập họ tên và email.');
      return;
    }

    this.submitting.set(true);
    this.formError.set(null);

    this.usersService
      .createStudent({ fullName, email, phone: dto.phone?.trim() || undefined })
      .subscribe({
        next: (result) => {
          this.submitting.set(false);
          this.created.set({
            fullName: result.user.fullName,
            email: result.user.email,
            temporaryPassword: result.temporaryPassword,
          });
        },
        error: (err) => {
          this.submitting.set(false);
          this.formError.set(apiErrorMessage(err, 'Tạo tài khoản thất bại. Vui lòng thử lại.'));
        },
      });
  }

  async copyPassword(): Promise<void> {
    const credentials = this.created();
    if (!credentials) return;
    this.copyFailed.set(false);
    try {
      await navigator.clipboard.writeText(credentials.temporaryPassword);
      this.copied.set(true);
      clearTimeout(this.copiedTimer);
      this.copiedTimer = setTimeout(() => this.copied.set(false), 2000);
    } catch {
      // Trình duyệt chặn clipboard (HTTP thường, quyền bị từ chối…): hướng dẫn chép tay thay vì im lặng.
      this.copyFailed.set(true);
    }
  }
}
