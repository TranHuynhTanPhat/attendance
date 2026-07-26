import { Component, computed, inject, signal } from '@angular/core';
import { LucideAward, LucideTarget, LucideTrendingUp } from '@lucide/angular';
import { PointsService } from '../../../core/services/points.service';
import { TopicPointGroup } from '../../../core/models/point.model';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

type ScoreTone = 'high' | 'good' | 'fair' | 'low';

@Component({
  selector: 'app-point-dashboard',
  imports: [StateBlock, LucideAward, LucideTarget, LucideTrendingUp],
  templateUrl: './point-dashboard.html',
  styleUrl: './point-dashboard.css',
})
export class PointDashboard {
  private readonly pointsService = inject(PointsService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly groups = signal<TopicPointGroup[]>([]);

  /** Trung bình trên toàn bộ điểm thành phần, không phải trung bình của các trung bình. */
  readonly overallAverage = computed(() => {
    const scores = this.groups().flatMap((group) => group.scores);
    if (!scores.length) return 0;
    const sum = scores.reduce((total, score) => total + score, 0);
    return Math.round((sum / scores.length) * 100) / 100;
  });

  readonly totalScores = computed(() =>
    this.groups().reduce((total, group) => total + group.scores.length, 0),
  );

  readonly bestTopic = computed(() => {
    const sorted = [...this.groups()].sort((a, b) => b.average - a.average);
    return sorted[0] ?? null;
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.pointsService.myPointsByTopic().subscribe({
      next: (groups) => {
        this.groups.set(groups);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, 'Không tải được bảng điểm.'));
        this.loading.set(false);
      },
    });
  }

  tone(score: number): ScoreTone {
    if (score >= 80) return 'high';
    if (score >= 65) return 'good';
    if (score >= 50) return 'fair';
    return 'low';
  }
}
