import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { LucidePencil, LucidePlus, LucideSearch, LucideTrash2, LucideX } from '@lucide/angular';
import { PointsService } from '../../../core/services/points.service';
import { ClassesService } from '../../../core/services/classes.service';
import { Point } from '../../../core/models/point.model';
import { Topic } from '../../../core/models/topic.model';
import { Class } from '../../../core/models/class.model';
import { User } from '../../../core/models/user.model';
import { CreatePointRequest } from '../../../core/models/requests/create-point.request';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { Modal } from '../../../shared/ui/modal/modal';
import { UserPicker } from '../../../shared/ui/user-picker/user-picker';
import { ConfirmService } from '../../../shared/ui/confirm-dialog/confirm.service';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { pagedList } from '../../../core/utils/paged-list';

const EMPTY_FORM: CreatePointRequest = { userId: '', topicId: '', score: 0, note: '' };

@Component({
  selector: 'app-grading-admin',
  imports: [
    DatePipe,
    StateBlock,
    Pagination,
    Modal,
    UserPicker,
    LucidePlus,
    LucidePencil,
    LucideTrash2,
    LucideSearch,
    LucideX,
  ],
  templateUrl: './grading-admin.html',
  styleUrl: './grading-admin.css',
})
export class GradingAdmin {
  private readonly pointsService = inject(PointsService);
  private readonly classesService = inject(ClassesService);
  private readonly confirm = inject(ConfirmService);

  readonly list = pagedList<Point, { classId?: string }>({
    fetch: (params) => this.pointsService.findAll(params),
    errorText: 'Không tải được danh sách điểm số.',
  });

  readonly topics = signal<Topic[]>([]);
  readonly classes = signal<Class[]>([]);

  readonly modalOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly form = signal<CreatePointRequest>({ ...EMPTY_FORM });
  /** Học viên đang được chọn cho form (hiện tên thay vì chỉ giữ id). */
  readonly selectedUser = signal<Pick<User, 'id' | 'fullName' | 'email'> | null>(null);
  readonly formError = signal<string | null>(null);
  readonly submitting = signal(false);

  constructor() {
    this.pointsService.allTopics().subscribe((topics) => this.topics.set(topics));
    this.classesService.listAll().subscribe((classes) => this.classes.set(classes));
    this.list.load(1);
  }

  onKeywordInput(event: Event): void {
    this.list.setKeyword((event.target as HTMLInputElement).value);
  }

  onClassFilter(event: Event): void {
    const classId = (event.target as HTMLSelectElement).value;
    this.list.setFilters({ classId: classId || undefined });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.form.set({ ...EMPTY_FORM, topicId: this.topics()[0]?.id ?? '' });
    this.selectedUser.set(null);
    this.formError.set(null);
    this.modalOpen.set(true);
  }

  openEdit(point: Point): void {
    this.editingId.set(point.id);
    this.form.set({
      userId: point.user.id,
      topicId: point.topic.id,
      score: Number(point.score),
      note: point.note ?? '',
    });
    this.selectedUser.set(point.user);
    this.formError.set(null);
    this.modalOpen.set(true);
  }

  closeModal(): void {
    this.modalOpen.set(false);
  }

  onUserPicked(user: User): void {
    this.selectedUser.set(user);
    this.form.update((f) => ({ ...f, userId: user.id }));
  }

  clearUser(): void {
    this.selectedUser.set(null);
    this.form.update((f) => ({ ...f, userId: '' }));
  }

  onTopicChange(event: Event): void {
    const topicId = (event.target as HTMLSelectElement).value;
    this.form.update((f) => ({ ...f, topicId }));
  }

  onScoreInput(event: Event): void {
    const score = Number((event.target as HTMLInputElement).value);
    this.form.update((f) => ({ ...f, score }));
  }

  onNoteInput(event: Event): void {
    const note = (event.target as HTMLInputElement).value;
    this.form.update((f) => ({ ...f, note }));
  }

  submit(): void {
    const dto = this.form();
    if (!dto.userId || !dto.topicId) {
      this.formError.set('Vui lòng chọn học viên và topic.');
      return;
    }
    if (dto.score < 0 || dto.score > 100 || Number.isNaN(dto.score)) {
      this.formError.set('Điểm số phải trong khoảng 0–100.');
      return;
    }

    this.submitting.set(true);
    this.formError.set(null);

    const payload: CreatePointRequest = { ...dto, note: dto.note?.trim() || undefined };

    const editingId = this.editingId();
    const request = editingId
      ? this.pointsService.updatePoint(editingId, payload)
      : this.pointsService.addPoint(payload);

    request.subscribe({
      next: () => {
        this.submitting.set(false);
        this.modalOpen.set(false);
        this.list.reload();
      },
      error: (err) => {
        this.submitting.set(false);
        this.formError.set(apiErrorMessage(err, 'Lưu điểm số thất bại. Vui lòng thử lại.'));
      },
    });
  }

  async remove(point: Point): Promise<void> {
    const accepted = await this.confirm.ask({
      title: 'Xóa điểm số?',
      message: `Xóa điểm số của "${point.user.fullName}" ở topic "${point.topic.name}".`,
      confirmLabel: 'Xóa',
      tone: 'danger',
    });
    if (!accepted) return;

    this.pointsService.removePoint(point.id).subscribe({
      next: () => this.list.reload(),
      error: (err) => this.list.error.set(apiErrorMessage(err, 'Xóa điểm số thất bại.')),
    });
  }
}
