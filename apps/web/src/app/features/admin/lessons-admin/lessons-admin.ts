import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideEye,
  LucideEyeOff,
  LucideFolderInput,
  LucideSearch,
  LucideTrash2,
} from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { HSK_VERSIONS, HskVersion } from '../../../core/models/learning/hsk.model';
import { AdminLessonSummary, LessonStatus } from '../../../core/models/lesson-import.model';
import { LessonsAdminService } from '../../../core/services/lessons-admin.service';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { ConfirmService } from '../../../shared/ui/confirm-dialog/confirm.service';
import { deleteWithCascadeConfirm } from '../../../shared/ui/confirm-dialog/cascade-delete';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { StateBlock } from '../../../shared/ui/state-block/state-block';

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 350;

/** Quản lý bài học HSK: danh sách (cả nháp), đăng/ẩn, xoá; nhập bài mới ở `/admin/lessons/import`. */
@Component({
  selector: 'app-lessons-admin',
  imports: [
    RouterLink,
    DatePipe,
    StateBlock,
    Pagination,
    LucideEye,
    LucideEyeOff,
    LucideFolderInput,
    LucideSearch,
    LucideTrash2,
  ],
  templateUrl: './lessons-admin.html',
})
export class LessonsAdmin {
  private readonly api = inject(LessonsAdminService);
  private readonly confirm = inject(ConfirmService);
  private searchTimer?: ReturnType<typeof setTimeout>;

  protected readonly bands = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly items = signal<AdminLessonSummary[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly keyword = signal('');
  protected readonly versions: readonly HskVersion[] = HSK_VERSIONS;
  protected readonly version = signal<HskVersion | undefined>(undefined);
  protected readonly band = signal<number | undefined>(undefined);
  protected readonly status = signal<LessonStatus | undefined>(undefined);
  protected readonly busyId = signal<string | null>(null);
  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));

  constructor() {
    this.load(1);
  }

  protected load(page: number = this.page()): void {
    this.page.set(page);
    this.loading.set(true);
    this.error.set(null);
    this.api
      .list({
        page,
        limit: PAGE_SIZE,
        search: this.keyword().trim() || undefined,
        version: this.version(),
        band: this.band(),
        status: this.status(),
      })
      .subscribe({
        next: (result) => {
          this.items.set(result.items);
          this.total.set(result.total);
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(apiErrorMessage(err, 'Không tải được danh sách bài học.'));
          this.loading.set(false);
        },
      });
  }

  protected onKeyword(event: Event): void {
    this.keyword.set((event.target as HTMLInputElement).value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(1), SEARCH_DEBOUNCE_MS);
  }

  protected onVersion(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as HskVersion | '';
    this.version.set(value || undefined);
    this.load(1);
  }

  protected onBand(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.band.set(value ? Number(value) : undefined);
    this.load(1);
  }

  protected onStatus(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as LessonStatus | '';
    this.status.set(value || undefined);
    this.load(1);
  }

  protected async toggle(lesson: AdminLessonSummary): Promise<void> {
    const next: LessonStatus = lesson.status === 'published' ? 'draft' : 'published';
    this.busyId.set(lesson.id);
    try {
      const updated = await firstValueFrom(this.api.setStatus(lesson.id, next));
      this.items.update((list) => list.map((l) => (l.id === updated.id ? updated : l)));
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'Không đổi được trạng thái bài.'));
    } finally {
      this.busyId.set(null);
    }
  }

  protected async remove(lesson: AdminLessonSummary): Promise<void> {
    try {
      const removed = await deleteWithCascadeConfirm({
        confirm: this.confirm,
        title: `Xóa bài "${lesson.title.vi}"?`,
        message: `Bài ${lesson.id} và các file PowerPoint/ảnh/mp3 của bài trên Cloudinary sẽ bị xóa.`,
        remove: (force) => this.api.remove(lesson.id, force),
        describeDependents: (d) =>
          `Bài đang được đăng cho học sinh. Xóa sẽ làm bài biến mất khỏi lộ trình (tiến độ học của học sinh với bài này không còn ý nghĩa) và xóa ${d['assets'] ?? 0} file đính kèm. Không hoàn tác được.`,
      });
      if (!removed) return;
      const nextPage = this.items().length === 1 && this.page() > 1 ? this.page() - 1 : this.page();
      this.load(nextPage);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'Xóa bài thất bại.'));
    }
  }
}
