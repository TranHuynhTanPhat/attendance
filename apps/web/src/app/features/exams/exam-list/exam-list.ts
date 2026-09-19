import { Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LucideChevronRight, LucideFileQuestionMark, LucideSearch } from '@lucide/angular';
import { ExamsService } from '../../../core/services/exams.service';
import { Exam } from '../../../core/models/exam.model';
import { Badge, BadgeTone } from '../../../shared/ui/badge/badge';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { pagedList } from '../../../core/utils/paged-list';

interface ExamStatus {
  label: string;
  tone: BadgeTone;
}

@Component({
  selector: 'app-exam-list',
  imports: [
    DatePipe,
    RouterLink,
    Badge,
    Pagination,
    StateBlock,
    LucideFileQuestionMark,
    LucideChevronRight,
    LucideSearch,
  ],
  templateUrl: './exam-list.html',
})
export class ExamList {
  private readonly examsService = inject(ExamsService);

  readonly list = pagedList<Exam>({
    fetch: (params) => this.examsService.list(params),
    errorText: 'Không tải được danh sách đề kiểm tra.',
  });

  constructor() {
    this.list.load(1);
  }

  onKeywordInput(event: Event): void {
    this.list.setKeyword((event.target as HTMLInputElement).value);
  }

  /** Nhãn chính theo trạng thái làm bài do server tính (availability). */
  statusOf(exam: Exam): ExamStatus {
    const used = exam.attemptsUsed ?? 0;
    const allowed = exam.attemptsAllowed ?? exam.maxAttempts ?? 1;
    switch (exam.availability) {
      case 'not_open':
        return { label: 'Chưa mở', tone: 'neutral' };
      case 'closed':
        return { label: 'Đã đóng', tone: 'danger' };
      case 'no_attempts_left':
        return { label: 'Hết lượt', tone: 'warn' };
      default:
        return used === 0
          ? { label: 'Chưa làm', tone: 'neutral' }
          : { label: `Còn ${Math.max(0, allowed - used)} lượt`, tone: 'info' };
    }
  }

  /** Dòng phụ: số lượt đã làm, điểm cao nhất, đang chờ chấm. */
  details(exam: Exam): string[] {
    const used = exam.attemptsUsed ?? 0;
    const allowed = exam.attemptsAllowed ?? exam.maxAttempts ?? 1;
    const lines: string[] = [];
    if (used > 0 || allowed > 1) lines.push(`Đã làm ${used}/${allowed} lượt`);
    if (exam.bestScore !== null && exam.bestScore !== undefined) {
      lines.push(`Điểm cao nhất: ${exam.bestScore}`);
    }
    if (exam.mySubmission && exam.mySubmission.status !== 'graded') {
      lines.push('Đang chờ chấm');
    }
    return lines;
  }
}
