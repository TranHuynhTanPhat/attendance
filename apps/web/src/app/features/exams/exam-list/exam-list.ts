import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideChevronRight, LucideFileQuestionMark } from '@lucide/angular';
import { ExamsService } from '../../../core/services/exams.service';
import { Exam } from '../../../core/models/exam.model';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

@Component({
  selector: 'app-exam-list',
  imports: [StateBlock, RouterLink, LucideFileQuestionMark, LucideChevronRight],
  templateUrl: './exam-list.html',
  styleUrl: './exam-list.css',
})
export class ExamList {
  private readonly examsService = inject(ExamsService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly exams = signal<Exam[]>([]);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.examsService.list().subscribe({
      next: (exams) => {
        this.exams.set(exams);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, 'Không tải được danh sách đề kiểm tra.'));
        this.loading.set(false);
      },
    });
  }

  statusLabel(exam: Exam): string {
    const submission = exam.mySubmission;
    if (!submission) return 'Chưa làm';
    if (submission.status === 'graded') return `Đã chấm — ${submission.totalScore} điểm`;
    return 'Đang chờ chấm';
  }

  statusClass(exam: Exam): string {
    const submission = exam.mySubmission;
    if (!submission) return 'border-slate-200 bg-slate-50 text-slate-600';
    if (submission.status === 'graded') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    return 'border-amber-200 bg-amber-50 text-amber-700';
  }
}
