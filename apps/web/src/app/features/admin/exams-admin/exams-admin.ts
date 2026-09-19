import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LucidePencil, LucidePlus, LucideSearch, LucideTrash2 } from '@lucide/angular';
import { ExamsService } from '../../../core/services/exams.service';
import { ClassesService } from '../../../core/services/classes.service';
import { PointsService } from '../../../core/services/points.service';
import { Exam } from '../../../core/models/exam.model';
import { Class } from '../../../core/models/class.model';
import { Topic } from '../../../core/models/topic.model';
import { Badge } from '../../../shared/ui/badge/badge';
import { Button } from '../../../shared/ui/button/button';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { ConfirmService } from '../../../shared/ui/confirm-dialog/confirm.service';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { pagedList } from '../../../core/utils/paged-list';
import { ExamFormModal } from './exam-form-modal';

/** Danh sách đề kiểm tra: tìm kiếm, lọc theo lớp, phân trang; tạo/sửa/xoá. Chi tiết đề ở `/admin/exams/:id`. */
@Component({
  selector: 'app-exams-admin',
  imports: [
    DatePipe,
    RouterLink,
    Badge,
    Button,
    Pagination,
    StateBlock,
    ExamFormModal,
    LucidePlus,
    LucidePencil,
    LucideTrash2,
    LucideSearch,
  ],
  templateUrl: './exams-admin.html',
})
export class ExamsAdmin {
  private readonly examsService = inject(ExamsService);
  private readonly classesService = inject(ClassesService);
  private readonly pointsService = inject(PointsService);
  private readonly confirm = inject(ConfirmService);

  readonly list = pagedList<Exam, { classId?: string }>({
    fetch: (params) => this.examsService.list(params),
    errorText: 'Không tải được danh sách đề kiểm tra.',
  });

  readonly classes = signal<Class[]>([]);
  readonly topics = signal<Topic[]>([]);

  readonly formOpen = signal(false);
  readonly editing = signal<Exam | null>(null);

  constructor() {
    this.classesService.listAll().subscribe((classes) => this.classes.set(classes));
    this.pointsService.allTopics().subscribe((topics) => this.topics.set(topics));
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
    this.editing.set(null);
    this.formOpen.set(true);
  }

  openEdit(exam: Exam): void {
    this.editing.set(exam);
    this.formOpen.set(true);
  }

  onSaved(): void {
    this.formOpen.set(false);
    this.list.reload();
  }

  topicNames(exam: Exam): string {
    return exam.topics.map((t) => t.name).join(', ');
  }

  /** "Không giới hạn" hoặc khoảng thời gian mở đề (hiển thị bằng DatePipe ở template). */
  hasWindow(exam: Exam): boolean {
    return !!exam.openAt || !!exam.closeAt;
  }

  async remove(exam: Exam): Promise<void> {
    const accepted = await this.confirm.ask({
      title: `Xóa đề "${exam.title}"?`,
      message:
        'Toàn bộ câu hỏi và bài nộp của đề này sẽ bị xóa. Điểm đã ghi vào bảng điểm được giữ lại.',
      confirmLabel: 'Xóa đề',
      tone: 'danger',
    });
    if (!accepted) return;

    this.examsService.remove(exam.id).subscribe({
      next: () => this.list.reload(),
      error: (err) => this.list.error.set(apiErrorMessage(err, 'Xóa đề kiểm tra thất bại.')),
    });
  }
}
