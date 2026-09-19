import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { LucideFileSpreadsheet, LucideTrash2 } from '@lucide/angular';
import { ExamsService } from '../../../core/services/exams.service';
import {
  ExamDetail,
  ExamQuestionOption,
  ExamQuestionOptionForStudent,
  ExamQuestionType,
} from '../../../core/models/exam.model';
import {
  CreateExamQuestionRequest,
  ExamQuestionOptionInput,
} from '../../../core/models/requests/create-exam-question.request';
import { Badge } from '../../../shared/ui/badge/badge';
import { Button } from '../../../shared/ui/button/button';
import { Card } from '../../../shared/ui/card/card';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { QuestionImportDialog } from './question-import-dialog';

const blankOptions = (): ExamQuestionOptionInput[] => [
  { content: '', isCorrect: true },
  { content: '', isCorrect: false },
];

/** Tab "Câu hỏi" của một đề: danh sách, thêm từng câu, và nhập hàng loạt từ file. */
@Component({
  selector: 'app-exam-questions-panel',
  imports: [Badge, Button, Card, QuestionImportDialog, LucideTrash2, LucideFileSpreadsheet],
  template: `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-base font-semibold text-fg">Câu hỏi ({{ exam().questions.length }})</h2>
        <button
          appButton
          type="button"
          variant="secondary"
          size="sm"
          (click)="importOpen.set(true)"
        >
          <svg lucideFileSpreadsheet [size]="16"></svg>
          Nhập từ file
        </button>
      </div>

      @if (!exam().questions.length) {
        <p class="text-sm text-fg-muted">Đề chưa có câu hỏi nào.</p>
      }
      <div class="space-y-2">
        @for (question of exam().questions; track question.id) {
          <div class="rounded-lg border border-line bg-surface p-3 text-sm">
            <p class="text-fg">
              {{ question.order }}. {{ question.content }}
              <app-badge class="ml-1">{{
                question.type === 'multiple_choice' ? 'Trắc nghiệm' : 'Tự luận'
              }}</app-badge>
              <span class="ml-1 text-xs text-fg-subtle">{{ question.points }} điểm</span>
            </p>
            @if (question.type === 'multiple_choice') {
              <ul class="mt-1.5 space-y-0.5 pl-4 text-xs text-fg-muted">
                @for (option of question.options; track option.id) {
                  <li [class.text-ok]="isCorrect(option)" [class.font-medium]="isCorrect(option)">
                    {{ option.content }} {{ isCorrect(option) ? '(Đúng)' : '' }}
                  </li>
                }
              </ul>
            }
          </div>
        }
      </div>

      <app-card>
        <h3 class="mb-3 text-sm font-semibold text-fg">Thêm câu hỏi</h3>
        <div class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label for="question-type" class="mb-1 block text-xs text-fg-muted"
                >Loại câu hỏi</label
              >
              <select
                id="question-type"
                [value]="form().type"
                (change)="onType($event)"
                class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-brand"
              >
                <option value="multiple_choice">Trắc nghiệm</option>
                <option value="essay">Tự luận</option>
              </select>
            </div>
            <div>
              <label for="question-order" class="mb-1 block text-xs text-fg-muted">Thứ tự</label>
              <input
                id="question-order"
                type="number"
                min="1"
                [value]="form().order"
                (input)="onNumber('order', $event)"
                class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </div>
          </div>
          <div>
            <label for="question-content" class="mb-1 block text-xs text-fg-muted"
              >Nội dung câu hỏi</label
            >
            <input
              id="question-content"
              type="text"
              [value]="form().content"
              (input)="onContent($event)"
              class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>
          <div>
            <label for="question-points" class="mb-1 block text-xs text-fg-muted"
              >Điểm của câu</label
            >
            <input
              id="question-points"
              type="number"
              min="0"
              [value]="form().points"
              (input)="onNumber('points', $event)"
              class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          @if (form().type === 'multiple_choice') {
            <fieldset class="space-y-2">
              <legend class="mb-1 text-xs text-fg-muted">
                Các lựa chọn — chọn nút tròn ở đáp án đúng
              </legend>
              @for (option of form().options; track $index) {
                <div class="flex items-center gap-2">
                  <input
                    type="radio"
                    name="correctOption"
                    [attr.aria-label]="'Lựa chọn ' + ($index + 1) + ' là đáp án đúng'"
                    [checked]="option.isCorrect"
                    (change)="setCorrect($index)"
                  />
                  <input
                    type="text"
                    [attr.aria-label]="'Nội dung lựa chọn ' + ($index + 1)"
                    [value]="option.content"
                    (input)="onOption($index, $event)"
                    placeholder="Nội dung lựa chọn"
                    class="flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg placeholder:text-fg-subtle focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                  <button
                    type="button"
                    (click)="removeOption($index)"
                    [attr.aria-label]="'Xóa lựa chọn ' + ($index + 1)"
                    class="rounded-lg p-2 text-fg-subtle hover:bg-danger-soft hover:text-danger"
                  >
                    <svg lucideTrash2 [size]="14"></svg>
                  </button>
                </div>
              }
              <button
                type="button"
                (click)="addOption()"
                class="text-xs text-brand-text hover:underline"
              >
                + Thêm lựa chọn
              </button>
            </fieldset>
          }

          @if (error()) {
            <div
              class="rounded-lg border border-danger-line bg-danger-soft p-3 text-sm text-danger"
              role="alert"
            >
              {{ error() }}
            </div>
          }

          <button appButton type="button" [block]="true" (click)="add()" [disabled]="saving()">
            {{ saving() ? 'Đang lưu...' : 'Thêm câu hỏi' }}
          </button>
        </div>
      </app-card>
    </div>

    <app-question-import-dialog
      [open]="importOpen()"
      [examId]="exam().id"
      (closed)="importOpen.set(false)"
      (imported)="onImported()"
    />
  `,
})
export class ExamQuestionsPanel {
  private readonly examsService = inject(ExamsService);

