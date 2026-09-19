/** Một file đã tải về máy (nội dung JSON hoặc âm thanh), lưu dạng ArrayBuffer. */
export interface StoredAsset {
  /** Khoá: đường dẫn nội dung không kèm query (vd `/content/hsk1/l01.json`) hoặc URL âm thanh nguyên văn. */
  url: string;
  contentType: string;
  data: ArrayBuffer;
  /** `CONTENT_VERSION` lúc tải: file dùng chung giữa nhiều gói (index.json…) được làm mới khi phiên bản đổi. */
  version: string;
}

/** Gói ngoại tuyến của một bài: danh sách file + phiên bản nội dung lúc tải. */
export interface PackMeta {
  id: string;
  /** `CONTENT_VERSION` lúc tải; khác bản hiện tại nghĩa là đã cũ. */
  version: string;
  urls: string[];
  bytes: number;
  downloadedAt: number;
}

/**
 * Nơi lưu nội dung ngoại tuyến. Là lớp trừu tượng để test bằng bản trong bộ nhớ; hiện thực thật dùng IndexedDB
 * (lưu ArrayBuffer chứ không lưu Blob: Safari có lịch sử lỗi với Blob trong IndexedDB).
 * Nguồn sự thật cho "bài đã tải" là các gói (`PackMeta`) ở đây, KHÔNG phải cờ trong localStorage: iOS có thể
 * dọn dữ liệu web sau 7 ngày không dùng, và lưu trữ có thể đầy giữa chừng.
 */
export abstract class OfflineStore {
  abstract getAsset(url: string): Promise<StoredAsset | null>;
  abstract putAsset(asset: StoredAsset): Promise<void>;
  /** true nếu MỌI url đều có trong kho. */
  abstract hasAssets(urls: string[]): Promise<boolean>;
  abstract deleteAssets(urls: string[]): Promise<void>;
  abstract allPacks(): Promise<PackMeta[]>;
  abstract putPack(pack: PackMeta): Promise<void>;
  abstract deletePack(id: string): Promise<void>;
  abstract clear(): Promise<void>;
}

export class OfflineStoreError extends Error {}

const DB_NAME = 'attendx-offline';
const ASSETS = 'assets';
const PACKS = 'packs';

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(new OfflineStoreError(request.error?.message ?? 'IndexedDB lỗi'));
  });

const finished = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(new OfflineStoreError(tx.error?.message ?? 'IndexedDB lỗi'));
    tx.onabort = () =>
      reject(
        new OfflineStoreError(tx.error?.message ?? 'Giao dịch IndexedDB bị huỷ (hết dung lượng?)'),
      );
  });

/** Hiện thực bằng IndexedDB. Ở môi trường không có IndexedDB (SSR) mọi thao tác là no-op/rỗng. */
export class IndexedDbOfflineStore extends OfflineStore {
  private db: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(ASSETS, { keyPath: 'url' });
        request.result.createObjectStore(PACKS, { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        this.db = null; // cho phép thử lại lần sau
        reject(new OfflineStoreError(request.error?.message ?? 'Không mở được IndexedDB'));
      };
    });
    return this.db;
  }

  private get available(): boolean {
    return typeof indexedDB !== 'undefined';
  }

  private async tx(stores: string[], mode: IDBTransactionMode): Promise<IDBTransaction> {
    return (await this.open()).transaction(stores, mode);
  }

  async getAsset(url: string): Promise<StoredAsset | null> {
    if (!this.available) return null;
    const tx = await this.tx([ASSETS], 'readonly');
    return ((await done(tx.objectStore(ASSETS).get(url))) as StoredAsset | undefined) ?? null;
  }

  async putAsset(asset: StoredAsset): Promise<void> {
    if (!this.available) return;
    const tx = await this.tx([ASSETS], 'readwrite');
    tx.objectStore(ASSETS).put(asset);
    await finished(tx);
  }

  async hasAssets(urls: string[]): Promise<boolean> {
    if (!this.available) return false;
    const tx = await this.tx([ASSETS], 'readonly');
    const store = tx.objectStore(ASSETS);
    const counts = await Promise.all(urls.map((url) => done(store.count(url))));
    return counts.every((count) => count > 0);
  }

  async deleteAssets(urls: string[]): Promise<void> {
    if (!this.available || urls.length === 0) return;
    const tx = await this.tx([ASSETS], 'readwrite');
    urls.forEach((url) => tx.objectStore(ASSETS).delete(url));
    await finished(tx);
  }

  async allPacks(): Promise<PackMeta[]> {
    if (!this.available) return [];
    const tx = await this.tx([PACKS], 'readonly');
    return (await done(tx.objectStore(PACKS).getAll())) as PackMeta[];
  }

  async putPack(pack: PackMeta): Promise<void> {
    if (!this.available) return;
    const tx = await this.tx([PACKS], 'readwrite');
    tx.objectStore(PACKS).put(pack);
    await finished(tx);
  }

  async deletePack(id: string): Promise<void> {
    if (!this.available) return;
    const tx = await this.tx([PACKS], 'readwrite');
    tx.objectStore(PACKS).delete(id);
    await finished(tx);
  }

  async clear(): Promise<void> {
    if (!this.available) return;
    const tx = await this.tx([ASSETS, PACKS], 'readwrite');
    tx.objectStore(ASSETS).clear();
    tx.objectStore(PACKS).clear();
    await finished(tx);
  }
}

/** Bản trong bộ nhớ, dùng cho test (và làm mẫu hành vi cho hiện thực thật). */
export class MemoryOfflineStore extends OfflineStore {
  readonly assets = new Map<string, StoredAsset>();
  readonly packs = new Map<string, PackMeta>();
  /** Đặt để mô phỏng lỗi ghi (hết dung lượng): ném khi `putAsset` đúng URL này. */
  failOn: string | null = null;

  async getAsset(url: string): Promise<StoredAsset | null> {
    return this.assets.get(url) ?? null;
  }
  async putAsset(asset: StoredAsset): Promise<void> {
    if (this.failOn === asset.url) throw new OfflineStoreError('QuotaExceededError');
    this.assets.set(asset.url, asset);
  }
  async hasAssets(urls: string[]): Promise<boolean> {
    return urls.every((url) => this.assets.has(url));
  }
  async deleteAssets(urls: string[]): Promise<void> {
    urls.forEach((url) => this.assets.delete(url));
  }
  async allPacks(): Promise<PackMeta[]> {
    return [...this.packs.values()];
  }
  async putPack(pack: PackMeta): Promise<void> {
    this.packs.set(pack.id, pack);
  }
  async deletePack(id: string): Promise<void> {
    this.packs.delete(id);
  }
  async clear(): Promise<void> {
    this.assets.clear();
    this.packs.clear();
  }
}
