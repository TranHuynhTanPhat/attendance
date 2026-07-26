import { Component, inject, signal } from '@angular/core';
import { LucidePencil, LucidePlus, LucideTrash2 } from '@lucide/angular';
import { PointsService } from '../../../core/services/points.service';
import { Topic } from '../../../core/models/topic.model';
import { CreateTopicRequest } from '../../../core/models/requests/create-topic.request';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { Modal } from '../../../shared/ui/modal/modal';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

const EMPTY_FORM: CreateTopicRequest = { name: '', description: '' };

@Component({
  selector: 'app-topics-admin',
  imports: [StateBlock, Modal, LucidePlus, LucidePencil, LucideTrash2],
  templateUrl: './topics-admin.html',
  styleUrl: './topics-admin.css',
})
export class TopicsAdmin {
  private readonly pointsService = inject(PointsService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly topics = signal<Topic[]>([]);

  readonly modalOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly form = signal<CreateTopicRequest>({ ...EMPTY_FORM });
  readonly formError = signal<string | null>(null);
  readonly submitting = signal(false);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.pointsService.topics().subscribe({
      next: (topics) => {
        this.topics.set(topics);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, 'Không tải được danh sách topic.'));
        this.loading.set(false);
      },
    });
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
        this.load();
      },
      error: (err) => {
        this.submitting.set(false);
        this.formError.set(apiErrorMessage(err, 'Lưu topic thất bại. Vui lòng thử lại.'));
      },
    });
  }

  remove(topic: Topic): void {
    const confirmed = confirm(
      `Xóa topic "${topic.name}"? Toàn bộ lịch học và điểm số đang gắn với topic này cũng sẽ bị xóa theo.`,
    );
    if (!confirmed) return;

    this.pointsService.removeTopic(topic.id).subscribe({
      next: () => this.load(),
      error: (err) => this.error.set(apiErrorMessage(err, 'Xóa topic thất bại.')),
    });
  }
}
