import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  Observable,
  catchError,
  forkJoin,
  map,
  of,
  shareReplay,
  switchMap,
  throwError,
} from 'rxjs';
import { Lesson, LessonSummary, LevelSummary, Word } from '../models/learning/content.model';
import { HskBand } from '../models/learning/hsk.model';
import { MockTest, MockTestSummary } from '../models/learning/mock-test.model';
import { AssetRef, apiLessonAssetRefs, contentApiUrl } from '../offline/asset-refs';
import { isNetworkDown } from '../offline/network-errors';
import { ContentService } from './content.service';
import { parseApiIndex, parseLesson, parseWordList } from './content.validator';
import { StaticContentService } from './static-content.service';

/**
 * Nội dung học lấy từ API (bài + từ vựng lưu ở CSDL, mp3/pptx/ảnh trên Cloudinary). Đề thi thử và dữ liệu nét
 * chữ chưa có trên API nên ủy quyền cho `StaticContentService` (file tĩnh dưới /content).
 * Mỗi URL chỉ tải một lần (cache trong bộ nhớ, lỗi không bị cache). Offline: `offlineContentInterceptor`.
 */
@Injectable()
export class HttpContentService extends ContentService {
  private readonly http = inject(HttpClient);
  private readonly fallback = inject(StaticContentService);
  private readonly cache = new Map<string, Observable<unknown>>();

  private getJson<T>(path: string, parse: (raw: unknown) => T): Observable<T> {
    let request = this.cache.get(path) as Observable<T> | undefined;
    if (!request) {
      request = this.http
        .get<unknown>(contentApiUrl(path))
        .pipe(map(parse), shareReplay({ bufferSize: 1, refCount: false }));
      this.cache.set(path, request);
    }
    return request;
  }

  private readonly index$ = this.getJson('index', parseApiIndex);

  /**
   * Từ vựng của mọi band từ 1 tới band cao nhất có bài đã đăng (bài dùng lại từ ở band thấp hơn). Ngoại tuyến
   * chỉ có band đã tải: band nào mất mạng thì bỏ qua, trừ khi KHÔNG band nào tải được. Lỗi khác báo ngay.
   */
  private readonly allWords$ = this.index$.pipe(
    switchMap((index) => {
      const maxBand = Math.max(1, ...index.levels.map((l) => l.band));
      const bands = Array.from({ length: maxBand }, (_, i) => i + 1);
      return forkJoin(
        bands.map((band) =>
          this.getJson(`words?band=${band}`, parseWordList).pipe(
            map((file) => ({ file, error: null as unknown })),
            catchError((error: unknown) =>
              error instanceof HttpErrorResponse && isNetworkDown(error.status)
                ? of({ file: null, error })
                : throwError(() => error),
            ),
          ),
        ),
      );
    }),
    map((results) => {
      const loaded = results.flatMap((r) => (r.file ? [r.file] : []));
      if (loaded.length === 0 && results.length > 0) throw results[0].error;
      return new Map<string, Word>(loaded.flatMap((f) => f.words).map((w) => [w.id, w]));
    }),
    shareReplay({ bufferSize: 1, refCount: false }),
  );

  levels(): Observable<LevelSummary[]> {
    return this.index$.pipe(map((index) => index.levels));
  }

  lessons(band: HskBand): Observable<LessonSummary[]> {
    return this.levels().pipe(map((levels) => levels.find((l) => l.band === band)?.lessons ?? []));
  }

  /**
   * Bài chưa đăng (không có trong mục lục) chỉ admin xem được: API trả 404 cho bài nháp thường, nên 404 thì thử lại
   * với `?preview=true` (học sinh nhận lại 404 như cũ).
   */
  lesson(id: string): Observable<Lesson> {
    const path = `lessons/${encodeURIComponent(id)}`;
    return this.getJson(path, parseLesson).pipe(
      catchError((error: unknown) =>
        error instanceof HttpErrorResponse && error.status === 404
          ? this.getJson(`${path}?preview=true`, parseLesson)
          : throwError(() => error),
      ),
    );
  }

  words(ids: string[]): Observable<Word[]> {
    return this.allWords$.pipe(
      map((byId) => ids.map((id) => byId.get(id)).filter((w): w is Word => !!w)),
    );
  }

  wordsOfBand(band: HskBand): Observable<Word[]> {
    return this.allWords$.pipe(map((byId) => [...byId.values()].filter((w) => w.band === band)));
  }

  strokeData(char: string): Observable<unknown> {
    return this.fallback.strokeData(char);
  }

  mockTests(): Observable<MockTestSummary[]> {
    return this.fallback.mockTests();
  }

  mockTest(id: string): Observable<MockTest> {
    return this.fallback.mockTest(id);
  }

  lessonAssets(lessonId: string): Observable<AssetRef[]> {
    return this.lesson(lessonId).pipe(
      switchMap((lesson) => {
        const vocabulary = lesson.blocks.find((b) => b.type === 'vocabulary');
        const ids = vocabulary?.type === 'vocabulary' ? vocabulary.wordIds : [];
        return this.words(ids).pipe(map((words) => apiLessonAssetRefs(lesson, words)));
      }),
    );
  }

  mockTestAssets(testId: string): Observable<AssetRef[]> {
    return this.fallback.mockTestAssets(testId);
  }
}
