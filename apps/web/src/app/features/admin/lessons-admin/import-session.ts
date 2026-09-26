import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  ImportCommitResult,
  ImportPlanReport,
  ImportUploadItem,
} from '../../../core/models/lesson-import.model';
import { LessonsAdminService } from '../../../core/services/lessons-admin.service';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import {
  DirectoryHandle,
  DroppedFile,
  DroppedFolder,
  WriteBackResult,
  readJsonFile,
  writeBackJson,
} from './folder-reader';
import { ScannedLesson, scanFolder } from './folder-scanner';

export type ItemPhase = 'planning' | 'ready' | 'blocked' | 'importing' | 'done' | 'failed';

/** Trạng thái một bài trong lượt import (mọi trường là signal để giao diện tự cập nhật). */
export class ImportItem {
  readonly phase = signal<ItemPhase>('planning');
  readonly report = signal<ImportPlanReport | null>(null);
  readonly selected = signal(true);
  readonly uploadedCount = signal(0);
  readonly step = signal('');
  readonly error = signal<string | null>(null);
  readonly result = signal<ImportCommitResult | null>(null);
  readonly published = signal(false);
  readonly writeBack = signal<WriteBackResult | null>(null);

  readonly errors = computed(() => this.report()?.issues.filter((i) => i.level === 'error') ?? []);
  readonly warnings = computed(
    () => this.report()?.issues.filter((i) => i.level === 'warning') ?? [],
  );
  readonly totalUploads = computed(() => this.report()?.uploads.length ?? 0);
  readonly percent = computed(() => {
    const total = this.totalUploads();
    return total === 0 ? 0 : Math.round((this.uploadedCount() / total) * 100);
  });

  constructor(readonly scanned: ScannedLesson) {}

  get id(): string {
    return this.scanned.lessonId ?? this.scanned.lessonDir;
  }
}

const UPLOAD_CONCURRENCY = 3;
const UPLOAD_ATTEMPTS = 3;

/**
 * Một lượt import từ thư mục: quét → hỏi server (`plan`) từng bài → tải file (3 luồng, thử lại) → `commit`.
 * Mỗi bài độc lập: bài lỗi không kéo các bài khác xuống. Cung cấp ở cấp component (`providers`).
 */
@Injectable()
export class ImportSession {
  private readonly api = inject(LessonsAdminService);
  private files = new Map<string, File>();
  private rootHandle: DirectoryHandle | null = null;

  readonly items = signal<ImportItem[]>([]);
  readonly scanning = signal(false);
  readonly problems = signal<string[]>([]);
  readonly ignored = signal(0);
  readonly overwriteWords = signal(false);
  readonly force = signal(false);
  readonly running = signal(false);
  readonly canWriteBack = computed(() => this.rootHandle !== null);

  readonly selectable = computed(() =>
    this.items().filter((i) => i.phase() === 'ready' && i.selected()),
  );
  readonly hasFolder = computed(() => this.items().length > 0 || this.problems().length > 0);

  async load(folder: DroppedFolder): Promise<void> {
    this.scanning.set(true);
    this.items.set([]);
    this.problems.set([]);
    this.ignored.set(folder.ignored);
    this.rootHandle = folder.rootHandle;
    this.files = new Map(folder.files.map((f: DroppedFile) => [f.path, f.file]));
    try {
      const jsons = new Map<string, unknown>();
      for (const f of folder.files) {
        if (f.path.toLowerCase().endsWith('.json')) jsons.set(f.path, await readJsonFile(f.file));
      }
      const scan = scanFolder(
        folder.files.map((f) => ({ path: f.path, size: f.size })),
        jsons,
      );
      this.problems.set(scan.problems);
      const items = scan.lessons.map((l) => new ImportItem(l));
      this.items.set(items);
      await this.planAll();
    } finally {
      this.scanning.set(false);
    }
  }

  /** Hỏi lại server cho mọi bài chưa nhập (sau khi đổi tuỳ chọn ghi đè/force). */
  async planAll(): Promise<void> {
    const pending = this.items().filter((i) => i.phase() !== 'done' && i.phase() !== 'importing');
    await Promise.all(pending.map((item) => this.plan(item)));
  }

