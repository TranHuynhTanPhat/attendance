import { HttpErrorResponse } from '@angular/common/http';
import { inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ContentError } from '../../../core/content/content.validator';
import { isNetworkDown } from '../../../core/offline/network-errors';
import { ContentService } from '../../../core/content/content.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { ProgressStore } from '../../../core/learning/progress.store';
import { Lesson, LessonBlock, LessonBlockType } from '../../../core/models/learning/content.model';

/** Thông báo lỗi tải nội dung, tách bạch: mất mạng / không có nội dung / dữ liệu hỏng. */
export function contentErrorMessage(err: unknown, i18n: I18nService): string {
  if (err instanceof ContentError) return err.message;
  if (err instanceof HttpErrorResponse) {
    if (isNetworkDown(err.status)) return i18n.t('content.errorOffline');
    if (err.status === 404) return i18n.t('content.errorMissing');
  }
  return i18n.t('content.error');
}

/**
 * Khuôn chung cho màn hình một block của bài học: đọc `:lessonId` từ URL, tải bài, giữ
 * loading/error, và cho phép trả về block theo loại. Lớp con chỉ lo phần hiển thị.
 */
export abstract class LessonScreen<T extends LessonBlockType> {
  protected readonly content = inject(ContentService);
  protected readonly i18n = inject(I18nService);
  protected readonly progress = inject(ProgressStore);
  private readonly route = inject(ActivatedRoute);

  protected abstract readonly blockType: T;

  protected readonly lessonId = this.route.snapshot.paramMap.get('lessonId') ?? '';
  protected readonly lesson = signal<Lesson | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.content.lesson(this.lessonId).subscribe({
      next: (lesson) => {
        this.lesson.set(lesson);
        this.loading.set(false);
        this.onLoaded(lesson);
      },
      error: (err) => {
        this.error.set(contentErrorMessage(err, this.i18n));
        this.loading.set(false);
      },
    });
  }

  /** Móc cho lớp con: chạy sau khi tải bài thành công. */
  protected onLoaded(lesson: Lesson): void {
    void lesson; // hook rỗng: lớp con ghi đè khi cần dùng bài vừa tải
  }

  protected blockOf(lesson: Lesson | null): Extract<LessonBlock, { type: T }> | null {
    return (
      (lesson?.blocks.find((b) => b.type === this.blockType) as
        Extract<LessonBlock, { type: T }> | undefined) ?? null
    );
  }
}
