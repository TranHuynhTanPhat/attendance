import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideClock, LucideListChecks } from '@lucide/angular';
import { ContentService } from '../../core/content/content.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { SKILL_LABEL, formatClock, remainingMs } from '../../core/learning/mock-test';
import { MockSessionStore } from '../../core/learning/mock-session.store';
import { ProgressStore } from '../../core/learning/progress.store';
import { MockTestSummary } from '../../core/models/learning/mock-test.model';
import { CLOCK } from '../../core/utils/clock';
import { Badge } from '../../shared/ui/badge/badge';
import { Button } from '../../shared/ui/button/button';
import { HskBadge } from '../../shared/ui/hsk-badge/hsk-badge';
import { DownloadButton } from '../../shared/ui/offline/download-button';
import { StateBlock } from '../../shared/ui/state-block/state-block';
import { contentErrorMessage } from '../learn/shared/lesson-screen';

/** Danh sách đề thi thử: thời lượng, số câu, các kỹ năng, điểm cao nhất, và nhắc bài đang làm dở. */
@Component({
  selector: 'app-mock-test-list',
  imports: [
    RouterLink,
    Button,
    Badge,
    HskBadge,
    StateBlock,
    DownloadButton,
    LucideClock,
    LucideListChecks,
  ],
  templateUrl: './mock-test-list.html',
})
export class MockTestList {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressStore);
  private readonly sessions = inject(MockSessionStore);
  private readonly clock = inject(CLOCK);
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly tests = signal<MockTestSummary[]>([]);
  protected readonly skillLabel = SKILL_LABEL;
  protected readonly empty = computed(
    () => !this.loading() && !this.error() && this.tests().length === 0,
  );

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.content.mockTests().subscribe({
      next: (tests) => {
        this.tests.set(tests);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(contentErrorMessage(err, this.i18n));
        this.loading.set(false);
      },
    });
  }

  protected attemptsOf(testId: string): number {
    return this.progress.mockAttempts().filter((a) => a.testId === testId).length;
  }

  protected bestOf(testId: string): number | null {
    const scores = this.progress
      .mockAttempts()
      .filter((a) => a.testId === testId)
      .map((a) => a.percent);
    return scores.length === 0 ? null : Math.max(...scores);
  }

  /** Thời gian còn lại của bài đang làm dở của đề này (null nếu không có / đã hết giờ). */
  protected resumeLeft(testId: string): string | null {
    const session = this.sessions.active();
    return session && session.testId === testId
      ? formatClock(remainingMs(session.endsAt, this.clock()))
      : null;
  }
}
