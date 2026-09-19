import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CanLeave } from '../../core/auth/pending-changes.guard';
import { ContentService } from '../../core/content/content.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { FocusChrome } from '../../core/layout/focus-chrome';
import { gradeExercise } from '../../core/learning/grading';
import { MockSessionStore } from '../../core/learning/mock-session.store';
import { flattenTest, formatClock, remainingMs, scoreAttempt } from '../../core/learning/mock-test';
import { ProgressStore } from '../../core/learning/progress.store';
import { Answer, GradeResult } from '../../core/models/learning/exercise.model';
import { MockAttempt, MockTest } from '../../core/models/learning/mock-test.model';
import { CLOCK } from '../../core/utils/clock';
import { Button } from '../../shared/ui/button/button';
import { ConfirmService } from '../../shared/ui/confirm-dialog/confirm.service';
import { StateBlock } from '../../shared/ui/state-block/state-block';
import { contentErrorMessage } from '../learn/shared/lesson-screen';
import { ExercisePlayer, PlayerOutcome, PlayerState } from '../practice/exercise-player';

type Phase = 'loading' | 'intro' | 'running' | 'submitting' | 'done';

/** Ngưỡng đổi màu đồng hồ: còn ≤ 5 phút → cảnh báo, còn ≤ 1 phút → nguy cấp. */
const WARN_MS = 5 * 60_000;
const DANGER_MS = 60_000;

/**
 * Làm bài thi thử: đồng hồ đếm ngược cố định trên đầu (tính từ mốc kết thúc `endsAt`, không trôi, lưu
 * localStorage nên tải lại/tab bị huỷ vẫn tiếp tục được), không có phản hồi đúng/sai tới khi nộp, hết giờ tự
 * nộp, và hỏi xác nhận khi thoát giữa chừng (nút ✕, nút Back, đóng tab).
 */
