import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { LucidePencil, LucidePlus, LucideTrash2 } from '@lucide/angular';
import { PointsService } from '../../../core/services/points.service';
import { UsersService } from '../../../core/services/users.service';
import { Point } from '../../../core/models/point.model';
import { Topic } from '../../../core/models/topic.model';
import { User } from '../../../core/models/user.model';
import { CreatePointRequest } from '../../../core/models/requests/create-point.request';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { Modal } from '../../../shared/ui/modal/modal';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

const PAGE_SIZE = 10;

const EMPTY_FORM: CreatePointRequest = { userId: '', topicId: '', score: 0, note: '' };

@Component({
  selector: 'app-grading-admin',
  imports: [DatePipe, StateBlock, Pagination, Modal, LucidePlus, LucidePencil, LucideTrash2],
  templateUrl: './grading-admin.html',
  styleUrl: './grading-admin.css',
})
export class GradingAdmin {
  private readonly pointsService = inject(PointsService);
  private readonly usersService = inject(UsersService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly items = signal<Point[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);

  readonly topics = signal<Topic[]>([]);
  readonly users = signal<User[]>([]);

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));

  readonly modalOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly form = signal<CreatePointRequest>({ ...EMPTY_FORM });
  readonly formError = signal<string | null>(null);
  readonly submitting = signal(false);

  constructor() {
    this.pointsService.topics().subscribe((topics) => this.topics.set(topics));
    this.usersService.list().subscribe((users) => this.users.set(users));
    this.load(1);
  }

  load(page: number = this.page()): void {
    this.page.set(page);
    this.loading.set(true);
    this.error.set(null);

    this.pointsService.findAll({ page, limit: PAGE_SIZE }).subscribe({
      next: (result) => {
        this.items.set(result.items);
        this.total.set(result.total);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, 'Không tải được danh sách điểm số.'));
        this.loading.set(false);
      },
    });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.form.set({
      ...EMPTY_FORM,
      userId: this.users()[0]?.id ?? '',
      topicId: this.topics()[0]?.id ?? '',
    });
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
    this.formError.set(null);
    this.modalOpen.set(true);
  }

  closeModal(): void {
    this.modalOpen.set(false);
  }

  onUserChange(event: Event): void {
    const userId = (event.target as HTMLSelectElement).value;
    this.form.update((f) => ({ ...f, userId }));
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
        this.load(this.page());
      },
      error: (err) => {
        this.submitting.set(false);
        this.formError.set(apiErrorMessage(err, 'Lưu điểm số thất bại. Vui lòng thử lại.'));
      },
    });
  }

  remove(point: Point): void {
    if (!confirm(`Xóa điểm số của "${point.user.fullName}" ở topic "${point.topic.name}"?`)) return;

    this.pointsService.removePoint(point.id).subscribe({
      next: () => {
        const nextPage =
          this.items().length === 1 && this.page() > 1 ? this.page() - 1 : this.page();
        this.load(nextPage);
      },
      error: (err) => this.error.set(apiErrorMessage(err, 'Xóa điểm số thất bại.')),
    });
  }
}
