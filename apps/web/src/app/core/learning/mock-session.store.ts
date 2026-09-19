import { Injectable, computed, inject } from '@angular/core';
import { Answer } from '../models/learning/exercise.model';
import { UserScopedStore } from '../storage/user-scoped-store';
import { CLOCK } from '../utils/clock';

/** Phiên thi đang làm dở. Lưu localStorage (không phải sessionStorage) để tab di động bị huỷ vẫn tiếp tục được. */
export interface MockSession {
  testId: string;
  startedAt: number;
  /** Mốc kết thúc CỐ ĐỊNH (epoch ms): thời gian còn lại luôn = endsAt − bây giờ, không cộng dồn từng tick. */
  endsAt: number;
  index: number;
  answers: (Answer | null)[];
}

interface State {
  session: MockSession | null;
}

@Injectable({ providedIn: 'root' })
export class MockSessionStore extends UserScopedStore<State> {
  private readonly clock = inject(CLOCK);
  readonly session = computed(() => this.state().session);

  constructor() {
    super('mocksession', () => ({ session: null }));
  }

  /** Phiên của đề này (kể cả đã quá giờ — nơi gọi quyết định tự nộp hay tiếp tục). */
  find(testId: string): MockSession | null {
    const session = this.state().session;
    return session && session.testId === testId ? session : null;
  }

  /** Phiên còn thời gian (mọi đề), dùng để nhắc "đang làm dở" ở danh sách đề. */
  active(): MockSession | null {
    const session = this.state().session;
    return session && session.endsAt > this.clock() ? session : null;
  }

  start(testId: string, durationSec: number, questionCount: number): MockSession {
    const now = this.clock();
    const session: MockSession = {
      testId,
      startedAt: now,
      endsAt: now + durationSec * 1000,
      index: 0,
      answers: Array.from({ length: questionCount }, () => null),
    };
    this.state.set({ session });
    return session;
  }

  save(index: number, answers: (Answer | null)[]): void {
    this.state.update((s) => (s.session ? { session: { ...s.session, index, answers } } : s));
  }

  clear(): void {
    this.state.set({ session: null });
  }
}
