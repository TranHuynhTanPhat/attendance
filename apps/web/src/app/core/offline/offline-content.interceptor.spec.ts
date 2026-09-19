import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MemoryOfflineStore, OfflineStore } from './offline-store';
import { offlineContentInterceptor } from './offline-content.interceptor';

const encode = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer;

describe('offlineContentInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let store: MemoryOfflineStore;

  beforeEach(() => {
    store = new MemoryOfflineStore();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([offlineContentInterceptor])),
        provideHttpClientTesting(),
        { provide: OfflineStore, useValue: store },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });
  afterEach(() => controller.verify());

  const networkDown = (req: ReturnType<HttpTestingController['expectOne']>) =>
    req.error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });

  it('còn mạng: dùng nội dung từ mạng, KHÔNG đụng vào kho', async () => {
    await store.putAsset({
      url: '/content/index.json',
      contentType: 'application/json',
      data: encode({ from: 'store' }),
      version: '1',
    });
    const result = new Promise((resolve) => http.get('/content/index.json?v=1').subscribe(resolve));
    controller.expectOne('/content/index.json?v=1').flush({ from: 'network' });
    expect(await result).toEqual({ from: 'network' });
  });

  it('mất mạng (status 0) + có bản đã tải → trả bản đã tải, khớp khoá dù URL có ?v=', async () => {
    await store.putAsset({
      url: '/content/hsk1/l01.json',
      contentType: 'application/json',
      data: encode({ id: 'l01' }),
      version: '1',
    });
    const result = new Promise((resolve, reject) =>
      http.get('/content/hsk1/l01.json?v=9').subscribe({ next: resolve, error: reject }),
    );
    networkDown(controller.expectOne('/content/hsk1/l01.json?v=9'));
    expect(await result).toEqual({ id: 'l01' });
  });

  it('service worker đang chạy: mất mạng hiện ra là 504 "Gateway Timeout" (do ngsw trả thay) → vẫn dùng bản đã tải', async () => {
    await store.putAsset({
      url: '/content/hsk1/l01.json',
      contentType: 'application/json',
      data: encode({ id: 'l01' }),
      version: '1',
    });
    const result = new Promise((resolve, reject) =>
      http.get('/content/hsk1/l01.json?v=1').subscribe({ next: resolve, error: reject }),
    );
    controller
      .expectOne('/content/hsk1/l01.json?v=1')
      .flush(null, { status: 504, statusText: 'Gateway Timeout' });
    expect(await result).toEqual({ id: 'l01' });
  });

  it('mất mạng + CHƯA tải → giữ nguyên lỗi status 0 (để màn hình báo "đang offline")', async () => {
    const result = new Promise((resolve) =>
      http.get('/content/hsk1/l02.json').subscribe({ error: resolve }),
    );
    networkDown(controller.expectOne('/content/hsk1/l02.json'));
    expect(await result).toMatchObject({ status: 0 });
  });

  it('lỗi máy chủ (404/500) KHÔNG bị thay bằng bản offline — đó không phải mất mạng', async () => {
    await store.putAsset({
      url: '/content/x.json',
      contentType: 'application/json',
      data: encode({ stale: true }),
      version: '1',
    });
    const result = new Promise((resolve) =>
      http.get('/content/x.json').subscribe({ error: resolve }),
    );
    controller.expectOne('/content/x.json').flush('nope', { status: 404, statusText: 'Not Found' });
    expect(await result).toMatchObject({ status: 404 });
  });

  it('bản lưu bị hỏng (không phải JSON) → coi như không có, ném lỗi gốc', async () => {
    await store.putAsset({
      url: '/content/bad.json',
      contentType: 'application/json',
      data: new TextEncoder().encode('<html>').buffer as ArrayBuffer,
      version: '1',
    });
    const result = new Promise((resolve) =>
      http.get('/content/bad.json').subscribe({ error: resolve }),
    );
    networkDown(controller.expectOne('/content/bad.json'));
    expect(await result).toMatchObject({ status: 0 });
  });

  it('chỉ áp dụng cho GET /content/**: API và các URL khác đi thẳng, không tra kho', async () => {
    await store.putAsset({
      url: '/api/v1/users',
      contentType: 'application/json',
      data: encode({ leaked: true }),
      version: '1',
    });
    const result = new Promise((resolve) =>
      http.get('/api/v1/users').subscribe({ error: resolve }),
    );
    networkDown(controller.expectOne('/api/v1/users'));
    expect(await result).toMatchObject({ status: 0 });

    const post = new Promise((resolve) =>
      http.post('/content/index.json', {}).subscribe({ error: resolve }),
    );
    networkDown(controller.expectOne('/content/index.json'));
    expect(await post).toMatchObject({ status: 0 });
  });
});
