import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../auth/auth.service';
import { LearnerSettingsStore } from '../../settings/learner-settings.store';
import { CLOCK } from '../../utils/clock';
import { ProgressStore } from '../progress.store';
import { DAY_MS, MINUTE_MS } from './srs.scheduler';
import { SrsStore } from './srs.store';

describe('SrsStore', () => {
  let now = new Date(2026, 8, 19, 10, 0).getTime();
  let store: SrsStore;
  let progress: ProgressStore;
  let learner: LearnerSettingsStore;

  beforeEach(() => {
    localStorage.clear();
    now = new Date(2026, 8, 19, 10, 0).getTime();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { currentUser: signal({ id: 'u1' }).asReadonly() } },
        { provide: CLOCK, useValue: () => now },
      ],
    });
    store = TestBed.inject(SrsStore);
    progress = TestBed.inject(ProgressStore);
    learner = TestBed.inject(LearnerSettingsStore);
  });

  it('addWords thêm thẻ mới và KHÔNG ghi đè thẻ đã có lịch', () => {
    store.addWords(['a', 'b']);
    store.rate('a', 'good');
    const scheduled = store.card('a');

    store.addWords(['a', 'c']); // a đã có, c mới
    expect(store.card('a')).toEqual(scheduled);
    expect(store.card('c')?.state).toBe('new');
    expect(store.cards().length).toBe(3);
  });

  it('rate: xếp lịch lại thẻ, ghi nhận lượt ôn và (lần đầu) lượt học từ mới', () => {
    store.addWords(['a']);
    const next = store.rate('a', 'good');

    expect(next).toMatchObject({ state: 'learning', step: 1 });
    expect(store.card('a')).toEqual(next);
    expect(progress.daily()['2026-09-19']).toMatchObject({ reviews: 1, newCards: 1 });

    store.rate('a', 'good'); // lần 2: không còn là thẻ mới
    expect(progress.daily()['2026-09-19']).toMatchObject({ reviews: 2, newCards: 1 });
  });

  it('rate thẻ không tồn tại → null và không ghi nhận gì', () => {
    expect(store.rate('nope', 'good')).toBeNull();
    expect(progress.activityDays()).toEqual([]);
  });

  it('newBudget = mục tiêu ngày trừ thẻ mới đã học hôm nay, và RESET khi qua nửa đêm', () => {
    learner.update({ dailyNew: 2 });
    store.addWords(['a', 'b', 'c']);
    expect(store.newBudget()).toBe(2);

    store.rate('a', 'good');
    store.rate('b', 'good');
    expect(store.newBudget()).toBe(0);
    expect(store.queue('due').some((id) => id === 'c')).toBe(false); // hết ngân sách

    now = new Date(2026, 8, 20, 0, 5).getTime(); // sang ngày mới — không có thay đổi signal nào
    expect(store.newBudget()).toBe(2);
    expect(store.queue('due')).toContain('c');
  });

  it('counts phản ánh thẻ vừa đến hạn theo GIỜ HIỆN TẠI (không giữ giá trị cũ)', () => {
    learner.update({ dailyNew: 0 });
    store.addWords(['a']);
    store.rate('a', 'easy'); // lên review, hẹn 4 ngày
    expect(store.counts().due).toBe(0);

    now += 4 * DAY_MS + MINUTE_MS; // đúng hạn, không đổi dữ liệu nào
    expect(store.counts().due).toBe(1);
  });

  it('thẻ đánh "Quên" nhiều lần thành từ hay quên và vào scope leeches', () => {
    store.addWords(['a']);
    store.rate('a', 'easy'); // review
    for (let i = 0; i < 3; i++) {
      store.rate('a', 'again'); // → relearning
      now += 11 * MINUTE_MS;
      store.rate('a', 'good'); // → review lại
    }
    expect(store.card('a')?.lapses).toBe(3);
    expect(store.leeches().map((c) => c.wordId)).toEqual(['a']);
    expect(store.queue('leeches')).toEqual(['a']);
    expect(store.counts().leeches).toBe(1);
  });

  it('wordsLearned chỉ đếm thẻ đã đánh giá ít nhất một lần', () => {
    store.addWords(['a', 'b']);
    expect(store.wordsLearned()).toBe(0);
    store.rate('a', 'good');
    expect(store.wordsLearned()).toBe(1);
  });
});
