import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LucideBookText,
  LucideChevronRight,
  LucideCircleCheck,
  LucideDownload,
  LucideLightbulb,
  LucideDynamicIcon,
  LucideListChecks,
  LucideMessageCircle,
  LucideMic,
  LucidePenLine,
  LucidePresentation,
  type LucideIcon,
} from '@lucide/angular';
import { ContentService } from '../../../core/content/content.service';
import { I18nKey } from '../../../core/i18n/dict.vi';
import { I18nService } from '../../../core/i18n/i18n.service';
import {
  blockRoute,
  hasPronunciation,
  isBlockAvailable,
  orderedBlocks,
  pronounceRoute,
} from '../../../core/learning/lesson-routes';
import { ProgressStore } from '../../../core/learning/progress.store';
import { Lesson, LessonBlock, LessonBlockType } from '../../../core/models/learning/content.model';
import { cloudinaryImage } from '../../../core/utils/cloudinary.util';
import { HskBadge } from '../../../shared/ui/hsk-badge/hsk-badge';
import { TrackList } from '../../../shared/ui/learning/track-list';
import { DownloadButton } from '../../../shared/ui/offline/download-button';
import { ProgressBar } from '../../../shared/ui/progress-bar/progress-bar';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { BLOCK_LABEL } from '../shared/lesson-header';
import { contentErrorMessage } from '../shared/lesson-screen';

const BLOCK_ICON: Record<LessonBlockType, LucideIcon> = {
  vocabulary: LucideBookText,
  grammar: LucideLightbulb,
  dialogue: LucideMessageCircle,
  writing: LucidePenLine,
  exercises: LucideListChecks,
};

interface BlockRow {
  block: LessonBlock;
  label: I18nKey;
  icon: LucideIcon;
  meta: string;
  route: string[] | null;
  done: boolean;
}

/** Trang một bài học: các block theo thứ tự học, tiến độ, và nút "Bắt đầu / Tiếp tục". */
@Component({
  selector: 'app-lesson-overview',
  imports: [
    RouterLink,
    HskBadge,
    TrackList,
    DownloadButton,
    ProgressBar,
    StateBlock,
    LucideDynamicIcon,
    LucideChevronRight,
    LucideCircleCheck,
    LucideDownload,
    LucideMic,
    LucidePresentation,
  ],
  templateUrl: './lesson-overview.html',
})
export class LessonOverview {
  private readonly content = inject(ContentService);
  private readonly lessonId = inject(ActivatedRoute).snapshot.paramMap.get('lessonId') ?? '';
  protected readonly progress = inject(ProgressStore);
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly lesson = signal<Lesson | null>(null);

  /** PowerPoint + ảnh minh hoạ đính kèm (URL Cloudinary do import điền vào `lesson.media`). */
  protected readonly media = computed(() => {
    const media = this.lesson()?.media;
    const slides = media?.pptxUrl || null;
    // Ảnh khai trong bài soạn nhưng chưa có file (url rỗng) thì chưa hiện — tránh ô ảnh vỡ.
    const images = (media?.images ?? []).filter((i) => !!i.url);
    const audio = (media?.audio ?? []).filter((a) => !!a.url);
    return slides || images.length > 0 || audio.length > 0 ? { slides, images, audio } : null;
  });
  protected readonly thumb = (url: string) => cloudinaryImage(url, 480);
  protected readonly full = (url: string) => cloudinaryImage(url, 1600);

  protected readonly rows = computed<BlockRow[]>(() => {
    const lesson = this.lesson();
    if (!lesson) return [];
    return orderedBlocks(lesson).map((block) => ({
      block,
      label: BLOCK_LABEL[block.type],
      icon: BLOCK_ICON[block.type],
      meta: this.metaOf(block),
      route: isBlockAvailable(block.type) ? blockRoute(lesson.id, block.type) : null,
      done: this.progress.isBlockDone(lesson.id, block.id),
    }));
  });

  /**
   * Luyện phát âm không phải block (dùng lại từ của block từ vựng) nên là một dòng phụ riêng, KHÔNG tính vào % tiến độ
   * của bài — xem `ProgressStore.markPronounced`.
   */
  protected readonly pronounce = computed(() => {
    const lesson = this.lesson();
    if (!lesson || !hasPronunciation(lesson)) return null;
    return { route: pronounceRoute(lesson.id), done: this.progress.isPronounced(lesson.id) };
  });

  protected readonly percent = computed(() => {
    const rows = this.rows();
    return rows.length === 0
      ? 0
      : Math.round((rows.filter((r) => r.done).length / rows.length) * 100);
  });

  /** Block đầu tiên đã có màn hình mà chưa hoàn thành — đích của nút "Bắt đầu / Tiếp tục". */
  protected readonly resume = computed(() => {
    const target = this.rows().find((r) => r.route && !r.done) ?? this.rows().find((r) => r.route);
    return target ?? null;
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.content.lesson(this.lessonId).subscribe({
      next: (lesson) => {
        this.lesson.set(lesson);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(contentErrorMessage(err, this.i18n));
        this.loading.set(false);
      },
    });
  }

  private metaOf(block: LessonBlock): string {
    switch (block.type) {
      case 'vocabulary':
        return this.i18n.t('lesson.meta.words', { n: block.wordIds.length });
      case 'grammar':
        return this.i18n.t('lesson.meta.grammar', { n: block.points.length });
      case 'dialogue':
        return this.i18n.t('lesson.meta.lines', { n: block.lines.length });
      case 'writing':
        return this.i18n.t('lesson.meta.chars', { n: block.chars.length });
      case 'exercises':
        return this.i18n.t('lesson.meta.questions', { n: block.items.length });
    }
  }
}
