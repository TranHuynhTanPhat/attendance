import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { ExamsService } from '../../../core/services/exams.service';
import { Exam } from '../../../core/models/exam.model';
import { Class } from '../../../core/models/class.model';
import { Topic } from '../../../core/models/topic.model';
import { CreateExamRequest } from '../../../core/models/requests/create-exam.request';
import { Button } from '../../../shared/ui/button/button';
import { Modal } from '../../../shared/ui/modal/modal';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { fromDatetimeLocal, toDatetimeLocal } from '../../../core/utils/date.util';

/** Trạng thái form (chuỗi thô của các ô nhập) — chỉ đổi sang `CreateExamRequest` khi gửi. */
interface FormState {
  title: string;
  description: string;
  classId: string;
  topicIds: string[];
  maxAttempts: string;
  openAt: string;
  closeAt: string;
}

const MAX_ATTEMPTS_LIMIT = 10;

/** Hộp thoại tạo/sửa đề kiểm tra: tiêu đề, lớp, topic, số lượt làm tối đa và giới hạn thời gian. */
@Component({
  selector: 'app-exam-form-modal',
  imports: [Modal, Button],
  template: `
    <app-modal
      [open]="open()"
      [title]="exam() ? 'Sửa đề kiểm tra' : 'Tạo đề kiểm tra'"
      (closed)="closed.emit()"
    >
      <form (submit)="$event.preventDefault(); submit()" class="space-y-4">
        <div>
          <label for="exam-title" class="mb-1.5 block text-sm text-fg">Tiêu đề</label>
          <input
            id="exam-title"
            type="text"
            [value]="form().title"
            (input)="onText('title', $event)"
            class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-brand"
          />
        </div>

        <div>
          <label for="exam-description" class="mb-1.5 block text-sm text-fg">Mô tả</label>
          <input
            id="exam-description"
            type="text"
            [value]="form().description"
            (input)="onText('description', $event)"
            class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-brand"
          />
        </div>

        <div>
          <label for="exam-class" class="mb-1.5 block text-sm text-fg">Lớp học</label>
          <select
            id="exam-class"
            [value]="form().classId"
            (change)="onText('classId', $event)"
            class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-brand"
          >
            @for (cls of classes(); track cls.id) {
              <option [value]="cls.id" [selected]="cls.id === form().classId">
                {{ cls.name }}
              </option>
            }
          </select>
          @if (exam()) {
            <p class="mt-1 text-xs text-fg-muted">Không đổi được lớp khi đề đã có bài nộp.</p>
          }
        </div>

        <fieldset>
          <legend class="mb-1.5 text-sm text-fg">Topic (chọn ít nhất 1)</legend>
          <div class="max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-line p-3">
            @for (topic of topics(); track topic.id) {
              <label class="flex items-center gap-2 text-sm text-fg">
                <input
                  type="checkbox"
                  [checked]="form().topicIds.includes(topic.id)"
                  (change)="toggleTopic(topic.id, $event)"
                />
                {{ topic.name }}
              </label>
            }
          </div>
        </fieldset>

        <div>
          <label for="exam-max-attempts" class="mb-1.5 block text-sm text-fg">
            Số lượt làm bài tối đa
          </label>
          <input
            id="exam-max-attempts"
            type="number"
            min="1"
            [max]="maxAttemptsLimit"
            [value]="form().maxAttempts"
            (input)="onText('maxAttempts', $event)"
            class="w-28 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-brand"
          />
          <p class="mt-1 text-xs text-fg-muted">
            Điểm ghi vào bảng điểm là lượt cao nhất. Có thể mở lại thêm lượt cho từng học sinh.
          </p>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label for="exam-open-at" class="mb-1.5 block text-sm text-fg">Mở đề lúc</label>
            <input
              id="exam-open-at"
              type="datetime-local"
              [value]="form().openAt"
              (input)="onText('openAt', $event)"
              class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>
          <div>
            <label for="exam-close-at" class="mb-1.5 block text-sm text-fg">Đóng đề lúc</label>
            <input
              id="exam-close-at"
              type="datetime-local"
              [value]="form().closeAt"
              (input)="onText('closeAt', $event)"
              class="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>
        </div>
        <p class="-mt-2 text-xs text-fg-muted">
          Để trống nếu không giới hạn thời gian. Học sinh được mở lại sẽ bỏ qua giới hạn này.
        </p>

        @if (formError()) {
          <div
            class="rounded-lg border border-danger-line bg-danger-soft p-3 text-sm text-danger"
            role="alert"
          >
            {{ formError() }}
          </div>
        }

        <div class="flex justify-end gap-3 pt-2">
          <button appButton type="button" variant="secondary" (click)="closed.emit()">Hủy</button>
          <button appButton type="submit" [disabled]="submitting()">
            {{ submitting() ? 'Đang lưu...' : exam() ? 'Lưu' : 'Tạo' }}
          </button>
        </div>
      </form>
    </app-modal>
  `,
})
export class ExamFormModal {
  private readonly examsService = inject(ExamsService);

