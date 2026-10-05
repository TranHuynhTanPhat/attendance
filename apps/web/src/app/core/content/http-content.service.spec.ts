import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { HttpContentService } from './http-content.service';
import { StaticContentService } from './static-content.service';

const api = (path: string) => `${environment.apiUrl}content/${path}`;
const word = (id: string, band: number) => ({
  id,
  hanzi: '好',
  pinyin: 'hǎo',
  band,
  meaning: { vi: 'tốt' },
  audioUrl: null,
});
const lesson = (id: string) => ({
  schemaVersion: 1,
  id,
  band: 1,
  order: 1,
  title: { vi: 'x' },
  summary: { vi: 'y' },
  blocks: [],
});

describe('HttpContentService', () => {
  let service: HttpContentService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        StaticContentService,
        HttpContentService,
      ],
    });
    service = TestBed.inject(HttpContentService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('mục lục: gom theo band, mỗi URL chỉ gọi một lần', async () => {
    const levels = firstValueFrom(service.levels());
    http.expectOne(api('index')).flush({
      levels: [
        { band: 1, title: { vi: 'HSK 1' }, lessons: [{ id: 'hsk1-l01', title: { vi: 'Chào' } }] },
      ],
    });
    expect((await levels)[0].lessons[0].id).toBe('hsk1-l01');
    expect(await firstValueFrom(service.lessons(1))).toHaveLength(1); // dùng cache, không gọi lại
  });

  it('cùng band ở HSK 3.0 và 2.0 là hai mức riêng; lessons() mặc định 3.0', async () => {
    const lessons2 = firstValueFrom(service.lessons(1, '2.0'));
    http.expectOne(api('index')).flush({
      levels: [
        {
          version: '3.0',
          band: 1,
          title: { vi: 'HSK 1' },
          lessons: [{ id: 'hsk1-l01', title: { vi: 'Bản 3.0' } }],
        },
        {
          version: '2.0',
          band: 1,
          title: { vi: 'HSK 1 (2.0)' },
          lessons: [{ id: 'hsk1-v2-l01', version: '2.0', title: { vi: 'Bản 2.0' } }],
        },
      ],
    });
    expect((await lessons2).map((l) => l.id)).toEqual(['hsk1-v2-l01']);
    expect((await firstValueFrom(service.lessons(1))).map((l) => l.id)).toEqual(['hsk1-l01']);
  });

  it('wordsOfBand lọc theo phiên bản (từ không khai version là 3.0)', async () => {
    const result = firstValueFrom(service.wordsOfBand(1, '2.0'));
    http.expectOne(api('index')).flush({
      levels: [
        { band: 1, title: { vi: 'HSK 1' }, lessons: [{ id: 'hsk1-l01', title: { vi: 'a' } }] },
      ],
    });
    // chờ request từ vựng band 1 được phát ra sau khi index về
    await Promise.resolve();
    await Promise.resolve();
    http
      .expectOne(api('words?band=1'))
      .flush([word('w-a', 1), { ...word('w-b', 1), version: '2.0' }]);
    expect((await result).map((w) => w.id)).toEqual(['w-b']);
  });

  it('bài nháp: 404 thì thử lại với ?preview=true (admin xem được)', async () => {
    const result = firstValueFrom(service.lesson('hsk1-l09'));
    http
      .expectOne(api('lessons/hsk1-l09'))
      .flush({ message: 'Không tìm thấy' }, { status: 404, statusText: 'Not Found' });
    http.expectOne(api('lessons/hsk1-l09?preview=true')).flush(lesson('hsk1-l09'));
    expect((await result).id).toBe('hsk1-l09');
  });

  it('lỗi khác 404 không thử lại preview', async () => {
    const result = firstValueFrom(service.lesson('hsk1-l01'));
    http.expectOne(api('lessons/hsk1-l01')).flush('x', { status: 500, statusText: 'Server Error' });
    await expect(result).rejects.toMatchObject({ status: 500 });
  });

  it('từ vựng: một request mỗi band từ 1 tới band cao nhất có bài; audioUrl → audio', async () => {
    const words = firstValueFrom(service.words(['w-a', 'w-b', 'w-zzz']));
    http.expectOne(api('index')).flush({
      levels: [
        { band: 2, title: { vi: 'HSK 2' }, lessons: [{ id: 'hsk2-l01', title: { vi: 'x' } }] },
      ],
    });
    http
      .expectOne(api('words?band=1'))
      .flush([{ ...word('w-a', 1), audioUrl: 'https://res.cloudinary.com/x/a.mp3' }]);
    http.expectOne(api('words?band=2')).flush([word('w-b', 2)]);
    const found = await words;
    expect(found.map((w) => w.id)).toEqual(['w-a', 'w-b']); // id không tồn tại bị bỏ qua
    expect(found[0].audio.url).toBe('https://res.cloudinary.com/x/a.mp3');
  });

  it('cache có hạn: sau CACHE_TTL_MS mục lục được tải lại (bài admin vừa xoá/thêm hiện ra khi chuyển màn)', async () => {
    vi.useFakeTimers();
    try {
      const first = firstValueFrom(service.levels());
      http.expectOne(api('index')).flush({
        levels: [
          { band: 1, title: { vi: 'HSK 1' }, lessons: [{ id: 'hsk1-l02', title: { vi: 'Cũ' } }] },
        ],
      });
      expect((await first)[0].lessons.map((l) => l.id)).toEqual(['hsk1-l02']);

      vi.advanceTimersByTime(HttpContentService.CACHE_TTL_MS - 1);
      await firstValueFrom(service.levels()); // còn trong hạn: không gọi lại
      http.expectNone(api('index'));

      vi.advanceTimersByTime(2);
      const second = firstValueFrom(service.levels());
      http.expectOne(api('index')).flush({ levels: [] });
      expect(await second).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});
