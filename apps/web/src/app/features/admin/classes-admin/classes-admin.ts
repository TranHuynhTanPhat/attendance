import { Component, computed, inject, signal } from '@angular/core';
import { LucidePencil, LucidePlus, LucideSearch, LucideTrash2, LucideUsers } from '@lucide/angular';
import { ClassesService } from '../../../core/services/classes.service';
import { UsersService } from '../../../core/services/users.service';
import { Class } from '../../../core/models/class.model';
import { User } from '../../../core/models/user.model';
import { CreateClassRequest } from '../../../core/models/requests/create-class.request';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { Modal } from '../../../shared/ui/modal/modal';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

const PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 350;

const EMPTY_FORM: CreateClassRequest = {
  name: '',
  description: '',
};

@Component({
  selector: 'app-classes-admin',
  imports: [
    StateBlock,
    Pagination,
    Modal,
    LucidePlus,
    LucidePencil,
    LucideTrash2,
    LucideSearch,
    LucideUsers,
  ],
  templateUrl: './classes-admin.html',
  styleUrl: './classes-admin.css',
})
export class ClassesAdmin {
  private readonly classesService = inject(ClassesService);
  private readonly usersService = inject(UsersService);
  private searchTimer?: ReturnType<typeof setTimeout>;

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly items = signal<Class[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly keyword = signal('');

  readonly users = signal<User[]>([]);

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));

  readonly modalOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly form = signal<CreateClassRequest>({ ...EMPTY_FORM });
  readonly formError = signal<string | null>(null);
  readonly submitting = signal(false);

  readonly studentsModalOpen = signal(false);
  readonly studentsModalClass = signal<Class | null>(null);
  readonly studentsError = signal<string | null>(null);
  readonly addStudentId = signal('');
  readonly addingStudent = signal(false);

  /** Người dùng chưa thuộc lớp đang mở modal quản lý — dùng cho dropdown "Thêm học sinh". */
  readonly availableUsers = computed(() => {
    const cls = this.studentsModalClass();
    if (!cls) return [];
    const memberIds = new Set((cls.students ?? []).map((s) => s.id));
    return this.users().filter((u) => !memberIds.has(u.id));
  });

  constructor() {
    this.usersService.list().subscribe((users) => this.users.set(users));
    this.load(1);
  }

  load(page: number = this.page()): void {
    this.page.set(page);
    this.loading.set(true);
    this.error.set(null);

    this.classesService
      .list({ page, limit: PAGE_SIZE, search: this.keyword().trim() || undefined })
      .subscribe({
        next: (result) => {
          this.items.set(result.items);
          this.total.set(result.total);
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(apiErrorMessage(err, 'Không tải được danh sách lớp học.'));
          this.loading.set(false);
        },
      });
  }

  onKeywordInput(event: Event): void {
    this.keyword.set((event.target as HTMLInputElement).value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(1), SEARCH_DEBOUNCE_MS);
  }

  openCreate(): void {
    this.editingId.set(null);
    this.form.set({ ...EMPTY_FORM });
    this.formError.set(null);
    this.modalOpen.set(true);
  }

  openEdit(cls: Class): void {
    this.editingId.set(cls.id);
    this.form.set({ name: cls.name, description: cls.description ?? '' });
    this.formError.set(null);
    this.modalOpen.set(true);
  }

  closeModal(): void {
    this.modalOpen.set(false);
  }

  onFieldInput(field: keyof CreateClassRequest, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.form.update((f) => ({ ...f, [field]: value }));
  }

  submit(): void {
    const dto = this.form();
    if (!dto.name.trim()) {
      this.formError.set('Vui lòng nhập tên lớp.');
      return;
    }

    this.submitting.set(true);
    this.formError.set(null);

    const payload: CreateClassRequest = {
      ...dto,
      description: dto.description?.trim() || undefined,
    };

    const editingId = this.editingId();
    const request = editingId
      ? this.classesService.update(editingId, payload)
      : this.classesService.create(payload);

    request.subscribe({
      next: () => {
        this.submitting.set(false);
        this.modalOpen.set(false);
        this.load(this.page());
      },
      error: (err) => {
        this.submitting.set(false);
        this.formError.set(apiErrorMessage(err, 'Lưu lớp học thất bại. Vui lòng thử lại.'));
      },
    });
  }

  remove(cls: Class): void {
    if (!confirm(`Xóa lớp "${cls.name}"?`)) return;

    this.classesService.remove(cls.id).subscribe({
      next: () => {
        const nextPage =
          this.items().length === 1 && this.page() > 1 ? this.page() - 1 : this.page();
        this.load(nextPage);
      },
      error: (err) => this.error.set(apiErrorMessage(err, 'Xóa lớp học thất bại.')),
    });
  }

  openStudents(cls: Class): void {
    this.studentsError.set(null);
    this.addStudentId.set('');
    this.studentsModalOpen.set(true);
    this.classesService.detail(cls.id).subscribe({
      next: (full) => this.studentsModalClass.set(full),
      error: (err) =>
        this.studentsError.set(apiErrorMessage(err, 'Không tải được danh sách học sinh.')),
    });
  }

  closeStudentsModal(): void {
    this.studentsModalOpen.set(false);
    this.studentsModalClass.set(null);
  }

  onAddStudentSelect(event: Event): void {
    this.addStudentId.set((event.target as HTMLSelectElement).value);
  }

  addStudent(): void {
    const cls = this.studentsModalClass();
    const userId = this.addStudentId();
    if (!cls || !userId) return;

    this.addingStudent.set(true);
    this.classesService.addStudents(cls.id, { userIds: [userId] }).subscribe({
      next: (updated) => {
        this.studentsModalClass.set(updated);
        this.addStudentId.set('');
        this.addingStudent.set(false);
        this.load(this.page());
      },
      error: (err) => {
        this.addingStudent.set(false);
        this.studentsError.set(apiErrorMessage(err, 'Thêm học sinh thất bại.'));
      },
    });
  }

  removeStudent(userId: string): void {
    const cls = this.studentsModalClass();
    if (!cls) return;

    this.classesService.removeStudent(cls.id, userId).subscribe({
      next: (updated) => {
        this.studentsModalClass.set(updated);
        this.load(this.page());
      },
      error: (err) => this.studentsError.set(apiErrorMessage(err, 'Gỡ học sinh thất bại.')),
    });
  }
}
