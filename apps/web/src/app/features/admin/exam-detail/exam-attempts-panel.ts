import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { LucideRotateCcw, LucideSearch } from '@lucide/angular';
import { ExamsService } from '../../../core/services/exams.service';
import { ExamAttemptRow, ExamAvailability } from '../../../core/models/exam.model';
import { Badge, BadgeTone } from '../../../shared/ui/badge/badge';
import { Button } from '../../../shared/ui/button/button';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { ConfirmService } from '../../../shared/ui/confirm-dialog/confirm.service';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { pagedList } from '../../../core/utils/paged-list';

const STATUS: Record<ExamAvailability, { label: string; tone: BadgeTone }> = {
  open: { label: 'Còn lượt', tone: 'ok' },
  no_attempts_left: { label: 'Hết lượt', tone: 'warn' },
  closed: { label: 'Đã đóng', tone: 'danger' },
  not_open: { label: 'Chưa mở', tone: 'neutral' },
};

/** Tab "Lượt làm bài": mỗi học sinh của lớp đã dùng bao nhiêu lượt, điểm cao nhất, và nút "Mở lại". */
@Component({
  selector: 'app-exam-attempts-panel',
  imports: [DatePipe, Badge, Button, Pagination, StateBlock, LucideRotateCcw, LucideSearch],
  template: `
    <div class="space-y-4">
      <div class="relative w-full max-w-md">
        <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle">
          <svg lucideSearch [size]="18"></svg>
        </span>
        <input
          type="search"
          aria-label="Tìm học sinh theo tên hoặc email"
          [value]="list.keyword()"
          (input)="onKeyword($event)"
          placeholder="Tìm học sinh..."
          class="w-full rounded-lg border border-line bg-surface py-2.5 pl-10 pr-4 text-sm text-fg placeholder:text-fg-subtle focus:outline-none focus:ring-2 focus:ring-brand"
        />
      </div>

      @if (notice()) {
        <div class="rounded-lg border border-ok-line bg-ok-soft p-3 text-sm text-ok" role="status">
          {{ notice() }}
        </div>
      }

      @if (list.loading() || list.error()) {
        <app-state-block
          [loading]="list.loading()"
          [error]="list.error()"
          loadingText="Đang tải lượt làm bài..."
          (retry)="list.reload()"
        />
      } @else if (!list.items().length) {
        <app-state-block
          [empty]="true"
          [emptyText]="list.keyword() ? 'Không có học sinh phù hợp.' : 'Lớp chưa có học sinh nào.'"
        />
      } @else {
        <div class="overflow-x-auto rounded-xl border border-line bg-surface">
          <table class="w-full min-w-180 text-left text-sm">
            <thead class="border-b border-line text-xs uppercase text-fg-muted">
              <tr>
                <th scope="col" class="px-4 py-3 font-medium">Học sinh</th>
                <th scope="col" class="px-4 py-3 font-medium">Đã dùng / Tối đa</th>
                <th scope="col" class="px-4 py-3 font-medium">Điểm cao nhất</th>
                <th scope="col" class="px-4 py-3 font-medium">Trạng thái</th>
                <th scope="col" class="px-4 py-3 font-medium">Nộp lần cuối</th>
                <th scope="col" class="px-4 py-3 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-line">
              @for (row of list.items(); track row.student.id) {
                <tr class="hover:bg-surface-muted">
                  <td class="px-4 py-3 text-fg">
                    {{ row.student.fullName }}
                    <span class="block text-xs text-fg-muted">{{ row.student.email }}</span>
                  </td>
                  <td class="px-4 py-3 text-fg">
                    {{ row.attemptsUsed }} / {{ row.attemptsAllowed }}
                  </td>
                  <td class="px-4 py-3 text-fg">{{ row.bestScore ?? '—' }}</td>
                  <td class="px-4 py-3">
                    <app-badge [tone]="status(row).tone">{{ status(row).label }}</app-badge>
                  </td>
                  <td class="px-4 py-3 text-fg-muted">
                    {{
                      row.lastSubmittedAt ? (row.lastSubmittedAt | date: 'HH:mm dd/MM/yyyy') : '—'
                    }}
                  </td>
                  <td class="px-4 py-3 text-right">
                    <button
                      appButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      [attr.aria-disabled]="reopening() === row.student.id"
                      (click)="reopen(row)"
                    >
                      <svg lucideRotateCcw [size]="14"></svg>
                      Mở lại
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pagination
          [page]="list.page()"
          [totalPages]="list.totalPages()"
          (pageChange)="list.load($event)"
        />
      }
    </div>
  `,
})
export class ExamAttemptsPanel {
  private readonly examsService = inject(ExamsService);
  private readonly confirm = inject(ConfirmService);

  readonly examId = input.required<string>();

  protected readonly list = pagedList<ExamAttemptRow>({
    fetch: (params) => this.examsService.attempts(this.examId(), params),
    errorText: 'Không tải được lượt làm bài.',
    pageSize: 15,
  });
  protected readonly notice = signal<string | null>(null);
  /** Id học sinh đang được mở lại (chặn bấm đúp — mỗi lần bấm cộng thêm một lượt). */
  protected readonly reopening = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.examId();
      untracked(() => this.list.load(1));
    });
  }

  protected onKeyword(event: Event): void {
    this.list.setKeyword((event.target as HTMLInputElement).value);
  }

  protected status(row: ExamAttemptRow) {
    return STATUS[row.availability];
  }

  protected async reopen(row: ExamAttemptRow): Promise<void> {
    if (this.reopening()) return;
    const accepted = await this.confirm.ask({
      title: `Mở lại đề cho ${row.student.fullName}?`,
      message:
        'Học sinh được cấp thêm đúng 1 lượt làm bài (lịch sử các lượt cũ được giữ nguyên) và bỏ qua giới hạn thời gian mở/đóng đề.',
      confirmLabel: 'Cấp thêm 1 lượt',
    });
    if (!accepted) return;

    this.reopening.set(row.student.id);
    this.notice.set(null);
    this.examsService.reopen(this.examId(), row.student.id).subscribe({
      next: (result) => {
        this.reopening.set(null);
        this.notice.set(
          `Đã cấp thêm 1 lượt cho ${row.student.fullName} (${result.attemptsUsed}/${result.attemptsAllowed} lượt).`,
        );
        this.list.reload();
      },
      error: (err) => {
        this.reopening.set(null);
        this.list.error.set(apiErrorMessage(err, 'Mở lại đề thất bại.'));
      },
    });
  }
}
