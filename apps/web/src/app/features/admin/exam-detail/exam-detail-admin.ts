import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideArrowLeft, LucidePencil } from '@lucide/angular';
import { ExamsService } from '../../../core/services/exams.service';
import { ClassesService } from '../../../core/services/classes.service';
import { PointsService } from '../../../core/services/points.service';
import { ExamDetail } from '../../../core/models/exam.model';
import { Class } from '../../../core/models/class.model';
import { Topic } from '../../../core/models/topic.model';
import { Badge } from '../../../shared/ui/badge/badge';
import { Button } from '../../../shared/ui/button/button';
import { Segmented, SegmentedOption } from '../../../shared/ui/segmented/segmented';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { ExamFormModal } from '../exams-admin/exam-form-modal';
import { ExamAttemptsPanel } from './exam-attempts-panel';
import { ExamGradingPanel } from './exam-grading-panel';
import { ExamQuestionsPanel } from './exam-questions-panel';

type Tab = 'questions' | 'attempts' | 'grading';

/** Chi tiết một đề (`/admin/exams/:id`): câu hỏi (kèm nhập từ file), lượt làm bài + mở lại, chấm bài tự luận. */
@Component({
  selector: 'app-exam-detail-admin',
  imports: [
    DatePipe,
    RouterLink,
    Badge,
    Button,
    Segmented,
    StateBlock,
    ExamFormModal,
    ExamQuestionsPanel,
    ExamAttemptsPanel,
    ExamGradingPanel,
    LucideArrowLeft,
    LucidePencil,
  ],
  templateUrl: './exam-detail-admin.html',
})
export class ExamDetailAdmin {
  private readonly route = inject(ActivatedRoute);
  private readonly examsService = inject(ExamsService);
  private readonly classesService = inject(ClassesService);
  private readonly pointsService = inject(PointsService);

  protected readonly examId = this.route.snapshot.paramMap.get('id') ?? '';

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly exam = signal<ExamDetail | null>(null);

  protected readonly tab = signal<Tab>('questions');
  protected readonly tabOptions: SegmentedOption<Tab>[] = [
    { value: 'questions', label: 'Câu hỏi' },
    { value: 'attempts', label: 'Lượt làm bài' },
    { value: 'grading', label: 'Chấm bài' },
  ];

  protected readonly formOpen = signal(false);
  protected readonly classes = signal<Class[]>([]);
  protected readonly topics = signal<Topic[]>([]);

  constructor() {
    this.load();
  }

  protected load(): void {
    if (!this.examId) {
      this.error.set('Thiếu mã đề kiểm tra.');
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.examsService.detail(this.examId).subscribe({
      next: (exam) => {
        this.exam.set(exam);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, 'Không tải được chi tiết đề kiểm tra.'));
        this.loading.set(false);
      },
    });
  }

  /** Nạp lại đề mà không nháy màn hình "đang tải" (sau khi thêm câu hỏi). */
  protected refresh(): void {
    this.examsService.detail(this.examId).subscribe({
      next: (exam) => this.exam.set(exam),
      error: (err) => this.error.set(apiErrorMessage(err, 'Không tải lại được đề kiểm tra.')),
    });
  }

  protected openEdit(): void {
    // Danh sách lớp/topic chỉ cần khi sửa đề — tải lười ở lần mở đầu tiên.
    if (!this.classes().length) {
      this.classesService.listAll().subscribe((classes) => this.classes.set(classes));
      this.pointsService.allTopics().subscribe((topics) => this.topics.set(topics));
    }
    this.formOpen.set(true);
  }

  protected onSaved(): void {
    this.formOpen.set(false);
    this.refresh();
  }
}
