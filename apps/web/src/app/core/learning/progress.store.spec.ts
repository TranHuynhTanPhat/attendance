import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../auth/auth.service';
import { CLOCK } from '../utils/clock';
import { LearnerSettingsStore } from '../settings/learner-settings.store';
import { ProgressStore } from './progress.store';

describe('stores theo tài khoản (UserScopedStore)', () => {
  const currentUser = signal<{ id: string } | null>({ id: 'u1' });
  let now = new Date(2026, 8, 19, 10, 0).getTime();

  beforeEach(() => {
    localStorage.clear();
    currentUser.set({ id: 'u1' });
    now = new Date(2026, 8, 19, 10, 0).getTime();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { currentUser: currentUser.asReadonly() } },
        { provide: CLOCK, useValue: () => now },
      ],
    });
  });

  it('ProgressStore: đánh dấu block xong một lần và ghi nhận hoạt động của ngày hôm nay', () => {
    const store = TestBed.inject(ProgressStore);
    store.markBlockDone('l1', 'b1');
    store.markBlockDone('l1', 'b1'); // lặp lại không cộng thêm
    store.markBlockDone('l1', 'b2');

    expect(store.isBlockDone('l1', 'b1')).toBe(true);
    expect(store.doneCount('l1')).toBe(2);
    expect(store.daily()['2026-09-19'].blocks).toBe(2);
    expect(store.activityDays()).toEqual(['2026-09-19']);
  });

  it('ProgressStore: luyện phát âm được ghi RIÊNG, không làm doneCount vượt số block của bài', () => {
    const store = TestBed.inject(ProgressStore);
    store.markBlockDone('l1', 'b1');
    store.markPronounced('l1');
    store.markPronounced('l1'); // lặp lại không cộng thêm hoạt động

    expect(store.isPronounced('l1')).toBe(true);
    expect(store.isPronounced('l2')).toBe(false);
    expect(store.doneCount('l1')).toBe(1);
    expect(store.daily()['2026-09-19'].blocks).toBe(2); // 1 block + 1 lần phát âm, không đếm đôi
  });

  it('ProgressStore: dữ liệu/bản sao lưu cũ chưa có trường pronounced vẫn dùng được', () => {
    const store = TestBed.inject(ProgressStore);
    store.restore({ blocksDone: { l1: ['b1'] }, daily: {}, mockAttempts: [] } as never);
    expect(store.isPronounced('l1')).toBe(false);
    store.markPronounced('l1');
    expect(store.isPronounced('l1')).toBe(true);
    expect(store.doneCount('l1')).toBe(1);
  });

  it('ghi hoạt động theo ngày địa phương và tách ngày khi qua nửa đêm', () => {
    const store = TestBed.inject(ProgressStore);
    store.recordActivity('reviews', 3);
    now = new Date(2026, 8, 20, 0, 5).getTime();
    store.recordActivity('reviews', 2);

    expect(store.daily()['2026-09-19'].reviews).toBe(3);
    expect(store.daily()['2026-09-20'].reviews).toBe(2);
    expect(store.activityDays()).toEqual(['2026-09-19', '2026-09-20']);
  });

  it('lưu xuống localStorage theo khoá của từng tài khoản và không lẫn giữa hai tài khoản', () => {
    const store = TestBed.inject(ProgressStore);
    store.markBlockDone('l1', 'b1');
    TestBed.tick(); // cho effect ghi storage chạy
    expect(localStorage.getItem('learn:v1:u:u1:progress')).toContain('"l1":["b1"]');

    currentUser.set({ id: 'u2' });
    TestBed.tick();
    expect(store.isBlockDone('l1', 'b1')).toBe(false); // u2 chưa học gì
    expect(localStorage.getItem('learn:v1:u:u2:progress')).not.toContain('b1');

    currentUser.set({ id: 'u1' });
    TestBed.tick();
    expect(store.isBlockDone('l1', 'b1')).toBe(true); // quay lại u1 vẫn còn
  });

  it('chưa đăng nhập thì không ghi gì xuống storage', () => {
    currentUser.set(null);
    const store = TestBed.inject(ProgressStore);
    store.markBlockDone('l1', 'b1');
    TestBed.tick();
    expect(Object.keys(localStorage).filter((k) => k.startsWith('learn:v1:u:'))).toEqual([]);
  });

  it('gộp mặc định vào dữ liệu cũ: trường mới thêm ở bản sau vẫn có giá trị', () => {
    // Dữ liệu do bản app cũ ghi: thiếu hẳn trường `dialogue`, `dialogueSpeed` và `listenSpeed`.
    localStorage.setItem(
      'learn:v1:u:u1:settings',
      JSON.stringify({ v: 1, d: { onboarded: true, band: 3, dailyNew: 20 } }),
    );
    const learner = TestBed.inject(LearnerSettingsStore);
    expect(learner.settings().band).toBe(3);
    expect(learner.settings().onboarded).toBe(true);
    expect(learner.dialogue()).toEqual({ hanzi: true, pinyin: true, meaning: false });
  });

  it('isOnboarded() đồng bộ tài khoản ngay lập tức (không chờ effect)', () => {
    localStorage.setItem(
      'learn:v1:u:u2:settings',
      JSON.stringify({ v: 1, d: { onboarded: true } }),
    );
    const learner = TestBed.inject(LearnerSettingsStore);
    expect(learner.isOnboarded()).toBe(false); // u1 chưa onboarding

    currentUser.set({ id: 'u2' });
    expect(learner.isOnboarded()).toBe(true); // không gọi tick(): guard đọc ngay sau đăng nhập
  });
});