  readonly exam = input.required<ExamDetail>();
  /** Có câu hỏi mới được thêm (từng câu hoặc nhập hàng loạt) — trang cha nạp lại đề. */
  readonly changed = output<void>();

  /** Thứ tự đề nghị: ngay sau câu cuối hiện có. */
  protected readonly nextOrder = computed(
    () => Math.max(0, ...this.exam().questions.map((q) => q.order)) + 1,
  );

  protected readonly form = signal<CreateExamQuestionRequest>({
    type: 'multiple_choice',
    content: '',
    points: 10,
    order: 1,
    options: blankOptions(),
  });
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly importOpen = signal(false);

  private orderTouched = false;

  constructor() {
    // Giữ ô "Thứ tự" theo câu cuối cho tới khi người dùng tự sửa.
    effect(() => {
      const next = this.nextOrder();
      untracked(() => {
        if (!this.orderTouched) this.form.update((f) => ({ ...f, order: next }));
      });
    });
  }

  /** Màn admin luôn nhận option đầy đủ (có isCorrect) — helper để template khỏi cần ép kiểu. */
  protected isCorrect(option: ExamQuestionOption | ExamQuestionOptionForStudent): boolean {
    return (option as ExamQuestionOption).isCorrect === true;
  }

  protected onType(event: Event): void {
    const type = (event.target as HTMLSelectElement).value as ExamQuestionType;
    this.form.update((f) => ({ ...f, type }));
  }

  protected onContent(event: Event): void {
    const content = (event.target as HTMLInputElement).value;
    this.form.update((f) => ({ ...f, content }));
  }

  protected onNumber(field: 'points' | 'order', event: Event): void {
    if (field === 'order') this.orderTouched = true;
    const value = Number((event.target as HTMLInputElement).value);
    this.form.update((f) => ({ ...f, [field]: value }));
  }

  protected onOption(index: number, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.form.update((f) => ({
      ...f,
      options: (f.options ?? []).map((o, i) => (i === index ? { ...o, content: value } : o)),
    }));
  }

  protected setCorrect(index: number): void {
    this.form.update((f) => ({
      ...f,
      options: (f.options ?? []).map((o, i) => ({ ...o, isCorrect: i === index })),
    }));
  }

  protected addOption(): void {
    this.form.update((f) => ({
      ...f,
      options: [...(f.options ?? []), { content: '', isCorrect: false }],
    }));
  }

  protected removeOption(index: number): void {
    this.form.update((f) => ({ ...f, options: (f.options ?? []).filter((_, i) => i !== index) }));
  }

  protected add(): void {
    const dto = this.form();
    if (!dto.content.trim()) {
      this.error.set('Vui lòng nhập nội dung câu hỏi.');
      return;
    }
    const filled = (dto.options ?? []).filter((o) => o.content.trim());
    if (dto.type === 'multiple_choice') {
      const correct = filled.filter((o) => o.isCorrect).length;
      if (filled.length < 2 || correct !== 1) {
        this.error.set('Câu trắc nghiệm cần ít nhất 2 lựa chọn có nội dung và đúng 1 đáp án đúng.');
        return;
      }
    }

    const payload: CreateExamQuestionRequest =
      dto.type === 'multiple_choice'
        ? { ...dto, content: dto.content.trim(), options: filled }
        : { type: dto.type, content: dto.content.trim(), points: dto.points, order: dto.order };

    this.saving.set(true);
    this.error.set(null);
    this.examsService.addQuestion(this.exam().id, payload).subscribe({
      next: () => {
        this.saving.set(false);
        this.form.set({ ...dto, content: '', options: blankOptions(), order: dto.order + 1 });
        this.orderTouched = false;
        this.changed.emit();
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(err, 'Thêm câu hỏi thất bại.'));
      },
    });
  }

  protected onImported(): void {
    this.importOpen.set(false);
    this.orderTouched = false;
    this.changed.emit();
  }
}
