import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { LucideDownload, LucideUpload } from '@lucide/angular';
import { ExamsService } from '../../../core/services/exams.service';
import {
  ImportQuestionError,
  ImportQuestionRequest,
} from '../../../core/models/requests/import-questions.request';
import { Button } from '../../../shared/ui/button/button';
import { Modal } from '../../../shared/ui/modal/modal';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { ImportRow, parseQuestionFile, questionTemplateCsv } from './question-import';

/**
 * Nhập câu hỏi từ file .csv / .json / .xlsx vào MỘT đề đã có. File được đọc ngay trong trình duyệt (không tải lên
 * server), kiểm tra từng dòng và cho xem trước; chỉ khi mọi dòng hợp lệ mới gửi một lần — server ghi tất cả hoặc không.
 */
@Component({
  selector: 'app-question-import-dialog',
  imports: [Modal, Button, LucideUpload, LucideDownload],
  template: `
    <app-modal [open]="open()" title="Nhập câu hỏi từ file" size="lg" (closed)="closed.emit()">
      <div class="space-y-4">
        <div class="space-y-2">
          <label for="import-file" class="block text-sm text-fg"
            >Chọn file (.csv, .json, .xlsx)</label
          >
          <input
            id="import-file"
            type="file"
            accept=".csv,.json,.xlsx"
            (change)="onFile($event)"
            class="block w-full text-sm text-fg file:mr-3 file:rounded-lg file:border file:border-line file:bg-surface-muted file:px-3 file:py-2 file:text-sm file:text-fg"
          />
          <button appButton type="button" variant="ghost" size="sm" (click)="downloadTemplate()">
            <svg lucideDownload [size]="16"></svg>
            Tải file CSV mẫu
          </button>
          <p class="text-xs text-fg-muted">
            CSV/Excel: dòng đầu là tiêu đề
            <code class="rounded bg-surface-muted px-1"
              >type, content, points, optionA…optionF, correct</code
            >
            (correct là chữ cái A–F của đáp án đúng). JSON: mảng câu hỏi cùng cấu trúc khi tạo câu
            hỏi (bỏ trống <code class="rounded bg-surface-muted px-1">order</code> để nối tiếp cuối
            đề). Tối đa 200 câu mỗi lần.
          </p>
        </div>

        @if (parsing()) {
          <p class="text-sm text-fg-muted" role="status">Đang đọc file...</p>
        }

        @if (fatal()) {
          <div
            class="rounded-lg border border-danger-line bg-danger-soft p-3 text-sm text-danger"
            role="alert"
          >
            {{ fatal() }}
          </div>
        }

        @if (rows().length) {
          <p
            class="text-sm"
            [class.text-danger]="invalidCount() > 0"
            [class.text-fg]="invalidCount() === 0"
          >
            {{ rows().length }} câu hỏi ·
            @if (invalidCount() > 0) {
              <strong>{{ invalidCount() }} câu có lỗi</strong> — sửa file rồi chọn lại.
            } @else {
              tất cả đều hợp lệ.
            }
          </p>

          <div class="max-h-72 overflow-auto rounded-lg border border-line">
            <table class="w-full min-w-120 text-left text-sm">
              <thead
                class="sticky top-0 border-b border-line bg-surface text-xs uppercase text-fg-muted"
              >
                <tr>
                  <th scope="col" class="px-3 py-2 font-medium">Dòng</th>
                  <th scope="col" class="px-3 py-2 font-medium">Loại</th>
                  <th scope="col" class="px-3 py-2 font-medium">Nội dung</th>
                  <th scope="col" class="px-3 py-2 font-medium">Điểm</th>
                  <th scope="col" class="px-3 py-2 font-medium">Đúng</th>
                  <th scope="col" class="px-3 py-2 font-medium">Kiểm tra</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-line">
                @for (row of rows(); track row.label) {
                  <tr [class.bg-danger-soft]="row.errors.length > 0">
                    <td class="px-3 py-2 text-fg-muted">{{ row.label }}</td>
                    <td class="px-3 py-2 text-fg-muted">{{ row.preview.type }}</td>
                    <td class="max-w-64 truncate px-3 py-2 text-fg" [title]="row.preview.content">
                      {{ row.preview.content }}
                    </td>
                    <td class="px-3 py-2 text-fg-muted">{{ row.preview.points }}</td>
                    <td class="px-3 py-2 text-fg-muted">{{ row.preview.correct }}</td>
                    <td class="px-3 py-2">
                      @if (row.errors.length) {
                        <ul class="list-disc space-y-0.5 pl-4 text-xs text-danger">
                          @for (message of row.errors; track message) {
                            <li>{{ message }}</li>
                          }
                        </ul>
                      } @else {
                        <span class="text-xs text-ok">Hợp lệ</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }

        @if (submitError()) {
          <div
            class="rounded-lg border border-danger-line bg-danger-soft p-3 text-sm text-danger"
            role="alert"
          >
            {{ submitError() }}
          </div>
        }

        <div class="flex justify-end gap-3 pt-2">
          <button appButton type="button" variant="secondary" (click)="closed.emit()">Hủy</button>
          <button
            appButton
            type="button"
            [disabled]="!canImport() || importing()"
            (click)="importAll()"
          >
            <svg lucideUpload [size]="16"></svg>
            {{ importing() ? 'Đang nhập...' : 'Nhập ' + rows().length + ' câu hỏi' }}
          </button>
        </div>
      </div>
    </app-modal>
  `,
})
export class QuestionImportDialog {
  private readonly examsService = inject(ExamsService);

