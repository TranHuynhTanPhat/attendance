import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../http/api.service';
import {
  AdminLessonSummary,
  ClassLessonRow,
  ImportCommitRequest,
  ImportCommitResult,
  ImportPlanReport,
  ImportPlanRequest,
  ImportAssetKind,
  LessonOpeningRow,
  LessonStatus,
  UploadedAsset,
} from '../models/lesson-import.model';
import { HskVersion } from '../models/learning/hsk.model';
import { Paginated, PaginationParams } from '../models/paginated.model';
import { OpenLessonRequest } from '../models/requests/open-lesson.request';
import { toPaginationParams } from '../utils/pagination.util';

/** API quản trị bài học HSK (`/content/admin/**`): danh sách, đăng/ẩn, xoá và import từ thư mục. */
@Injectable({ providedIn: 'root' })
export class LessonsAdminService {
  private readonly api = inject(ApiService);

  list(
    params?: PaginationParams & { version?: HskVersion; band?: number; status?: LessonStatus },
  ): Observable<Paginated<AdminLessonSummary>> {
    return this.api.get<Paginated<AdminLessonSummary>>(
      'content/admin/lessons',
      toPaginationParams(params),
    );
  }

  setStatus(id: string, status: LessonStatus): Observable<AdminLessonSummary> {
    return this.api.patch<AdminLessonSummary>(`content/admin/lessons/${id}/status`, { status });
  }

  remove(id: string, force = false): Observable<{ message: string }> {
    return this.api.delete<{ message: string }>(
      `content/admin/lessons/${id}`,
      toPaginationParams({ force: force || undefined }),
    );
  }

  /** Mọi bài đã đăng kèm đã mở cho MỘT lớp cụ thể chưa — cho tab "Bài học" của lớp. */
  classLessons(classId: string): Observable<ClassLessonRow[]> {
    return this.api.get<ClassLessonRow[]>(`content/admin/classes/${classId}/lessons`);
  }

  /** Mở một bài đã đăng cho một lớp — học sinh của lớp mới thấy bài. */
  openForClass(lessonId: string, classId: string): Observable<LessonOpeningRow> {
    const dto: OpenLessonRequest = { classId };
    return this.api.post<LessonOpeningRow>(`content/admin/lessons/${lessonId}/open`, dto);
  }

  /** Đóng (ẩn) một bài đã mở của một lớp. */
  closeForClass(lessonId: string, classId: string): Observable<{ message: string }> {
    return this.api.delete<{ message: string }>(
      `content/admin/lessons/${lessonId}/open/${classId}`,
    );
  }

  /** Pha 1: phân tích, không ghi gì. */
  plan(bundle: ImportPlanRequest): Observable<ImportPlanReport> {
    return this.api.post<ImportPlanReport>('content/admin/import/plan', bundle);
  }

  /**
   * Pha 2: tải MỘT file (pptx/ảnh/mp3) lên Cloudinary vào đúng đích mà `plan` đã chỉ định (theo `cloudinaryFolder`
   * của audio-map). Tải lại là an toàn: file đã có thì bị ghi đè bằng nội dung mới.
   */
  uploadFile(
    file: Blob,
    filename: string,
    lessonId: string,
    kind: ImportAssetKind,
    target: { folder: string; name: string },
  ): Observable<UploadedAsset> {
    const form = new FormData();
    form.append('lessonId', lessonId);
    form.append('kind', kind);
    form.append('folder', target.folder);
    form.append('name', target.name);
    form.append('file', file, filename);
    return this.api.post<UploadedAsset>('content/admin/import/files', form);
  }

  /** Pha 3: ghi bài + từ + asset vào CSDL. */
  commit(request: ImportCommitRequest): Observable<ImportCommitResult> {
    return this.api.post<ImportCommitResult>('content/admin/import/commit', request);
  }
}
