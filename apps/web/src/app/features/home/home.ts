import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideBookOpen, LucideFlame, LucideTrendingUp } from '@lucide/angular';
import { AuthService } from '../../core/auth/auth.service';
import { ContentService } from '../../core/content/content.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { evaluateBadges } from '../../core/learning/badges';
import { LearningStats } from '../../core/learning/learning-stats';
import { levelProgress, nextLesson } from '../../core/learning/level-progress';
import { DEFAULT_HSK_VERSION, findLevel } from '../../core/models/learning/hsk.model';
import { ProgressStore } from '../../core/learning/progress.store';
import { SrsStore } from '../../core/learning/srs/srs.store';
import { LevelSummary, Word } from '../../core/models/learning/content.model';
import { LearnerSettingsStore } from '../../core/settings/learner-settings.store';
import { dayLabel, dayTitle } from '../../core/utils/date-format.util';
import { Button } from '../../shared/ui/button/button';
import { LineChart, LinePoint } from '../../shared/ui/charts/line-chart';
import { BadgeStrip } from '../../shared/ui/learning/badge-strip';
import { HanziText } from '../../shared/ui/learning/hanzi-text';
import { Segmented, SegmentedOption } from '../../shared/ui/segmented/segmented';
import { StatTile } from '../../shared/ui/stat-tile/stat-tile';

type Range = 7 | 30;

/**
 * Dashboard. Ba chỉ số đầu tiên người học cần thấy nằm ngay đầu trang (streak · số từ đã học · % cấp hiện tại),
 * rồi tới "Ôn ngay" / "Tiếp tục học", biểu đồ tiến bộ, danh sách từ hay quên và dải huy hiệu cuộn ngang.
 */
@Component({
  selector: 'app-home',
  imports: [
    RouterLink,
    Button,
    StatTile,
    LineChart,
    BadgeStrip,
    Segmented,
    HanziText,
    LucideFlame,
    LucideBookOpen,
    LucideTrendingUp,
  ],
  templateUrl: './home.html',
})
export class Home {
  private readonly user = inject(AuthService).currentUser;
  private readonly content = inject(ContentService);
  private readonly learner = inject(LearnerSettingsStore);
  protected readonly progress = inject(ProgressStore);
  protected readonly srs = inject(SrsStore);
  protected readonly stats = inject(LearningStats);
  protected readonly i18n = inject(I18nService);

  protected readonly levels = signal<LevelSummary[]>([]);
  protected readonly range = signal<Range>(30);
  private readonly leechWords = signal<ReadonlyMap<string, Word>>(new Map());

  protected readonly band = this.learner.band;
  protected readonly version = this.learner.hskVersion;
  protected readonly level = computed(() => findLevel(this.levels(), this.band(), this.version()));
  /** "1" hoặc "1 (2.0)" — chỉ ghi phiên bản khi không phải 3.0 mặc định. */
  protected readonly bandLabel = computed(() =>
    this.version() === DEFAULT_HSK_VERSION
      ? `${this.band()}`
      : `${this.band()} (${this.version()})`,
  );
  protected readonly levelProgress = computed(() =>
    levelProgress(this.level(), (id) => this.progress.doneCount(id)),
  );
  protected readonly next = computed(() =>
    nextLesson(this.level(), (id) => this.progress.doneCount(id)),
  );
  protected readonly badges = computed(() =>
    evaluateBadges(this.stats.badgeContext(this.levels())),
  );
  protected readonly leeches = computed(() =>
    this.srs
      .leeches()
      .slice(0, 5)
      .map((card) => ({ card, word: this.leechWords().get(card.wordId) }))
      .filter((row): row is { card: typeof row.card; word: Word } => !!row.word),
  );

  protected readonly rangeOptions = computed<SegmentedOption<Range>[]>(() => [
    { value: 7, label: this.i18n.t('home.range.7') },
    { value: 30, label: this.i18n.t('home.range.30') },
  ]);
  protected readonly series = computed<LinePoint[]>(() =>
    this.stats.activitySeries(this.range()).map(({ day, value }) => ({
      value,
      label: dayLabel(day, this.i18n.locale()),
      title: dayTitle(day, this.i18n.locale()),
    })),
  );

  constructor() {
    this.content
      .levels()
      .subscribe({ next: (levels) => this.levels.set(levels), error: () => this.levels.set([]) });

    // Nạp nghĩa của các từ hay quên để hiện trong danh sách.
    effect(() => {
      const ids = this.srs
        .leeches()
        .slice(0, 5)
        .map((c) => c.wordId);
      untracked(() => {
        if (ids.length === 0) return;
        this.content.words(ids).subscribe({
          next: (words) => this.leechWords.set(new Map(words.map((w) => [w.id, w]))),
        });
      });
    });
  }

  protected firstName(): string {
    const parts = this.user()?.fullName?.trim().split(/\s+/) ?? [];
    return parts[parts.length - 1] ?? '';
  }
}
