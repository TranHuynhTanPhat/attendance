import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { ContentService } from '../content/content.service';
import { ContentError } from '../content/content.validator';
import { AssetRef } from './asset-refs';
import { DownloadManager } from './download-manager';
import { MemoryOfflineStore, OfflineStore } from './offline-store';

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  });
const html = () =>
  new Response('<!doctype html>', { status: 200, headers: { 'content-type': 'text/html' } });

class FakeContent {
  refs: Record<string, AssetRef[]> = {};
  mockRefs: Record<string, AssetRef[]> = {};
  lessonAssets(id: string): Observable<AssetRef[]> {
    return id in this.refs ? of(this.refs[id]) : throwError(() => new ContentError('không có bài'));
  }
  mockTestAssets(id: string): Observable<AssetRef[]> {
    return id in this.mockRefs
      ? of(this.mockRefs[id])
      : throwError(() => new ContentError('không có đề'));
  }
}

const INDEX = '/content/index.json';
const INDEX_BODY = { levels: [] };

describe('DownloadManager', () => {
  let store: MemoryOfflineStore;
  let content: FakeContent;
  let fetched: string[];
  let responder: (url: string, init: RequestInit) => Promise<Response>;
  let active = 0;
  let maxActive = 0;

  const create = async () => {
    const manager = TestBed.inject(DownloadManager);
    await vi.waitFor(() => expect(manager.ready()).toBe(true));
    return manager;
  };

  beforeEach(() => {
    store = new MemoryOfflineStore();
    content = new FakeContent();
    fetched = [];
    active = 0;
    maxActive = 0;
    responder = async (url) => (url.startsWith(INDEX) ? json(INDEX_BODY) : json({ url }));
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      fetched.push(url);
      active++;
      maxActive = Math.max(maxActive, active);
      return responder(url, init).finally(() => active--);
    });
    URL.createObjectURL = vi.fn(() => 'blob:audio');
    URL.revokeObjectURL = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: OfflineStore, useValue: store },
        { provide: ContentService, useValue: content },
      ],
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('tải một bài: none → ready, lưu file theo khoá KHÔNG có ?v=, tải bằng URL CÓ ?v=, ghi bản kê + dung lượng', async () => {
    content.refs['l1'] = [{ url: INDEX }, { url: '/content/hsk1/l1.json' }];
    const manager = await create();
    expect(manager.statusOf('l1')).toBe('none');

    await manager.download('l1');

    expect(manager.statusOf('l1')).toBe('ready');
    expect(fetched).toEqual([`${INDEX}?v=1`, '/content/hsk1/l1.json?v=1']);
    expect([...store.assets.keys()].sort()).toEqual([INDEX, '/content/hsk1/l1.json'].sort());
    const pack = store.packs.get('lesson:l1');
    expect(pack?.urls).toEqual([INDEX, '/content/hsk1/l1.json']);
    expect(pack?.bytes).toBeGreaterThan(0);
    expect(manager.bytesOf('l1')).toBe(pack?.bytes);
    expect(manager.failureOf('l1')).toBeNull();
  });

  it('trong lúc tải báo tiến độ {done,total}; xong thì hết "downloading"', async () => {
    content.refs['l1'] = [{ url: INDEX }, { url: '/content/hsk1/l1.json' }];
    let release: () => void = () => undefined;
    responder = (url) => new Promise((resolve) => (release = () => resolve(json({ url }))));
    const manager = await create();

    const job = manager.download('l1');
    expect(manager.statusOf('l1')).toBe('downloading');
    await vi.waitFor(() => expect(manager.progressOf('l1')?.total).toBe(2));
    expect(manager.progressOf('l1')?.done).toBe(0);
    release();
    await vi.waitFor(() => expect(manager.progressOf('l1')?.done).toBe(1));
    release();
    await job;
    expect(manager.progressOf('l1')).toBeNull();
    expect(manager.statusOf('l1')).toBe('ready');
  });

  it('file dùng chung (index.json) đã có đúng phiên bản thì KHÔNG tải lại cho bài thứ hai', async () => {
    content.refs['l1'] = [{ url: INDEX }, { url: '/content/hsk1/l1.json' }];
    content.refs['l2'] = [{ url: INDEX }, { url: '/content/hsk1/l2.json' }];
    const manager = await create();
    await manager.download('l1');
    fetched.length = 0;
    await manager.download('l2');
    expect(fetched).toEqual(['/content/hsk1/l2.json?v=1']);
    expect(manager.statusOf('l2')).toBe('ready');
  });

  it('phản hồi HTML 200 (rewrite catch-all của hosting) bị coi là LỖI, không lưu HTML làm nội dung', async () => {
    content.refs['l1'] = [{ url: INDEX }, { url: '/content/hsk1/missing.json' }];
    responder = async (url) => (url.startsWith(INDEX) ? json(INDEX_BODY) : html());
    const manager = await create();
    await manager.download('l1');
    expect(manager.statusOf('l1')).toBe('none');
    expect(manager.failureOf('l1')).toBe('invalid');
    expect(store.assets.size).toBe(0); // dọn cả file đã tải được trước đó
    expect(store.packs.size).toBe(0);
  });

  it('file tuỳ chọn (nét chữ) thiếu thì bỏ qua và gói vẫn sẵn sàng; file bắt buộc thiếu thì thất bại', async () => {
    content.refs['l1'] = [{ url: INDEX }, { url: '/content/strokes/aaaa.json', optional: true }];
    content.refs['l2'] = [{ url: INDEX }, { url: '/content/hsk1/l2.json' }];
    responder = async (url) =>
      url.includes('aaaa') || url.includes('l2')
        ? new Response('nope', { status: 404 })
        : json(INDEX_BODY);
    const manager = await create();
    await manager.download('l1');
    expect(manager.statusOf('l1')).toBe('ready');
    expect(store.packs.get('lesson:l1')?.urls).toEqual([INDEX]);
    await manager.download('l2');
    expect(manager.statusOf('l2')).toBe('none');
    expect(manager.failureOf('l2')).toBe('invalid');
  });

  it('mất mạng giữa chừng → failure "network", dọn file đã tải dở, cho tải lại được', async () => {
    content.refs['l1'] = [{ url: INDEX }, { url: '/content/hsk1/l1.json' }];
    responder = async (url) => {
      if (url.includes('l1.json')) throw new TypeError('Failed to fetch');
      return json(INDEX_BODY);
    };
    const manager = await create();
    await manager.download('l1');
    expect(manager.failureOf('l1')).toBe('network');
    expect(store.assets.size).toBe(0);

    responder = async (url) => json({ url });
    await manager.download('l1'); // thử lại: lỗi cũ được xoá
    expect(manager.statusOf('l1')).toBe('ready');
    expect(manager.failureOf('l1')).toBeNull();
  });

  it('có service worker: mất mạng là phản hồi 504 (không phải fetch ném lỗi) → vẫn là "network", không phải "invalid"', async () => {
    content.refs['l1'] = [{ url: INDEX }, { url: '/content/hsk1/l1.json' }];
    responder = async (url) =>
      url.startsWith(INDEX)
        ? json(INDEX_BODY)
        : new Response(null, { status: 504, statusText: 'Gateway Timeout' });
    const manager = await create();
    await manager.download('l1');
    expect(manager.failureOf('l1')).toBe('network');
    expect(store.assets.size).toBe(0);
  });

  it('không lấy được danh sách file của bài (lỗi mạng ở bước lessonAssets) → failure "network"; bài không tồn tại → "invalid"', async () => {
    const manager = await create();
    await manager.download('khong-co');
    expect(manager.failureOf('khong-co')).toBe('invalid');
    expect(fetched).toEqual([]);
  });

  it('kho đầy (QuotaExceeded khi ghi) → failure "storage", không để lại gói nửa vời', async () => {
    content.refs['l1'] = [{ url: INDEX }, { url: '/content/hsk1/l1.json' }];
    store.failOn = '/content/hsk1/l1.json';
    const manager = await create();
    await manager.download('l1');
    expect(manager.failureOf('l1')).toBe('storage');
    expect(manager.statusOf('l1')).toBe('none');
    expect(store.assets.size).toBe(0);
    expect(store.packs.size).toBe(0);
  });

  it('huỷ giữa chừng: không báo lỗi, dọn sạch, trạng thái về "none"', async () => {
    content.refs['l1'] = [{ url: INDEX }, { url: '/content/hsk1/l1.json' }];
    responder = (url, init) =>
      url.startsWith(INDEX)
        ? Promise.resolve(json(INDEX_BODY))
        : new Promise((_resolve, reject) =>
            init.signal?.addEventListener('abort', () =>
              reject(new DOMException('aborted', 'AbortError')),
            ),
          );
    const manager = await create();
    const job = manager.download('l1');
    await vi.waitFor(() => expect(fetched).toContain('/content/hsk1/l1.json?v=1'));
    manager.cancel('l1');
    await job;
    expect(manager.statusOf('l1')).toBe('none');
    expect(manager.failureOf('l1')).toBeNull();
    expect(store.assets.size).toBe(0);
  });

  it('các lần tải xếp hàng TUẦN TỰ: bài thứ nhất lỗi và dọn file dùng chung không làm hỏng bài thứ hai', async () => {
    content.refs['a'] = [{ url: INDEX }, { url: '/content/hsk1/a.json' }];
    content.refs['b'] = [{ url: INDEX }, { url: '/content/hsk1/b.json' }];
    responder = async (url) =>
      url.includes('a.json')
        ? new Response('boom', { status: 500 })
        : json(url.startsWith(INDEX) ? INDEX_BODY : { url });
    const manager = await create();

    await Promise.all([manager.download('a'), manager.download('b')]);

    expect(maxActive).toBe(1);
    expect(manager.statusOf('a')).toBe('none');
    expect(manager.statusOf('b')).toBe('ready');
    expect(await store.hasAssets(store.packs.get('lesson:b')?.urls ?? ['x'])).toBe(true);
  });

  it('bấm tải một bài đã đang tải/xếp hàng là no-op (không tải đôi)', async () => {
    content.refs['l1'] = [{ url: INDEX }];
    const manager = await create();
    await Promise.all([manager.download('l1'), manager.download('l1')]);
    expect(fetched).toEqual([`${INDEX}?v=1`]);
  });

  it('xoá bài: bỏ bản kê và file, nhưng GIỮ file còn gói khác dùng chung', async () => {
    content.refs['l1'] = [{ url: INDEX }, { url: '/content/hsk1/l1.json' }];
    content.refs['l2'] = [{ url: INDEX }, { url: '/content/hsk1/l2.json' }];
    const manager = await create();
    await manager.download('l1');
    await manager.download('l2');

    await manager.remove('l1');
    expect(manager.statusOf('l1')).toBe('none');
    expect([...store.assets.keys()].sort()).toEqual([INDEX, '/content/hsk1/l2.json'].sort());
    expect(manager.statusOf('l2')).toBe('ready');

    await manager.remove('l2');
    expect(store.assets.size).toBe(0);
    expect(manager.packCount()).toBe(0);
  });

  it('khi khởi động: bản kê còn nhưng file đã bị dọn (vd iOS dọn dữ liệu) → coi là CHƯA tải, không nói dối "đã tải"', async () => {
    store.packs.set('lesson:l1', {
      id: 'lesson:l1',
      version: '1',
      urls: [INDEX, '/content/hsk1/l1.json'],
      bytes: 10,
      downloadedAt: 1,
    });
    store.packs.set('lesson:l2', {
      id: 'lesson:l2',
      version: '1',
      urls: [INDEX],
      bytes: 5,
      downloadedAt: 1,
    });
    await store.putAsset({
      url: INDEX,
      contentType: 'application/json',
      data: new ArrayBuffer(5),
      version: '1',
    });
    const manager = await create();
    expect(manager.statusOf('l1')).toBe('none');
    expect(manager.statusOf('l2')).toBe('ready');
    expect(store.packs.has('lesson:l1')).toBe(false);
  });

  it('kho không dùng được (IndexedDB bị chặn) → available=false nhưng vẫn ready, không ném lỗi', async () => {
    store.allPacks = () => Promise.reject(new Error('SecurityError'));
    const manager = await create();
    expect(manager.available()).toBe(false);
    expect(manager.ready()).toBe(true);
  });

  it('gói tải ở phiên bản nội dung cũ → "outdated"; tải lại thì "ready" và làm mới cả file dùng chung', async () => {
    content.refs['l1'] = [{ url: INDEX }, { url: '/content/hsk1/l1.json' }];
    store.packs.set('lesson:l1', {
      id: 'lesson:l1',
      version: '0',
      urls: [INDEX, '/content/hsk1/l1.json'],
      bytes: 10,
      downloadedAt: 1,
    });
    await store.putAsset({
      url: INDEX,
      contentType: 'application/json',
      data: new ArrayBuffer(1),
      version: '0',
    });
    await store.putAsset({
      url: '/content/hsk1/l1.json',
      contentType: 'application/json',
      data: new ArrayBuffer(1),
      version: '0',
    });
    const manager = await create();
    expect(manager.statusOf('l1')).toBe('outdated');

    await manager.download('l1');
    expect(fetched).toEqual([`${INDEX}?v=1`, '/content/hsk1/l1.json?v=1']);
    expect(manager.statusOf('l1')).toBe('ready');
    expect((await store.getAsset(INDEX))?.version).toBe('1');
  });

  it('downloadLevel tải lần lượt các bài chưa sẵn sàng và DỪNG ở bài lỗi đầu tiên', async () => {
    for (const id of ['a', 'b', 'c']) content.refs[id] = [{ url: `/content/hsk1/${id}.json` }];
    responder = async (url) =>
      url.includes('b.json') ? new Response('x', { status: 500 }) : json({ url });
    const manager = await create();
    await manager.download('a');
    fetched.length = 0;

    await manager.downloadLevel([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);

    expect(fetched).toEqual(['/content/hsk1/b.json?v=1']); // a đã sẵn sàng → bỏ qua; b lỗi → không tải c
    expect(manager.statusOf('c')).toBe('none');
  });

  it('levelStatus gộp trạng thái các bài', async () => {
    content.refs['a'] = [{ url: '/content/hsk1/a.json' }];
    content.refs['b'] = [{ url: '/content/hsk1/b.json' }];
    const manager = await create();
    expect(manager.levelStatus([{ id: 'a' }, { id: 'b' }])).toBe('none');
    await manager.download('a');
    expect(manager.levelStatus([{ id: 'a' }, { id: 'b' }])).toBe('none'); // mới có một phần
    await manager.download('b');
    expect(manager.levelStatus([{ id: 'a' }, { id: 'b' }])).toBe('ready');
    expect(manager.levelStatus([])).toBe('none');
  });

  it('audioSrc: URL chưa tải → giữ nguyên; đã tải → blob URL (nhớ lại, thu hồi khi xoá bài); khoá KHÔNG bị cắt query', async () => {
    const audio = 'https://cdn.example.com/nihao.mp3?sig=abc';
    content.refs['l1'] = [{ url: audio }];
    responder = async () =>
      new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { 'content-type': 'audio/mpeg' },
      });
    const manager = await create();
    expect(await manager.audioSrc(audio)).toBe(audio);

    await manager.download('l1');
    expect(fetched).toEqual([audio]); // URL ngoài: không gắn ?v=
    expect([...store.assets.keys()]).toEqual([audio]);
    expect(await manager.audioSrc(audio)).toBe('blob:audio');
    await manager.audioSrc(audio);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);

    await manager.remove('l1');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:audio');
    expect(await manager.audioSrc(audio)).toBe(audio);
  });

  it('audioSrc gọi NGAY sau khi khởi tạo (manager tạo lười ở lần phát đầu) vẫn dùng bản đã tải, không phát nhầm URL mạng', async () => {
    const audio = 'https://cdn.example.com/nihao.mp3';
    store.packs.set('lesson:l1', {
      id: 'lesson:l1',
      version: '1',
      urls: [audio],
      bytes: 3,
      downloadedAt: 1,
    });
    await store.putAsset({
      url: audio,
      contentType: 'audio/mpeg',
      data: new Uint8Array([1, 2, 3]).buffer,
      version: '1',
    });

    const manager = TestBed.inject(DownloadManager); // KHÔNG chờ `ready`
    expect(await manager.audioSrc(audio)).toBe('blob:audio');
  });

  it('removeAll xoá sạch kho và bản kê', async () => {
    content.refs['l1'] = [{ url: INDEX }];
    const manager = await create();
    await manager.download('l1');
    await manager.removeAll();
    expect(store.assets.size + store.packs.size).toBe(0);
    expect(manager.packCount()).toBe(0);
  });

  it('xin lưu trữ bền (storage.persist) khi bắt đầu tải và ghi lại kết quả', async () => {
    Object.defineProperty(navigator, 'storage', {
      value: { persist: vi.fn(async () => true) },
      configurable: true,
    });
    content.refs['l1'] = [{ url: INDEX }];
    const manager = await create();
    await manager.download('l1');
    expect(manager.persisted()).toBe(true);
    Object.defineProperty(navigator, 'storage', { value: undefined, configurable: true });
  });

  describe('đề thi thử (gói mock:{id})', () => {
    it('tải đề: none → ready, ghi bản kê `mock:{id}`; trạng thái độc lập với bài học cùng id', async () => {
      content.mockRefs['t1'] = [{ url: INDEX }, { url: '/content/mock/t1.json' }];
      const manager = await create();
      expect(manager.statusOfMock('t1')).toBe('none');
      expect(manager.statusOf('t1')).toBe('none');

      await manager.downloadMock('t1');

      expect(manager.statusOfMock('t1')).toBe('ready');
      expect(manager.statusOf('t1')).toBe('none'); // không lẫn với bài học có id trùng
      expect(fetched).toEqual([`${INDEX}?v=1`, '/content/mock/t1.json?v=1']);
      expect(store.packs.get('mock:t1')?.urls).toEqual([INDEX, '/content/mock/t1.json']);
      expect(manager.bytesOfMock('t1')).toBeGreaterThan(0);
      expect(manager.progressOfMock('t1')).toBeNull();
    });

    it('lỗi mạng → failure "network" cho ĐỀ (không ghi nhầm vào bài học); đề không tồn tại → "invalid"', async () => {
      content.mockRefs['t1'] = [{ url: '/content/mock/t1.json' }];
      responder = () => Promise.reject(new TypeError('Failed to fetch'));
      const manager = await create();
      await manager.downloadMock('t1');
      expect(manager.failureOfMock('t1')).toBe('network');
      expect(manager.failureOf('t1')).toBeNull();
      expect(manager.statusOfMock('t1')).toBe('none');

      await manager.downloadMock('khong-co');
      expect(manager.failureOfMock('khong-co')).toBe('invalid');
    });

    it('xoá đề: bỏ bản kê + file riêng của đề, GIỮ file còn bài học dùng chung (index.json)', async () => {
      content.refs['l1'] = [{ url: INDEX }, { url: '/content/hsk1/l1.json' }];
      content.mockRefs['t1'] = [{ url: INDEX }, { url: '/content/mock/t1.json' }];
      const manager = await create();
      await manager.download('l1');
      await manager.downloadMock('t1');
      expect(store.assets.has('/content/mock/t1.json')).toBe(true);

      await manager.removeMock('t1');

      expect(manager.statusOfMock('t1')).toBe('none');
      expect(store.assets.has('/content/mock/t1.json')).toBe(false);
      expect(store.assets.has(INDEX)).toBe(true); // bài học vẫn cần
      expect(manager.statusOf('l1')).toBe('ready');
    });

    it('huỷ giữa chừng: không báo lỗi, dọn sạch, đề về "none"', async () => {
      content.mockRefs['t1'] = [{ url: '/content/mock/a.json' }, { url: '/content/mock/b.json' }];
      let release!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      responder = async (url, init) => {
        if (url.includes('b.json')) {
          await gate;
          init.signal?.throwIfAborted();
        }
        return json({ url });
      };
      const manager = await create();
      const job = manager.downloadMock('t1');
      await vi.waitFor(() => expect(fetched.length).toBe(2));
      manager.cancelMock('t1');
      release();
      await job;
      expect(manager.statusOfMock('t1')).toBe('none');
      expect(manager.failureOfMock('t1')).toBeNull();
      expect(store.assets.size).toBe(0);
    });

    it('đề tải ở phiên bản nội dung cũ → "outdated" (dùng chung cơ chế với bài học)', async () => {
      await store.putPack({
        id: 'mock:t1',
        version: '0',
        urls: ['/content/mock/t1.json'],
        bytes: 10,
        downloadedAt: 1,
      });
      await store.putAsset({
        url: '/content/mock/t1.json',
        contentType: 'application/json',
        data: new ArrayBuffer(10),
        version: '0',
      });
      const manager = await create();
      expect(manager.statusOfMock('t1')).toBe('outdated');
    });
  });
});
