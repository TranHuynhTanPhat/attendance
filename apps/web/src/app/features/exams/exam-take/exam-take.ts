import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideCircleCheckBig } from '@lucide/angular';
import { ExamsService } from '../../../core/services/exams.service';
import { ExamAnswer, ExamDetail, ExamSubmission } from '../../../core/models/exam.model';
import { Badge } from '../../../shared/ui/badge/badge';
import { Button } from '../../../shared/ui/button/button';
import { Card } from '../../../shared/ui/card/card';
import { Segmented, SegmentedOption } from '../../../shared/ui/segmented/segmented';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { ConfirmService } from '../../../shared/ui/confirm-dialog/confirm.service';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

type Attempt = ExamSubmission & { answers: ExamAnswer[] };

@Component({
  selector: 'app-exam-take',
  imports: [
    DatePipe,
    RouterLink,
    Badge,
    Button,
    Card,
    Segmented,
    StateBlock,
    LucideArrowLeft,
    LucideCircleCheckBig,
  ],
  templateUrl: './exam-take.html',
})
export class ExamTake {
  private readonly route = inject(ActivatedRoute);
  private readonly examsService = inject(ExamsService);
  private readonly confirm = inject(ConfirmService);

  private readonly examId = this.route.snapshot.paramMap.get('id') ?? '';

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly exam = signal<ExamDetail | null>(null);

  /** questionId -> selectedOptionId (trắc nghiệm) */
  readonly selectedOptions = signal<Record<string, string>>({});
  /** questionId -> nội dung bài làm (tự luận) */
  readonly essayAnswers = signal<Record<string, string>>({});

  readonly submitting = signal(false);
  readonly formError = signal<string | null>(null);

  /** Đang làm bài (hiện form) hay đang xem kết quả các lượt đã nộp. */
  readonly taking = signal(false);
  /** Số thứ tự lượt đang xem kết quả; null = lượt gần nhất. */
  readonly viewedAttempt = signal<number | null>(null);

  readonly attempts = computed<Attempt[]>(() => this.exam()?.mySubmissions ?? []);
  readonly attemptOptions = computed<SegmentedOption<number>[]>(() =>
    this.attempts().map((a) => ({ value: a.attemptNumber, label: `Lượt ${a.attemptNumber}` })),
  );
  readonly shownAttempt = computed<Attempt | null>(() => {
    const list = this.attempts();
    const wanted = this.viewedAttempt();
    return list.find((a) => a.attemptNumber === wanted) ?? list[list.length - 1] ?? null;
  });
  readonly canTake = computed(() => this.exam()?.availability === 'open');

  constructor() {
    this.load();
  }

  load(): void {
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
        // Chưa làm lượt nào và còn được làm → vào thẳng form; ngược lại xem kết quả/thông báo.
        this.taking.set(exam.availability === 'open' && (exam.mySubmissions?.length ?? 0) === 0);
        this.viewedAttempt.set(null);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, 'Không tải được đề kiểm tra.'));
        this.loading.set(false);
      },
    });
  }

  /** Bắt đầu một lượt mới: xoá bài làm đang nhập dở của lượt trước. */
  startAttempt(): void {
    this.selectedOptions.set({});
    this.essayAnswers.set({});
    this.formError.set(null);
    this.taking.set(true);
  }

  cancelAttempt(): void {
    this.taking.set(false);
  }

  selectOption(questionId: string, optionId: string): void {
    this.selectedOptions.update((m) => ({ ...m, [questionId]: optionId }));
  }

  onEssayInput(questionId: string, event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.essayAnswers.update((m) => ({ ...m, [questionId]: value }));
  }

  myAnswerFor(questionId: string): ExamAnswer | null {
    return this.shownAttempt()?.answers.find((a) => a.question.id === questionId) ?? null;
  }

  /** Số câu chưa trả lời (trắc nghiệm chưa chọn, tự luận còn trống). */
  unansweredCount(): number {
    const exam = this.exam();
    if (!exam) return 0;
    const options = this.selectedOptions();
    const essays = this.essayAnswers();
    return exam.questions.filter((q) =>
      q.type === 'multiple_choice' ? !options[q.id] : !essays[q.id]?.trim(),
    ).length;
  }

  async submit(): Promise<void> {
    const exam = this.exam();
    if (!exam || this.submitting()) return;

    const remaining = (exam.attemptsAllowed ?? 1) - (exam.attemptsUsed ?? 0);
    const unanswered = this.unansweredCount();
    const accepted = await this.confirm.ask({
      title: 'Nộp bài?',
      message:
        (unanswered > 0
          ? `Bạn còn ${unanswered} câu chưa trả lời. `
          : 'Bạn đã trả lời hết các câu. ') +
        `Nộp bài sẽ dùng 1 trong ${remaining} lượt còn lại và không thể sửa.`,
      confirmLabel: 'Nộp bài',
    });
    if (!accepted) return;

    const options = this.selectedOptions();
    const essays = this.essayAnswers();
    const answers = exam.questions.map((q) => ({
      questionId: q.id,
      selectedOptionId: options[q.id],
      essayText: essays[q.id],
    }));

    this.submitting.set(true);
    this.formError.set(null);

    this.examsService.submit(exam.id, { answers }).subscribe({
      next: () => {
        this.submitting.set(false);
        this.load(); // tải lại: lượt mới, số lượt còn lại và trạng thái mở/đóng do server tính
      },
      error: (err) => {
        this.submitting.set(false);
        this.formError.set(apiErrorMessage(err, 'Nộp bài thất bại. Vui lòng thử lại.'));
      },
    });
  }

  /** Lý do không làm bài được (hiện thay cho nút "Làm bài"); null nếu làm được. */
  blockedReason(exam: ExamDetail): string | null {
    switch (exam.availability) {
      case 'not_open':
        return 'Đề chưa mở.';
      case 'closed':
        return 'Đề đã đóng.';
      case 'no_attempts_left':
        return 'Bạn đã hết lượt làm bài. Liên hệ giáo viên nếu cần mở lại đề.';
      default:
        return null;
    }
  }
}
