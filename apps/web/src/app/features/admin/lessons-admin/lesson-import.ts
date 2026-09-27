import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideCircleAlert,
  LucideCircleCheck,
  LucideDownload,
  LucideFolderInput,
  LucideLoaderCircle,
  LucideSave,
  LucideTriangleAlert,
} from '@lucide/angular';
import { ProgressBar } from '../../../shared/ui/progress-bar/progress-bar';
import {
  MAX_DROPPED_FILES,
  TooManyFilesError,
  readDataTransfer,
  readFileList,
  DroppedFolder,
} from './folder-reader';
import { ImportItem, ImportSession } from './import-session';

const BANNER: Record<'ready' | 'blocked' | 'planning' | 'importing' | 'done' | 'failed', string> = {
  planning: 'Đang phân tích…',
  ready: 'Sẵn sàng nhập',
  blocked: 'Có lỗi — không nhập được',
  importing: 'Đang nhập…',
  done: 'Đã nhập (bản nháp)',
  failed: 'Nhập thất bại',
};

/**
 * Nhập bài từ thư mục soạn: kéo cả thư mục (hoặc chọn thư mục) → tự nhận diện lesson.json/words.json/slides.pptx/mp3
 * (audio ghép theo TÊN FILE, không còn audio-map.json) → xem báo cáo từng bài → tải file lên Cloudinary → ghi CSDL,
 * điền URL media vào lesson.
 */
@Component({
  selector: 'app-lesson-import',
  imports: [
    RouterLink,
    ProgressBar,
    LucideArrowLeft,
    LucideCircleAlert,
    LucideCircleCheck,
    LucideDownload,
    LucideFolderInput,
    LucideLoaderCircle,
    LucideSave,
    LucideTriangleAlert,
  ],
  providers: [ImportSession],
  templateUrl: './lesson-import.html',
})
export class LessonImport {
  protected readonly session = inject(ImportSession);
  protected readonly banner = BANNER;
  protected readonly dragging = signal(false);
  protected readonly readError = signal<string | null>(null);
  protected readonly maxFiles = MAX_DROPPED_FILES;

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected onDragLeave(): void {
    this.dragging.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const dt = event.dataTransfer;
    if (!dt) return;
    // `readDataTransfer` lấy entry ĐỒNG BỘ ngay lúc gọi (DataTransfer hết hiệu lực sau handler), phần còn lại mới async.
    void this.ingest(readDataTransfer(dt));
  }

  protected onPick(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;
    try {
      void this.ingest(Promise.resolve(readFileList(input.files)));
    } catch (error) {
      this.readError.set(this.describe(error));
    }
    input.value = '';
  }

  private async ingest(pending: Promise<DroppedFolder>): Promise<void> {
    this.readError.set(null);
    try {
      await this.session.load(await pending);
    } catch (error) {
      this.readError.set(this.describe(error));
    }
  }

  private describe(error: unknown): string {
    return error instanceof TooManyFilesError
      ? `Thư mục có hơn ${MAX_DROPPED_FILES} file — chọn thư mục nhỏ hơn (vd chỉ một vài bài).`
      : 'Không đọc được thư mục. Thử lại bằng nút “Chọn thư mục”.';
  }

  protected toggleSelected(item: ImportItem, event: Event): void {
    item.selected.set((event.target as HTMLInputElement).checked);
  }

  protected setOption(kind: 'overwrite' | 'force', event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (kind === 'overwrite') this.session.overwriteWords.set(checked);
    else this.session.force.set(checked);
    void this.session.planAll();
  }

  protected wordsSummary(item: ImportItem): string {
    const r = item.report();
    return r
      ? `${r.newWords.length} từ mới · ${r.existingWords.length} đã có · ${r.changedWords.length} khác bản cũ`
      : '';
  }
}