  readonly open = input(false);
  readonly examId = input.required<string>();

  readonly closed = output<void>();
  /** Số câu đã nhập thành công. */
  readonly imported = output<number>();

  protected readonly rows = signal<ImportRow[]>([]);
  protected readonly fatal = signal<string | null>(null);
  protected readonly parsing = signal(false);
  protected readonly importing = signal(false);
  protected readonly submitError = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (this.open()) untracked(() => this.reset());
    });
  }

  private reset(): void {
    this.rows.set([]);
    this.fatal.set(null);
    this.submitError.set(null);
    this.parsing.set(false);
    this.importing.set(false);
  }

  protected invalidCount(): number {
    return this.rows().filter((r) => r.errors.length > 0).length;
  }

  protected canImport(): boolean {
    return this.rows().length > 0 && this.invalidCount() === 0;
  }

  protected async onFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.reset();
    this.parsing.set(true);
    const result = await parseQuestionFile(file);
    this.parsing.set(false);
    this.rows.set(result.rows);
    this.fatal.set(result.fatal);
    // Cho phép chọn lại đúng file sau khi sửa (sự kiện change không bắn nếu giá trị không đổi).
    input.value = '';
  }

  protected importAll(): void {
    if (!this.canImport()) return;
    const questions = this.rows().map((r) => r.question as ImportQuestionRequest);

    this.importing.set(true);
    this.submitError.set(null);
    this.examsService.addQuestionsBulk(this.examId(), { questions }).subscribe({
      next: (result) => {
        this.importing.set(false);
        this.imported.emit(result.created);
      },
      error: (err) => {
        this.importing.set(false);
        // Server có thể phát hiện thêm lỗi (vd đề đã bị xoá): gắn lỗi theo chỉ số dòng nếu có.
        const errors = (err as { error?: { errors?: ImportQuestionError[] } })?.error?.errors;
        if (Array.isArray(errors) && errors.length) {
          this.rows.update((rows) =>
            rows.map((row, i) => {
              const found = errors.filter((e) => e.index === i + 1).map((e) => e.message);
              return found.length ? { ...row, errors: found, question: null } : row;
            }),
          );
        }
        this.submitError.set(
          apiErrorMessage(err, 'Nhập câu hỏi thất bại. Không có câu nào được thêm.'),
        );
      },
    });
  }

  protected downloadTemplate(): void {
    const blob = new Blob([questionTemplateCsv()], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mau-cau-hoi.csv';
    link.click();
    URL.revokeObjectURL(url);
  }
}
