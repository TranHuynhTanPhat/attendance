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
import {
  DEFAULT_HSK_VERSION,
  HskBand,
  HskVersion,
  findLevel,
  versionOf,
} from '../models/learning/hsk.model';
import { MockTest, MockTestSummary } from '../models/learning/mock-test.model';
import { AssetRef, lessonAssetRefs, mockAssetRefs } from '../offline/asset-refs';
import { isNetworkDown } from '../offline/network-errors';
import { ContentService } from './content.service';
import { CONTENT_VERSION } from './content.version';
import {
  ContentError,
  parseIndex,
  parseLesson,
  parseMockTest,
  parseStrokeData,
  parseWords,
} from './content.validator';

/**
 * Đọc nội dung từ JSON tĩnh dưới /content (public/content). Mỗi URL chỉ tải một lần (cache trong bộ nhớ);
 * lỗi không bị cache nên "Thử lại" gọi lại được. Mọi phản hồi đều qua bộ kiểm tra schema.
 */
@Injectable()
export class StaticContentService extends ContentService {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, Observable<unknown>>();

  private getJson<T>(path: string, parse: (raw: unknown) => T): Observable<T> {
    let request = this.cache.get(path) as Observable<T> | undefined;
    if (!request) {
      request = this.http
        .get<unknown>(`/content/${path}?v=${CONTENT_VERSION}`)
        .pipe(map(parse), shareReplay({ bufferSize: 1, refCount: false }));
      this.cache.set(path, request);
    }
    return request;
  }

  private readonly index$ = this.getJson('index.json', parseIndex);

  /**
   * Từ vựng của mọi cấp. Ngoại tuyến chỉ có file của cấp đã tải: file nào mất mạng thì bỏ qua (từ của cấp đó
   * đơn giản là không tra được), trừ khi KHÔNG file nào tải được. Lỗi khác (dữ liệu hỏng, 404…) vẫn báo ngay.
   */
  private readonly allWords$ = this.index$.pipe(
    switchMap((index) =>
      forkJoin(
        index.levels.map((level) =>
          this.getJson(level.wordsFile, parseWords).pipe(
            map((file) => ({ file, error: null as unknown })),
            catchError((error: unknown) =>
              error instanceof HttpErrorResponse && isNetworkDown(error.status)
                ? of({ file: null, error })
                : throwError(() => error),
            ),
          ),
        ),
      ),
    ),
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

  lessons(band: HskBand, version: HskVersion = DEFAULT_HSK_VERSION): Observable<LessonSummary[]> {
    return this.levels().pipe(map((levels) => findLevel(levels, band, version)?.lessons ?? []));
  }

  lesson(id: string): Observable<Lesson> {
    return this.index$.pipe(
      switchMap((index) => {
        const summary = index.levels.flatMap((l) => l.lessons).find((l) => l.id === id);
        if (!summary) return throwError(() => new ContentError(`Không tìm thấy bài học "${id}".`));
        return this.getJson(summary.file, parseLesson);
      }),
    );
  }

  words(ids: string[]): Observable<Word[]> {
    return this.allWords$.pipe(
      map((byId) => ids.map((id) => byId.get(id)).filter((w): w is Word => !!w)),
    );
  }

  wordsOfBand(band: HskBand, version: HskVersion = DEFAULT_HSK_VERSION): Observable<Word[]> {
    return this.allWords$.pipe(
      map((byId) => [...byId.values()].filter((w) => w.band === band && versionOf(w) === version)),
    );
  }

  strokeData(char: string): Observable<unknown> {
    const code = char.codePointAt(0);
    if (code === undefined) return of(null);
    return this.getJson(`strokes/${code.toString(16)}.json`, parseStrokeData);
  }

  mockTests(): Observable<MockTestSummary[]> {
    return this.index$.pipe(map((index) => index.mockTests));
  }

  mockTest(id: string): Observable<MockTest> {
    return this.index$.pipe(
      switchMap((index) => {
        const summary = index.mockTests.find((t) => t.id === id);
        if (!summary) return throwError(() => new ContentError(`Không tìm thấy đề thi "${id}".`));
        return this.getJson(summary.file, parseMockTest);
      }),
    );
  }

  lessonAssets(lessonId: string): Observable<AssetRef[]> {
    return this.index$.pipe(
      switchMap((index) => {
        const summary = index.levels.flatMap((l) => l.lessons).find((l) => l.id === lessonId);
        if (!summary)
          return throwError(() => new ContentError(`Không tìm thấy bài học "${lessonId}".`));
        return this.lesson(lessonId).pipe(
          switchMap((lesson) => {
            const vocabulary = lesson.blocks.find((b) => b.type === 'vocabulary');
            const ids = vocabulary?.type === 'vocabulary' ? vocabulary.wordIds : [];
            return this.words(ids).pipe(
              map((words) => lessonAssetRefs(index, summary, lesson, words)),
            );
          }),
        );
      }),
    );
  }

  mockTestAssets(testId: string): Observable<AssetRef[]> {
    return this.index$.pipe(
      switchMap((index) => {
        const summary = index.mockTests.find((t) => t.id === testId);
        if (!summary)
          return throwError(() => new ContentError(`Không tìm thấy đề thi "${testId}".`));
        return this.mockTest(testId).pipe(map((test) => mockAssetRefs(summary, test)));
      }),
    );
  }
}
