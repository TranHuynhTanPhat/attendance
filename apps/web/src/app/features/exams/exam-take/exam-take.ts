import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideCircleCheckBig } from '@lucide/angular';
import { ExamsService } from '../../../core/services/exams.service';
import { ExamDetail } from '../../../core/models/exam.model';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

@Component({
  selector: 'app-exam-take',
  imports: [StateBlock, RouterLink, LucideArrowLeft, LucideCircleCheckBig],
  templateUrl: './exam-take.html',
  styleUrl: './exam-take.css',
})
export class ExamTake {
  private readonly route = inject(ActivatedRoute);
  private readonly examsService = inject(ExamsService);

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

  readonly alreadySubmitted = computed(() => !!this.exam()?.mySubmission);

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
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, 'Không tải được đề kiểm tra.'));
        this.loading.set(false);
      },
    });
  }

  selectOption(questionId: string, optionId: string): void {
    this.selectedOptions.update((m) => ({ ...m, [questionId]: optionId }));
  }

  onEssayInput(questionId: string, event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.essayAnswers.update((m) => ({ ...m, [questionId]: value }));
  }

  myAnswerFor(questionId: string) {
    return this.exam()?.mySubmission?.answers.find((a) => a.question.id === questionId) ?? null;
  }

  submit(): void {
    const exam = this.exam();
    if (!exam || this.submitting()) return;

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
        this.load();
      },
      error: (err) => {
        this.submitting.set(false);
        this.formError.set(apiErrorMessage(err, 'Nộp bài thất bại. Vui lòng thử lại.'));
      },
    });
  }
}
