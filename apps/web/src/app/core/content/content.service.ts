import { Observable } from 'rxjs';
import { HskBand } from '../models/learning/hsk.model';
import { Lesson, LessonSummary, LevelSummary, Word } from '../models/learning/content.model';
import { MockTest, MockTestSummary } from '../models/learning/mock-test.model';
import { AssetRef } from '../offline/asset-refs';

/**
 * Nguồn nội dung học tập. Màn hình chỉ phụ thuộc lớp trừu tượng này; hiện thực hiện tại đọc JSON
 * tĩnh (`StaticContentService`). Sau này thêm `HttpContentService` gọi backend/CMS chỉ cần đổi provider
 * ở app.config.ts.
 */
export abstract class ContentService {
  abstract levels(): Observable<LevelSummary[]>;
  abstract lessons(band: HskBand): Observable<LessonSummary[]>;
  abstract lesson(id: string): Observable<Lesson>;
  /** Tra từ theo id (SRS/từ vựng cần từ mà không phải tải bài). Id không tồn tại bị bỏ qua. */
  abstract words(ids: string[]): Observable<Word[]>;
  abstract wordsOfBand(band: HskBand): Observable<Word[]>;
  /** Dữ liệu nét của một chữ Hán, dạng hanzi-writer đọc được. */
  abstract strokeData(char: string): Observable<unknown>;
  abstract mockTests(): Observable<MockTestSummary[]>;
  abstract mockTest(id: string): Observable<MockTest>;
  /** Mọi file cần có để học trọn một bài khi không có mạng (mục lục, từ vựng, bài, nét chữ, âm thanh thật). */
  abstract lessonAssets(lessonId: string): Observable<AssetRef[]>;
  /** Mọi file cần có để làm trọn một đề thi thử khi không có mạng (mục lục, file đề, âm thanh thật). */
  abstract mockTestAssets(testId: string): Observable<AssetRef[]>;
}
