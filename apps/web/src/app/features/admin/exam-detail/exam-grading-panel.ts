import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ExamsService } from '../../../core/services/exams.service';
import { ExamSubmission } from '../../../core/models/exam.model';
import { GradeExamAnswerRequest } from '../../../core/models/requests/grade-exam.request';
import { Button } from '../../../shared/ui/button/button';
import { Card } from '../../../shared/ui/card/card';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

interface GradingRow {
  answerId: string;
  content: string;
  essayText: string;
  maxPoints: number;
  score: number;
}

/** Tab "Chấm bài": các bài đang chờ chấm tự luận của đề và form chấm điểm. */
@Component({
  selector: 'app-exam-grading-panel',
  imports: [DatePipe, Button, Card],
  template: `
    <div class="space-y-4">
      <h2 class="text-base font-semibold text-fg">Bài chờ chấm ({{ submissions().length }})</h2>

      @if (loadError()) {
        <div
          class="rounded-lg border border-danger-line bg-danger-soft p-3 text-sm text-danger"
          role="alert"
        >
          {{ loadError() }}
        </div>
      }

      @if (!submissions().length) {
        <p class="text-sm text-fg-muted">Không có bài nào đang chờ chấm.</p>
      } @else {
        <ul class="space-y-2">
          @for (submission of submissions(); track submission.id) {
            <li>
              <button
                type="button"
                (click)="open(submission)"
                class="w-full rounded-lg border bg-surface p-3 text-left text-sm text-fg hover:border-line-strong"
                [class.border-brand]="gradingId() === submission.id"
                [class.border-line]="gradingId() !== submission.id"
              >
                {{ submission.student.fullName }}
                <span class="text-xs text-fg-subtle">
                  — lượt {{ submission.attemptNumber }}, nộp lúc
                  {{ submission.submittedAt | date: 'HH:mm dd/MM' }}
                </span>
              </button>
            </li>
          }
        </ul>
      }

      @if (gradingId()) {
        <app-card>
          <h3 class="mb-3 text-sm font-semibold text-fg">Chấm điểm tự luận</h3>
          <div class="space-y-3">
            @for (row of rows(); track row.answerId; let i = $index) {
              <div class="rounded-lg border border-line p-3">
                <p class="text-sm text-fg">{{ row.content }}</p>
                <p class="mt-1 whitespace-pre-line text-sm text-fg-muted">
                  {{ row.essayText || '—' }}
                </p>
                <div class="mt-2 flex items-center gap-2">
                  <label [for]="'score-' + i" class="text-xs text-fg-muted">
                    Điểm (tối đa {{ row.maxPoints }})
                  </label>
                  <input
                    [id]="'score-' + i"
                    type="number"
                    min="0"
                    [max]="row.maxPoints"
                    step="0.25"
                    [value]="row.score"
                    (input)="onScore(row.answerId, $event)"
                    class="w-24 rounded-lg border border-line bg-surface px-2 py-1 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>
            }

            @if (error()) {
              <div
                class="rounded-lg border border-danger-line bg-danger-soft p-3 text-sm text-danger"
                role="alert"
              >
                {{ error() }}
              </div>
            }

            <div class="flex justify-end gap-3">
              <button appButton type="button" variant="secondary" (click)="close()">Hủy</button>
              <button appButton type="button" (click)="save()" [disabled]="saving()">
                {{ saving() ? 'Đang lưu...' : 'Lưu điểm' }}
              </button>
            </div>
          </div>
        </app-card>
      }
    </div>
  `,
})
export class ExamGradingPanel {
  private readonly examsService = inject(ExamsService);

  readonly examId = input.required<string>();

  protected readonly submissions = signal<ExamSubmission[]>([]);
  protected readonly loadError = signal<string | null>(null);
  protected readonly gradingId = signal<string | null>(null);
  protected readonly rows = signal<GradingRow[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);

  constructor() {
    effect(() => {
      this.examId();
      untracked(() => this.loadSubmissions());
    });
  }

  private loadSubmissions(): void {
    this.loadError.set(null);
    this.examsService.findSubmissionsForGrading(this.examId()).subscribe({
      next: (list) => this.submissions.set(list),
      error: (err) =>
        this.loadError.set(apiErrorMessage(err, 'Không tải được danh sách bài chờ chấm.')),
    });
  }

  protected open(submission: ExamSubmission): void {
    this.gradingId.set(submission.id);
    this.rows.set([]);
    this.error.set(null);
    this.examsService.submissionDetail(this.examId(), submission.id).subscribe({
      next: (detail) => {
        this.rows.set(
          detail.answers
            .filter((a) => a.question.type === 'essay')
            .map((a) => ({
              answerId: a.id,
              content: a.question.content,
              essayText: a.essayText ?? '',
              maxPoints: Number(a.question.points),
              score: Number(a.score ?? 0),
            })),
        );
      },
      error: (err) => this.error.set(apiErrorMessage(err, 'Không tải được bài nộp.')),
    });
  }

  protected close(): void {
    this.gradingId.set(null);
    this.rows.set([]);
  }

  protected onScore(answerId: string, event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    this.rows.update((rows) =>
      rows.map((r) => (r.answerId === answerId ? { ...r, score: value } : r)),
    );
  }

  protected save(): void {
    const submissionId = this.gradingId();
    if (!submissionId) return;

    const over = this.rows().find(
      (r) => Number.isNaN(r.score) || r.score < 0 || r.score > r.maxPoints,
    );
    if (over) {
      this.error.set(`Điểm phải từ 0 đến ${over.maxPoints} cho câu "${over.content}".`);
      return;
    }

    const scores: GradeExamAnswerRequest[] = this.rows().map((r) => ({
      answerId: r.answerId,
      score: r.score,
    }));
    this.saving.set(true);
    this.error.set(null);
    this.examsService.grade(this.examId(), submissionId, { scores }).subscribe({
      next: () => {
        this.saving.set(false);
        this.close();
        this.loadSubmissions();
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(err, 'Lưu điểm thất bại.'));
      },
    });
  }
}
