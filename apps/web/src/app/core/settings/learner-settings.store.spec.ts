import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../auth/auth.service';
import { LISTEN_SPEEDS, LearnerSettingsStore } from './learner-settings.store';

const KEY = 'learn:v1:u:u1:settings';
const stored = (data: Record<string, unknown>) =>
  localStorage.setItem(
    KEY,
    JSON.stringify({
      v: 1,
      d: {
        onboarded: true,
        band: 1,
        dailyNew: 10,
        dialogue: { hanzi: true, pinyin: true, meaning: false },
        offlineScope: 'lesson',
        ...data,
      },
    }),
  );

describe('LearnerSettingsStore — tốc độ nghe', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { currentUser: signal({ id: 'u1' }).asReadonly() } },
      ],
    });
  });

  it('có 4 mức, chỉ bằng hoặc chậm hơn 1×; mặc định 1×', () => {
    expect([...LISTEN_SPEEDS]).toEqual([0.6, 0.75, 0.9, 1]);
    expect(TestBed.inject(LearnerSettingsStore).listenSpeed()).toBe(1);
  });

  it('đổi tốc độ được LƯU và tài khoản khởi động lại vẫn nhớ', () => {
    TestBed.inject(LearnerSettingsStore).setListenSpeed(0.75);
    TestBed.tick(); // ghi localStorage qua effect
    expect(JSON.parse(localStorage.getItem(KEY) as string).d.listenSpeed).toBe(0.75);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { currentUser: signal({ id: 'u1' }).asReadonly() } },
      ],
    });
    expect(TestBed.inject(LearnerSettingsStore).listenSpeed()).toBe(0.75);
  });

  it('không lưu giá trị ngoài danh sách (0.5, 2, NaN…) — giữ nguyên mức hiện tại', () => {
    const store = TestBed.inject(LearnerSettingsStore);
    store.setListenSpeed(0.9);
    for (const bad of [0.5, 2, 0, -1, NaN, Infinity]) store.setListenSpeed(bad);
    expect(store.listenSpeed()).toBe(0.9);
  });

  it('dữ liệu cũ chưa có trường này vẫn dùng được (gộp mặc định) → 1×', () => {
    stored({});
    expect(TestBed.inject(LearnerSettingsStore).listenSpeed()).toBe(1);
  });

  it('giá trị đã lưu bị sửa/hỏng (chuỗi, số lạ) → rơi về 1×, không phát ở tốc độ vô lý', () => {
    for (const bad of ['0.75', 0.5, 9, null, 'nhanh']) {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          { provide: AuthService, useValue: { currentUser: signal({ id: 'u1' }).asReadonly() } },
        ],
      });
      stored({ listenSpeed: bad });
      expect(TestBed.inject(LearnerSettingsStore).listenSpeed(), String(bad)).toBe(1);
    }
  });
});