  private async plan(item: ImportItem): Promise<void> {
    item.phase.set('planning');
    item.error.set(null);
    try {
      const report = await firstValueFrom(this.api.plan(this.bundleOf(item)));
      item.report.set(report);
      // Lỗi ở bước quét (vd thiếu audio-map) chỉ là cảnh báo; lỗi thật do server báo mới chặn.
      item.phase.set(report.ok ? 'ready' : 'blocked');
      if (!report.ok) item.selected.set(false);
      else if (!item.selected()) item.selected.set(true);
    } catch (error) {
      item.error.set(apiErrorMessage(error, 'Không phân tích được gói bài học.'));
      item.phase.set('blocked');
      item.selected.set(false);
    }
  }

  private bundleOf(item: ImportItem) {
    return {
      ...item.scanned.bundle,
      overwriteWords: this.overwriteWords(),
      force: this.force(),
    };
  }

  /** Nhập tuần tự mọi bài đã chọn và sẵn sàng. */
  async importSelected(): Promise<void> {
    this.running.set(true);
    try {
      for (const item of this.selectable()) await this.importItem(item);
    } finally {
      this.running.set(false);
    }
  }

  async importItem(item: ImportItem): Promise<void> {
    const report = item.report();
    if (!report?.ok) return;
    item.phase.set('importing');
    item.error.set(null);
    item.uploadedCount.set(0);
    try {
      const uploaded: Record<string, Awaited<ReturnType<ImportSession['uploadOne']>>> = {};
      item.step.set('Tải file lên Cloudinary…');
      const queue = [...report.uploads];
      const worker = async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          uploaded[next.path] = await this.uploadOne(next, report.lessonId as string);
          item.uploadedCount.update((n) => n + 1);
        }
      };
      await Promise.all(Array.from({ length: Math.min(UPLOAD_CONCURRENCY, queue.length) }, worker));

      item.step.set('Ghi vào cơ sở dữ liệu…');
      const result = await firstValueFrom(this.api.commit({ ...this.bundleOf(item), uploaded }));
      item.result.set(result);
      item.step.set('');
      item.phase.set('done');
    } catch (error) {
      item.error.set(apiErrorMessage(error, 'Nhập bài thất bại.'));
      item.step.set('');
      item.phase.set('failed');
    }
  }

  /** Thử lại một bài lỗi (tải lại các file; Cloudinary ghi đè bản đã có nên chạy lại an toàn). */
  retry(item: ImportItem): Promise<void> {
    return this.plan(item).then(() =>
      item.phase() === 'ready' ? this.importItem(item) : undefined,
    );
  }

  private async uploadOne(item: ImportUploadItem, lessonId: string) {
    const { path, kind, folder, name } = item;
    const file = this.files.get(path);
    if (!file) throw new Error(`Không còn file "${path}" (thư mục đã đổi?) — kéo lại thư mục.`);
    let lastError: unknown;
    for (let attempt = 1; attempt <= UPLOAD_ATTEMPTS; attempt++) {
      try {
        return await firstValueFrom(
          this.api.uploadFile(file, file.name, lessonId, kind, { folder, name }),
        );
      } catch (error) {
        lastError = error;
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
    throw new Error(`${path}: ${apiErrorMessage(lastError, 'tải lên thất bại')}`);
  }

  async publish(item: ImportItem): Promise<void> {
    const result = item.result();
    if (!result) return;
    try {
      await firstValueFrom(this.api.setStatus(result.lessonId, 'published'));
      item.published.set(true);
    } catch (error) {
      item.error.set(apiErrorMessage(error, 'Không đăng được bài.'));
    }
  }

  /** `lesson.json` đã điền media dưới dạng file tải về. */
  downloadLesson(item: ImportItem): void {
    const result = item.result();
    if (!result) return;
    const blob = new Blob([`${JSON.stringify(result.lesson, null, 2)}\n`], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${result.lessonId}-lesson.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async writeBackToFolder(item: ImportItem): Promise<void> {
    const result = item.result();
    if (!result) return;
    item.writeBack.set(
      await writeBackJson(this.rootHandle, item.scanned.lessonPath, result.lesson),
    );
  }

  reset(): void {
    this.items.set([]);
    this.problems.set([]);
    this.files.clear();
    this.rootHandle = null;
  }
}
