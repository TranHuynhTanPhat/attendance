import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucidePencil, LucidePlus, LucideSearch, LucideTrash2, LucideUsers } from '@lucide/angular';
import { ClassesService } from '../../../core/services/classes.service';
import { Class } from '../../../core/models/class.model';
import { CreateClassRequest } from '../../../core/models/requests/create-class.request';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { Modal } from '../../../shared/ui/modal/modal';
import { ConfirmService } from '../../../shared/ui/confirm-dialog/confirm.service';
import { deleteWithCascadeConfirm } from '../../../shared/ui/confirm-dialog/cascade-delete';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { pagedList } from '../../../core/utils/paged-list';

const EMPTY_FORM: CreateClassRequest = {
  name: '',
  description: '',
};

@Component({
  selector: 'app-classes-admin',
  imports: [
    RouterLink,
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
  private readonly confirm = inject(ConfirmService);

  readonly list = pagedList<Class>({
    fetch: (params) => this.classesService.list(params),
    errorText: 'Không tải được danh sách lớp học.',
  });

  readonly modalOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly form = signal<CreateClassRequest>({ ...EMPTY_FORM });
  readonly formError = signal<string | null>(null);
  readonly submitting = signal(false);

  constructor() {
    this.list.load(1);
  }

  onKeywordInput(event: Event): void {
    this.list.setKeyword((event.target as HTMLInputElement).value);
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
        this.list.reload();
      },
      error: (err) => {
        this.submitting.set(false);
        this.formError.set(apiErrorMessage(err, 'Lưu lớp học thất bại. Vui lòng thử lại.'));
      },
    });
  }

  async remove(cls: Class): Promise<void> {
    try {
      const deleted = await deleteWithCascadeConfirm({
        confirm: this.confirm,
        title: `Xóa lớp "${cls.name}"?`,
        message: 'Thao tác này không thể hoàn tác.',
        remove: (force) => this.classesService.remove(cls.id, force),
        describeDependents: (d) =>
          `Lớp "${cls.name}" đang có ${d['schedules'] ?? 0} buổi học và ${d['exams'] ?? 0} đề kiểm tra ` +
          `(cùng ${d['submissions'] ?? 0} bài nộp của học sinh) — tất cả sẽ bị xóa theo. ` +
          `Bản ghi điểm danh cũ được giữ lại nhưng không còn gắn với buổi học.`,
      });
      if (deleted) this.list.reload();
    } catch (err) {
      this.list.error.set(apiErrorMessage(err, 'Xóa lớp học thất bại.'));
    }
  }
}
