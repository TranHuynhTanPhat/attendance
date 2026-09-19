import { Component, inject, signal } from '@angular/core';
import { LucidePencil, LucidePlus, LucideSearch, LucideTrash2 } from '@lucide/angular';
import { PointsService } from '../../../core/services/points.service';
import { Topic } from '../../../core/models/topic.model';
import { CreateTopicRequest } from '../../../core/models/requests/create-topic.request';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { Modal } from '../../../shared/ui/modal/modal';
import { ConfirmService } from '../../../shared/ui/confirm-dialog/confirm.service';
import { deleteWithCascadeConfirm } from '../../../shared/ui/confirm-dialog/cascade-delete';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { pagedList } from '../../../core/utils/paged-list';

const EMPTY_FORM: CreateTopicRequest = { name: '', description: '' };

@Component({
  selector: 'app-topics-admin',
  imports: [StateBlock, Pagination, Modal, LucidePlus, LucidePencil, LucideTrash2, LucideSearch],
  templateUrl: './topics-admin.html',
  styleUrl: './topics-admin.css',
})
export class TopicsAdmin {
  private readonly pointsService = inject(PointsService);
  private readonly confirm = inject(ConfirmService);

  readonly list = pagedList<Topic>({
    fetch: (params) => this.pointsService.topics(params),
    errorText: 'Không tải được danh sách topic.',
  });

  readonly modalOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly form = signal<CreateTopicRequest>({ ...EMPTY_FORM });
  readonly formError = signal<string | null>(null);
  readonly submitting = signal(false);

  constructor() {
    this.list.load(1);
  }

  openCreate(): void {
    this.editingId.set(null);
    this.form.set({ ...EMPTY_FORM });
    this.formError.set(null);
    this.modalOpen.set(true);
  }

  openEdit(topic: Topic): void {
    this.editingId.set(topic.id);
    this.form.set({ name: topic.name, description: topic.description ?? '' });
    this.formError.set(null);
    this.modalOpen.set(true);
  }

  closeModal(): void {
    this.modalOpen.set(false);
  }

  onFieldInput(field: keyof CreateTopicRequest, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.form.update((f) => ({ ...f, [field]: value }));
  }

  onKeywordInput(event: Event): void {
    this.list.setKeyword((event.target as HTMLInputElement).value);
  }

  submit(): void {
    const dto = this.form();
    if (!dto.name.trim()) {
      this.formError.set('Vui lòng nhập tên topic.');
      return;
    }

    this.submitting.set(true);
    this.formError.set(null);

    const payload: CreateTopicRequest = {
      name: dto.name.trim(),
      description: dto.description?.trim() || undefined,
    };

    const editingId = this.editingId();
    const request = editingId
      ? this.pointsService.updateTopic(editingId, payload)
      : this.pointsService.createTopic(payload);

    request.subscribe({
      next: () => {
        this.submitting.set(false);
        this.modalOpen.set(false);
        this.list.reload();
      },
      error: (err) => {
        this.submitting.set(false);
        this.formError.set(apiErrorMessage(err, 'Lưu topic thất bại. Vui lòng thử lại.'));
      },
    });
  }

  async remove(topic: Topic): Promise<void> {
    try {
      const deleted = await deleteWithCascadeConfirm({
        confirm: this.confirm,
        title: `Xóa topic "${topic.name}"?`,
        message: 'Thao tác này không thể hoàn tác.',
        remove: (force) => this.pointsService.removeTopic(topic.id, force),
        describeDependents: (d) =>
          `Topic "${topic.name}" đang có ${d['schedules'] ?? 0} buổi học và ${d['points'] ?? 0} điểm số ` +
          `gắn với nó — tất cả sẽ bị xóa theo, và topic sẽ bị gỡ khỏi ${d['exams'] ?? 0} đề kiểm tra.`,
      });
      if (deleted) this.list.reload();
    } catch (err) {
      this.list.error.set(apiErrorMessage(err, 'Xóa topic thất bại.'));
    }
  }
}