  readonly open = input(false);
  /** Đề đang sửa; null = tạo mới. */
  readonly exam = input<Exam | null>(null);
  readonly classes = input<Class[]>([]);
  readonly topics = input<Topic[]>([]);

  readonly closed = output<void>();
  readonly saved = output<Exam>();

  protected readonly maxAttemptsLimit = MAX_ATTEMPTS_LIMIT;
  protected readonly form = signal<FormState>(this.emptyForm());
  protected readonly formError = signal<string | null>(null);
  protected readonly submitting = signal(false);

  constructor() {
    // Mỗi lần mở lại: nạp lại form từ đề đang sửa (hoặc rỗng) — không giữ dữ liệu của lần mở trước.
    effect(() => {
      if (this.open()) untracked(() => this.reset());
    });
  }

  private emptyForm(): FormState {
    return {
      title: '',
      description: '',
      classId: '',
      topicIds: [],
      maxAttempts: '1',
      openAt: '',
      closeAt: '',
    };
  }

  private reset(): void {
    const exam = this.exam();
    this.formError.set(null);
    this.form.set(
      exam
        ? {
            title: exam.title,
            description: exam.description ?? '',
            classId: exam.class.id,
            topicIds: exam.topics.map((t) => t.id),
            maxAttempts: String(exam.maxAttempts),
            openAt: toDatetimeLocal(exam.openAt),
            closeAt: toDatetimeLocal(exam.closeAt),
          }
        : { ...this.emptyForm(), classId: this.classes()[0]?.id ?? '' },
    );
  }

  protected onText(field: keyof FormState, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.form.update((f) => ({ ...f, [field]: value }));
  }

  protected toggleTopic(topicId: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.form.update((f) => ({
      ...f,
      topicIds: checked ? [...f.topicIds, topicId] : f.topicIds.filter((id) => id !== topicId),
    }));
  }

  /** Lỗi của form (chuỗi tiếng Việt) hoặc null nếu hợp lệ. */
  protected validate(f: FormState): string | null {
    if (!f.title.trim() || !f.classId || f.topicIds.length === 0) {
      return 'Vui lòng nhập tiêu đề, chọn lớp và ít nhất 1 topic.';
    }
    const attempts = Number(f.maxAttempts);
    if (!Number.isInteger(attempts) || attempts < 1 || attempts > MAX_ATTEMPTS_LIMIT) {
      return `Số lượt làm bài phải là số nguyên từ 1 đến ${MAX_ATTEMPTS_LIMIT}.`;
    }
    const openAt = fromDatetimeLocal(f.openAt);
    const closeAt = fromDatetimeLocal(f.closeAt);
    if (openAt && closeAt && new Date(closeAt) <= new Date(openAt)) {
      return 'Thời điểm đóng đề phải sau thời điểm mở đề.';
    }
    return null;
  }

  protected submit(): void {
    const f = this.form();
    const error = this.validate(f);
    if (error) {
      this.formError.set(error);
      return;
    }

    const current = this.exam();
    const description = f.description.trim();
    const payload: CreateExamRequest = {
      title: f.title.trim(),
      // Khi sửa gửi cả chuỗi rỗng để XOÁ mô tả; khi tạo mới bỏ trống thì không gửi.
      description: current ? description : description || undefined,
      classId: f.classId,
      topicIds: f.topicIds,
      maxAttempts: Number(f.maxAttempts),
      // null = xoá giới hạn (khi sửa); khi tạo mới server coi null như không giới hạn.
      openAt: fromDatetimeLocal(f.openAt),
      closeAt: fromDatetimeLocal(f.closeAt),
    };

    this.submitting.set(true);
    this.formError.set(null);
    const request = current
      ? this.examsService.update(current.id, payload)
      : this.examsService.create(payload);
    request.subscribe({
      next: (exam) => {
        this.submitting.set(false);
        this.saved.emit(exam);
      },
      error: (err) => {
        this.submitting.set(false);
        this.formError.set(apiErrorMessage(err, 'Lưu đề kiểm tra thất bại. Vui lòng thử lại.'));
      },
    });
  }
}
