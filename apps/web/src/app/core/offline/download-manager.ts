import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable, firstValueFrom } from 'rxjs';
import { ContentService } from '../content/content.service';
import { CONTENT_VERSION } from '../content/content.version';
import { ContentError } from '../content/content.validator';
import { LessonSummary } from '../models/learning/content.model';
import { AuthService } from '../auth/auth.service';
import { AssetRef, contentKey, isApiContentUrl, isContentUrl } from './asset-refs';
import { isNetworkDown } from './network-errors';
import { OfflineStore, OfflineStoreError, PackMeta } from './offline-store';

export type PackStatus = 'none' | 'downloading' | 'ready' | 'outdated';
/** Vì sao một lần tải thất bại — giao diện tự chọn câu chữ theo mã này. */
export type DownloadFailure = 'network' | 'storage' | 'invalid';

export interface DownloadProgress {
  done: number;
  total: number;
  bytes: number;
}

class InvalidAssetError extends Error {}
class NetworkDownError extends Error {}

const packId = (lessonId: string) => `lesson:${lessonId}`;
const mockPackId = (testId: string) => `mock:${testId}`;
const without = <T>(record: Record<string, T>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
// API nội dung không nhận tham số lạ (`v`) nên chỉ gắn phiên bản cho file tĩnh.
const withVersion = (url: string) =>
  isContentUrl(url) && !isApiContentUrl(url) ? `${url}?v=${CONTENT_VERSION}` : url;
/** Khoá lưu: nội dung bỏ query `?v=`; URL âm thanh ngoài giữ NGUYÊN (query có thể là chữ ký bắt buộc). */
const storageKey = (url: string) => (isContentUrl(url) ? contentKey(url) : url);

/** Rewrite catch-all của hosting trả HTML 200 cho file không tồn tại: coi đó là lỗi, đừng lưu HTML làm "nội dung". */
function looksValid(url: string, contentType: string | null): boolean {
  const type = (contentType ?? '').toLowerCase();
  if (type.includes('text/html')) return false;
  return contentKey(url).endsWith('.json') ? type.includes('json') : true;
}

function classify(error: unknown): DownloadFailure {
  if (error instanceof OfflineStoreError) return 'storage';
  if (error instanceof InvalidAssetError || error instanceof ContentError) return 'invalid';
  if (error instanceof HttpErrorResponse)
    return isNetworkDown(error.status) ? 'network' : 'invalid';
  return 'network'; // fetch() ném TypeError khi mất mạng
}

/**
 * Quản lý gói ngoại tuyến theo BÀI (`lesson:{id}`) và theo ĐỀ THI THỬ (`mock:{id}`). Mỗi gói = các file cần để học trọn
 * bài / làm trọn đề không mạng (xem `lessonAssetRefs`, `mockAssetRefs`),
 * lưu vào `OfflineStore` cùng một bản kê (`PackMeta`) — bản kê mới là nguồn sự thật cho trạng thái "đã tải".
 * Trạng thái: none · downloading · ready · outdated (nội dung đã đổi phiên bản kể từ lúc tải).
 * Đọc nội dung ngoại tuyến do `offlineContentInterceptor` lo; âm thanh do `audioSrc`.
 */
@Injectable({ providedIn: 'root' })
export class DownloadManager {
  private readonly store = inject(OfflineStore);
  private readonly content = inject(ContentService);
  private readonly auth = inject(AuthService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly packs = signal<Record<string, PackMeta>>({});
  private readonly running = signal<Record<string, DownloadProgress>>({});
  private readonly failures = signal<Record<string, DownloadFailure>>({});
  private readonly controllers = new Map<string, AbortController>();
  private readonly objectUrls = new Map<string, string>();
  private tail: Promise<void> = Promise.resolve();

  /** Đã đọc xong danh sách gói từ kho. */
  readonly ready = signal(false);
  /** false khi không dùng được kho (IndexedDB bị chặn, vd một số chế độ riêng tư) → ẩn nút tải. */
  readonly available = signal(true);
  /** Kết quả `navigator.storage.persist()`; null = chưa hỏi/không hỗ trợ. */
  readonly persisted = signal<boolean | null>(null);

  readonly packCount = computed(() => Object.keys(this.packs()).length);
  readonly totalBytes = computed(() =>
    Object.values(this.packs()).reduce((sum, p) => sum + p.bytes, 0),
  );
  readonly anyRunning = computed(() => Object.keys(this.running()).length > 0);
  private readonly downloadedUrls = computed(
    () => new Set(Object.values(this.packs()).flatMap((p) => p.urls)),
  );

  /** Xong khi đã đọc kho. `audioSrc` phải đợi: manager được tạo lười ở lần phát âm đầu tiên nên lúc đó chưa biết gói nào đã tải. */
  private readonly loaded: Promise<void>;

  constructor() {
    if (this.isBrowser) {
      this.loaded = this.load();
    } else {
      this.loaded = Promise.resolve();
      this.ready.set(true);
    }
  }

  statusOf(lessonId: string): PackStatus {
    return this.statusById(packId(lessonId));
  }

  progressOf(lessonId: string): DownloadProgress | null {
    return this.running()[packId(lessonId)] ?? null;
  }

  failureOf(lessonId: string): DownloadFailure | null {
    return this.failures()[packId(lessonId)] ?? null;
  }

  bytesOf(lessonId: string): number {
    return this.packs()[packId(lessonId)]?.bytes ?? 0;
  }

  // ── Đề thi thử: cùng cơ chế, gói `mock:{id}` ──
  statusOfMock(testId: string): PackStatus {
    return this.statusById(mockPackId(testId));
  }

  progressOfMock(testId: string): DownloadProgress | null {
    return this.running()[mockPackId(testId)] ?? null;
  }

  failureOfMock(testId: string): DownloadFailure | null {
    return this.failures()[mockPackId(testId)] ?? null;
  }

  bytesOfMock(testId: string): number {
    return this.packs()[mockPackId(testId)]?.bytes ?? 0;
  }

  private statusById(id: string): PackStatus {
    if (this.running()[id]) return 'downloading';
    const pack = this.packs()[id];
    if (!pack) return 'none';
    return pack.version === CONTENT_VERSION ? 'ready' : 'outdated';
  }

  /** Trạng thái gộp của một cấp: đủ bài → ready; có bài đang tải → downloading; có bài cũ → outdated; còn lại none. */
  levelStatus(lessons: readonly Pick<LessonSummary, 'id'>[]): PackStatus {
    const statuses = lessons.map((l) => this.statusOf(l.id));
    if (statuses.includes('downloading')) return 'downloading';
    if (statuses.length > 0 && statuses.every((s) => s === 'ready')) return 'ready';
    if (statuses.includes('outdated')) return 'outdated';
    return 'none';
  }

  /**
   * Tải (hoặc cập nhật) một bài. Các lần tải xếp hàng chạy TUẦN TỰ: hai bài dùng chung `index.json`/file từ vựng nên
   * chạy song song thì bên lỗi dọn file mới thêm có thể xoá mất file bên kia đang cần. Gọi khi bài đã đang tải/xếp
   * hàng là no-op; huỷ bằng `cancel` (cả khi còn đang chờ).
   */
  download(lessonId: string): Promise<void> {
    return this.enqueue(packId(lessonId), () => this.content.lessonAssets(lessonId));
  }

  /** Tải (hoặc cập nhật) một đề thi thử để làm được khi không có mạng. Cùng hàng đợi/cơ chế với `download`. */
  downloadMock(testId: string): Promise<void> {
    return this.enqueue(mockPackId(testId), () => this.content.mockTestAssets(testId));
  }

  private enqueue(id: string, assets: () => Observable<AssetRef[]>): Promise<void> {
    if (this.running()[id] || !this.isBrowser) return Promise.resolve();
    const controller = new AbortController();
    this.controllers.set(id, controller);
    this.setRunning(id, { done: 0, total: 0, bytes: 0 });
    this.setFailure(id, null);
    const job = this.tail.then(() => this.run(id, assets, controller));
    this.tail = job;
    return job;
  }

  /** Chạy một lần tải; KHÔNG bao giờ ném lỗi (lỗi được ghi vào `failures`) nên hàng đợi không bị kẹt. */
  private async run(
    id: string,
    assets: () => Observable<AssetRef[]>,
    controller: AbortController,
  ): Promise<void> {
    const added: string[] = [];
    try {
      controller.signal.throwIfAborted();
      const refs = await firstValueFrom(assets());
      this.setRunning(id, { done: 0, total: refs.length, bytes: 0 });
      void this.requestPersistence();

      const urls: string[] = [];
      let bytes = 0;
      for (const [index, ref] of refs.entries()) {
        controller.signal.throwIfAborted();
        const size = await this.fetchInto(ref, controller.signal, added);
        if (size !== null) {
          urls.push(storageKey(ref.url));
          bytes += size;
        }
        this.setRunning(id, { done: index + 1, total: refs.length, bytes });
      }
      const meta: PackMeta = {
        id,
        version: CONTENT_VERSION,
        urls,
        bytes,
        downloadedAt: Date.now(),
      };
      await this.store.putPack(meta);
      this.packs.update((all) => ({ ...all, [id]: meta }));
    } catch (error) {
      await this.discardNew(added);
      if (!controller.signal.aborted) this.setFailure(id, classify(error));
    } finally {
      this.controllers.delete(id);
      this.setRunning(id, null);
    }
  }

  cancel(lessonId: string): void {
    this.controllers.get(packId(lessonId))?.abort();
  }

  cancelMock(testId: string): void {
    this.controllers.get(mockPackId(testId))?.abort();
  }

  /** Tải lần lượt mọi bài chưa sẵn sàng của một cấp; dừng ở bài đầu tiên lỗi hoặc bị huỷ. */
  async downloadLevel(lessons: readonly Pick<LessonSummary, 'id'>[]): Promise<void> {
    for (const lesson of lessons) {
      if (this.statusOf(lesson.id) === 'ready') continue;
      await this.download(lesson.id);
      if (this.statusOf(lesson.id) !== 'ready') return;
    }
  }

  cancelLevel(lessons: readonly Pick<LessonSummary, 'id'>[]): void {
    lessons.forEach((l) => this.cancel(l.id));
  }

  async remove(lessonId: string): Promise<void> {
    await this.removeById(packId(lessonId));
  }

  async removeMock(testId: string): Promise<void> {
    await this.removeById(mockPackId(testId));
  }

  private async removeById(id: string): Promise<void> {
    const pack = this.packs()[id];
    if (!pack) return;
    await this.store.deletePack(id);
    this.packs.update((all) => without(all, id));
    await this.deleteUnreferenced(pack.urls);
  }

  async removeAll(): Promise<void> {
    this.controllers.forEach((c) => c.abort());
    await this.store.clear();
    this.objectUrls.forEach((url) => URL.revokeObjectURL(url));
    this.objectUrls.clear();
    this.packs.set({});
  }

  /** Nguồn phát cho một URL âm thanh: bản đã tải (blob URL) nếu có, không thì chính URL đó. */
  async audioSrc(url: string): Promise<string> {
    await this.loaded;
    if (!this.downloadedUrls().has(url)) return url;
    const cached = this.objectUrls.get(url);
    if (cached) return cached;
    const asset = await this.store.getAsset(url).catch(() => null);
    if (!asset) return url;
    const objectUrl = URL.createObjectURL(new Blob([asset.data], { type: asset.contentType }));
    this.objectUrls.set(url, objectUrl);
    return objectUrl;
  }

  /** Dung lượng đã dùng / hạn mức của trình duyệt cho origin này (nếu trình duyệt cho biết). */
  async storageEstimate(): Promise<{ usage: number; quota: number } | null> {
    if (!this.isBrowser || !navigator.storage?.estimate) return null;
    const { usage, quota } = await navigator.storage.estimate();
    return usage === undefined || quota === undefined ? null : { usage, quota };
  }

  private async load(): Promise<void> {
    try {
      const packs = await this.store.allPacks();
      const valid: Record<string, PackMeta> = {};
      for (const pack of packs) {
        // Kho có thể đã bị dọn một phần (iOS dọn sau 7 ngày không dùng, người dùng xoá dữ liệu trang…): bản kê mà
        // thiếu file thì không được báo "đã tải" — bỏ luôn bản kê để trạng thái quay về "chưa tải".
        if (await this.store.hasAssets(pack.urls)) valid[pack.id] = pack;
        else await this.store.deletePack(pack.id);
      }
      this.packs.set(valid);
    } catch {
      this.available.set(false);
    } finally {
      this.ready.set(true);
    }
  }

  /** Tải một file vào kho; trả số byte, hoặc null nếu bỏ qua (file tuỳ chọn bị thiếu). Ghi vào `added` nếu là file mới. */
  private async fetchInto(
    ref: AssetRef,
    signal: AbortSignal,
    added: string[],
  ): Promise<number | null> {
    const key = storageKey(ref.url);
    const existing = await this.store.getAsset(key);
    if (existing?.version === CONTENT_VERSION) return existing.data.byteLength;

    // Nội dung từ API cần token (fetch() không đi qua interceptor).
    const token = isApiContentUrl(ref.url) ? this.auth.getToken() : null;
    const response = await fetch(withVersion(ref.url), {
      signal,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    // Có service worker thì mất mạng hiện ra là phản hồi 504 chứ không phải fetch() ném lỗi.
    if (isNetworkDown(response.status)) throw new NetworkDownError(ref.url);
    if (!response.ok || !looksValid(ref.url, response.headers.get('content-type'))) {
      if (ref.optional) return null;
      throw new InvalidAssetError(`${ref.url}: ${response.status}`);
    }
    const data = await response.arrayBuffer();
    await this.store.putAsset({
      url: key,
      contentType: response.headers.get('content-type') ?? 'application/octet-stream',
      data,
      version: CONTENT_VERSION,
    });
    if (!existing) added.push(key);
    return data.byteLength;
  }

  /** Lần tải hỏng/bị huỷ: bỏ các file mới thêm mà không gói nào đang dùng (gói cũ, nếu là cập nhật, vẫn nguyên). */
  private async discardNew(added: string[]): Promise<void> {
    const inUse = this.downloadedUrls();
    await this.store.deleteAssets(added.filter((url) => !inUse.has(url))).catch(() => undefined);
  }

  private async deleteUnreferenced(urls: string[]): Promise<void> {
    const inUse = this.downloadedUrls();
    const orphans = urls.filter((url) => !inUse.has(url));
    await this.store.deleteAssets(orphans);
    for (const url of orphans) {
      const objectUrl = this.objectUrls.get(url);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      this.objectUrls.delete(url);
    }
  }

  private async requestPersistence(): Promise<void> {
    try {
      if (navigator.storage?.persist) this.persisted.set(await navigator.storage.persist());
    } catch {
      /* trình duyệt không cho biết: bỏ qua */
    }
  }

  private setRunning(id: string, progress: DownloadProgress | null): void {
    this.running.update((all) => {
      return progress ? { ...all, [id]: progress } : without(all, id);
    });
  }

  private setFailure(id: string, failure: DownloadFailure | null): void {
    this.failures.update((all) => {
      return failure ? { ...all, [id]: failure } : without(all, id);
    });
  }
}
