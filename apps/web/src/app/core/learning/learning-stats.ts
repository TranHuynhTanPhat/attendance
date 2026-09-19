import { Injectable, inject } from '@angular/core';
import { LevelSummary } from '../models/learning/content.model';
import { CLOCK } from '../utils/clock';
import { dayKey } from '../utils/date.util';
import { BadgeContext } from './badges';
import { DailyStat, ProgressStore } from './progress.store';
import { SrsStore } from './srs/srs.store';
import { StreakInfo, computeStreak, lastDays } from './streak.util';

const EMPTY_DAY: DailyStat = { reviews: 0, newCards: 0, exercises: 0, correct: 0, blocks: 0 };

/**
 * Số liệu tổng hợp cho dashboard / thống kê / huy hiệu, suy ra từ `ProgressStore` + `SrsStore`.
 * Các hàm phụ thuộc "hôm nay" là PHƯƠNG THỨC (không phải computed) vì `clock()` không phải signal —
 * computed sẽ giữ giá trị của ngày hôm trước khi qua nửa đêm.
 */
@Injectable({ providedIn: 'root' })
export class LearningStats {
  private readonly progress = inject(ProgressStore);
  private readonly srs = inject(SrsStore);
  private readonly clock = inject(CLOCK);

  today(): string {
    return dayKey(this.clock());
  }

  streak(): StreakInfo {
    return computeStreak(this.progress.activityDays(), this.today());
  }

  todayStat(): DailyStat {
    return this.progress.daily()[this.today()] ?? EMPTY_DAY;
  }

  /** "Lượt học" của một ngày = lượt ôn thẻ + câu bài tập + phần bài đã hoàn thành. */
  activityOf(stat: DailyStat | undefined): number {
    return stat ? stat.reviews + stat.exercises + stat.blocks : 0;
  }

  /** Chuỗi lượt học `days` ngày gần nhất (cũ → mới), ngày không có dữ liệu là 0. */
  activitySeries(days: number): { day: string; value: number }[] {
    const daily = this.progress.daily();
    return lastDays(this.today(), days).map((day) => ({ day, value: this.activityOf(daily[day]) }));
  }

  totals(): {
    reviews: number;
    exercises: number;
    correct: number;
    accuracy: number;
    blocks: number;
    days: number;
  } {
    const all = Object.values(this.progress.daily());
    const sum = (pick: (s: DailyStat) => number) => all.reduce((n, s) => n + pick(s), 0);
    const exercises = sum((s) => s.exercises);
    const correct = sum((s) => s.correct);
    return {
      reviews: sum((s) => s.reviews),
      exercises,
      correct,
      accuracy: exercises === 0 ? 0 : Math.round((correct / exercises) * 100),
      blocks: sum((s) => s.blocks),
      days: this.progress.activityDays().length,
    };
  }

  badgeContext(levels: readonly LevelSummary[]): BadgeContext {
    const lessons = levels.flatMap((l) => l.lessons);
    const attempts = this.progress.mockAttempts();
    return {
      streakBest: this.streak().best,
      wordsLearned: this.srs.wordsLearned(),
      reviews: this.totals().reviews,
      blocksDone: this.progress.totalBlocksDone(),
      lessonsDone: lessons.filter(
        (l) => l.blockTypes.length > 0 && this.progress.doneCount(l.id) >= l.blockTypes.length,
      ).length,
      mockAttempts: attempts.length,
      mockPassed: attempts.filter((a) => a.passed).length,
    };
  }
}
