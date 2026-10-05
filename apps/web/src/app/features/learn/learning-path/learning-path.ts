import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideChevronRight, LucideClock } from '@lucide/angular';
import { ContentService } from '../../../core/content/content.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { ProgressStore } from '../../../core/learning/progress.store';
import { LevelSummary } from '../../../core/models/learning/content.model';
import {
  HskBand,
  HskVersion,
  MAX_BAND,
  bandsOf,
  findLevel,
  versionOf,
} from '../../../core/models/learning/hsk.model';
import { DownloadManager } from '../../../core/offline/download-manager';
import { OnlineService } from '../../../core/offline/online.service';
import { LearnerSettingsStore } from '../../../core/settings/learner-settings.store';
import { DownloadButton } from '../../../shared/ui/offline/download-button';
import { HskBadge } from '../../../shared/ui/hsk-badge/hsk-badge';
import { ProgressBar } from '../../../shared/ui/progress-bar/progress-bar';
import { Segmented, SegmentedOption } from '../../../shared/ui/segmented/segmented';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { contentErrorMessage } from '../shared/lesson-screen';

/** Lộ trình học: chọn cấp HSK 1–9, xem danh sách bài và tiến độ từng bài. */
@Component({
  selector: 'app-learning-path',
  imports: [
    RouterLink,
    HskBadge,
    ProgressBar,
    Segmented,
    StateBlock,
    DownloadButton,
    LucideChevronRight,
    LucideClock,
  ],
  templateUrl: './learning-path.html',
})
export class LearningPath {
  private readonly content = inject(ContentService);
  private readonly learner = inject(LearnerSettingsStore);
  protected readonly progress = inject(ProgressStore);
  protected readonly i18n = inject(I18nService);
  protected readonly downloads = inject(DownloadManager);
  protected readonly online = inject(OnlineService);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly levels = signal<LevelSummary[]>([]);
  protected readonly version = signal<HskVersion>(this.learner.hskVersion());
  protected readonly band = signal<HskBand>(this.learner.band());

  /** Chỉ hiện bộ chọn phiên bản khi mục lục thật sự có nhiều hơn một phiên bản. */
  protected readonly versionOptions = computed<SegmentedOption<HskVersion>[]>(() => {
    const present = new Set(this.levels().map((l) => versionOf(l)));
    return (['3.0', '2.0'] as const)
      .filter((v) => present.has(v))
      .map((v) => ({ value: v, label: `HSK ${v}` }));
  });
  protected readonly bandOptions = computed<SegmentedOption<HskBand>[]>(() =>
    bandsOf(this.version()).map((b) => ({ value: b, label: String(b) })),
  );

  protected readonly level = computed(() => findLevel(this.levels(), this.band(), this.version()));
  protected readonly lessons = computed(() => this.level()?.lessons ?? []);
  protected readonly lessonIds = computed(() => this.lessons().map((l) => l.id));

  /** % số block đã hoàn thành trên toàn bộ cấp đang chọn. */
  protected readonly bandPercent = computed(() => {
    const lessons = this.lessons();
    const total = lessons.reduce((sum, l) => sum + l.blockTypes.length, 0);
    if (total === 0) return 0;
    const done = lessons.reduce((sum, l) => sum + this.progress.doneCount(l.id), 0);
    return Math.round((done / total) * 100);
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.content.levels().subscribe({
      next: (levels) => {
        this.levels.set(levels);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(contentErrorMessage(err, this.i18n));
        this.loading.set(false);
      },
    });
  }

  protected setVersion(version: HskVersion): void {
    this.version.set(version);
    this.band.update((b) => Math.min(b, MAX_BAND[version]) as HskBand);
    this.learner.setVersion(version);
  }

  protected lessonPercent(id: string, blockCount: number): number {
    return blockCount === 0 ? 0 : Math.round((this.progress.doneCount(id) / blockCount) * 100);
  }
}
