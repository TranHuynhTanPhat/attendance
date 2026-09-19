import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ContentService } from '../../core/content/content.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { evaluateBadges } from '../../core/learning/badges';
import { LearningStats } from '../../core/learning/learning-stats';
import { SKILL_LABEL } from '../../core/learning/mock-test';
import { ProgressStore } from '../../core/learning/progress.store';
import { SrsStore } from '../../core/learning/srs/srs.store';
import { LevelSummary } from '../../core/models/learning/content.model';
import { MockAttempt, MockTestSummary } from '../../core/models/learning/mock-test.model';
import { dayLabel, dayTitle } from '../../core/utils/date-format.util';
import { BarChart, BarDatum } from '../../shared/ui/charts/bar-chart';
import { LineChart, LinePoint } from '../../shared/ui/charts/line-chart';
import { BadgeStrip } from '../../shared/ui/learning/badge-strip';
import { Badge } from '../../shared/ui/badge/badge';
import { StatTile } from '../../shared/ui/stat-tile/stat-tile';

/** Thống kê chi tiết: chuỗi ngày, hoạt động 30 ngày, tiến độ từng bài, lịch sử thi thử và toàn bộ huy hiệu. */
@Component({
  selector: 'app-stats',
  imports: [RouterLink, StatTile, LineChart, BarChart, BadgeStrip, Badge],
  templateUrl: './stats.html',
})
export class Stats {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressStore);
  protected readonly srs = inject(SrsStore);
  protected readonly stats = inject(LearningStats);
  protected readonly i18n = inject(I18nService);

  private readonly levels = signal<LevelSummary[]>([]);
  private readonly tests = signal<MockTestSummary[]>([]);

  protected readonly series = computed<LinePoint[]>(() =>
    this.stats.activitySeries(30).map(({ day, value }) => ({
      value,
      label: dayLabel(day, this.i18n.locale()),
      title: dayTitle(day, this.i18n.locale()),
    })),
  );

  protected readonly lessonBars = computed<BarDatum[]>(() =>
    this.levels()
      .flatMap((l) => l.lessons)
      .map((lesson) => {
        const total = lesson.blockTypes.length;
        const done = Math.min(total, this.progress.doneCount(lesson.id));
        const percent = total === 0 ? 0 : Math.round((done / total) * 100);
        return {
          key: lesson.id,
          label: this.i18n.loc(lesson.title),
          value: percent,
          max: 100,
          valueText: `${percent}%`,
          detail: this.i18n.t('learn.blocksDone', { done, total }),
        };
      }),
  );

  protected readonly attempts = computed(() => this.progress.mockAttempts().slice(0, 8));
  protected readonly latest = computed(() => this.progress.mockAttempts()[0] ?? null);
  protected readonly latestBars = computed<BarDatum[]>(() =>
    (this.latest()?.bySkill ?? []).map((s) => ({
      key: s.skill,
      label: this.i18n.t(SKILL_LABEL[s.skill]),
      value: s.percent,
      max: 100,
      valueText: `${s.percent}%`,
      detail: this.i18n.t('mock.result.detail', { earned: s.earned, max: s.max }),
    })),
  );
  protected readonly badges = computed(() =>
    evaluateBadges(this.stats.badgeContext(this.levels())),
  );

  constructor() {
    this.content
      .levels()
      .subscribe({ next: (l) => this.levels.set(l), error: () => this.levels.set([]) });
    this.content
      .mockTests()
      .subscribe({ next: (t) => this.tests.set(t), error: () => this.tests.set([]) });
  }

  protected testTitle(attempt: MockAttempt): string {
    const test = this.tests().find((t) => t.id === attempt.testId);
    return test ? this.i18n.loc(test.title) : attempt.testId;
  }

  protected attemptDate(attempt: MockAttempt): string {
    return new Intl.DateTimeFormat(this.i18n.locale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(attempt.submittedAt);
  }
}