@Component({
  selector: 'app-mock-take',
  imports: [ExercisePlayer, StateBlock, Button],
  templateUrl: './mock-take.html',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class MockTake implements CanLeave {
  private readonly content = inject(ContentService);
  private readonly sessions = inject(MockSessionStore);
  private readonly progress = inject(ProgressStore);
  private readonly chrome = inject(FocusChrome);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly clock = inject(CLOCK);
  protected readonly i18n = inject(I18nService);
  protected readonly testId = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  protected readonly phase = signal<Phase>('loading');
  protected readonly error = signal<string | null>(null);
  protected readonly test = signal<MockTest | null>(null);
  /** Trạng thái khôi phục cho bộ phát bài (câu đang làm + câu trả lời đã lưu). */
  protected readonly initial = signal<PlayerState | null>(null);
  private readonly now = signal(this.clock());
  private timer: ReturnType<typeof setInterval> | undefined;

  protected readonly flat = computed(() => {
    const test = this.test();
    return test ? flattenTest(test) : { exercises: [], sections: [] };
  });
  protected readonly remaining = computed(() => {
    const session = this.sessions.find(this.testId);
    return session ? remainingMs(session.endsAt, this.now()) : 0;
  });

  constructor() {
    this.chrome.configure({ closeTo: '/mock-tests' });

    // Đồng hồ ở thanh trên cùng: luôn kèm chữ "Còn …", đổi sắc thái khi sắp hết giờ.
    effect(() => {
      if (this.phase() !== 'running') return;
      const ms = this.remaining();
      this.chrome.trailing.set(this.i18n.t('mock.timeLeft', { time: formatClock(ms) }));
      this.chrome.trailingTone.set(ms <= DANGER_MS ? 'danger' : ms <= WARN_MS ? 'warn' : 'normal');
    });
    // Hết giờ → tự nộp bằng các câu trả lời đã lưu.
    effect(() => {
      if (this.phase() === 'running' && this.remaining() <= 0) this.autoSubmit();
    });

    inject(DestroyRef).onDestroy(() => this.stopTimer());
    this.load();
  }

  protected load(): void {
    this.phase.set('loading');
    this.error.set(null);
    this.content.mockTest(this.testId).subscribe({
      next: (test) => {
        this.test.set(test);
        this.chrome.configure({ title: this.i18n.loc(test.title) });
        this.resumeOrIntro(test);
      },
      error: (err) => {
        this.error.set(contentErrorMessage(err, this.i18n));
        this.phase.set('loading');
      },
    });
  }

  protected start(): void {
    const test = this.test();
    if (!test) return;
    const session = this.sessions.start(test.id, test.durationSec, this.flat().exercises.length);
    this.initial.set({ index: session.index, answers: session.answers });
    this.beginRunning();
  }

  protected onState(state: PlayerState): void {
    this.sessions.save(state.index, state.answers);
  }

  protected onFinished(outcome: PlayerOutcome): void {
    this.submit(outcome.answers, false);
  }

  /** Cho phép rời (guard `canDeactivate`): đang làm bài thì hỏi xác nhận; bài vẫn được lưu để tiếp tục. */
  canLeave(): boolean | Promise<boolean> {
    if (this.phase() !== 'running') return true;
    return this.confirm.ask({
      title: this.i18n.t('mock.leave.title'),
      message: this.i18n.t('mock.leave.message'),
      confirmLabel: this.i18n.t('mock.leave.confirm'),
      cancelLabel: this.i18n.t('mock.leave.cancel'),
      tone: 'danger',
    });
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.phase() !== 'running') return;
    event.preventDefault();
    event.returnValue = ''; // bắt buộc để một số trình duyệt hiện hộp thoại xác nhận
  }

  private resumeOrIntro(test: MockTest): void {
    const session = this.sessions.find(test.id);
    if (!session) {
      this.phase.set('intro');
      return;
    }
    this.initial.set({ index: session.index, answers: session.answers });
    if (session.endsAt <= this.clock()) {
      // Hết giờ trong lúc rời đi: nộp ngay bằng các câu đã làm.
      this.phase.set('running');
      this.autoSubmit();
    } else {
      this.beginRunning();
    }
  }

  private beginRunning(): void {
    this.now.set(this.clock());
    this.phase.set('running');
    this.stopTimer();
    this.timer = setInterval(() => this.now.set(this.clock()), 1000);
  }

  private autoSubmit(): void {
    const session = this.sessions.find(this.testId);
    this.submit(session?.answers ?? this.flat().exercises.map(() => null), true);
  }

  private submit(answers: (Answer | null)[], auto: boolean): void {
    const test = this.test();
    if (!test || this.phase() === 'submitting' || this.phase() === 'done') return;
    this.phase.set('submitting');
    this.stopTimer();

    const { exercises } = this.flat();
    const results: GradeResult[] = exercises.map((exercise, i) =>
      answers[i] ? gradeExercise(exercise, answers[i] as Answer) : { correct: false, expected: '' },
    );
    const score = scoreAttempt(exercises, results);
    const session = this.sessions.find(test.id);
    const usedSec = session
      ? Math.min(
          test.durationSec,
          Math.max(0, Math.round((this.clock() - session.startedAt) / 1000)),
        )
      : test.durationSec;

    const attempt: MockAttempt = {
      id: newId(),
      testId: test.id,
      band: test.band,
      submittedAt: this.clock(),
      durationSec: test.durationSec,
      usedSec,
      earned: score.earned,
      max: score.max,
      percent: score.percent,
      passed: score.percent >= test.passPercent,
      bySkill: score.bySkill,
      answers,
      auto,
    };
    this.progress.addMockAttempt(attempt);
    this.progress.recordActivity('exercises', exercises.length);
    this.progress.recordActivity('correct', results.filter((r) => r.correct).length);
    this.sessions.clear();

    this.phase.set('done');
    void this.router.navigate(['/mock-tests', test.id, 'result'], {
      queryParams: { attempt: attempt.id, auto: auto ? 1 : null },
      replaceUrl: true,
    });
  }

  private stopTimer(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }
}

function newId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  );
}
