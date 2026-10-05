import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../auth/auth.service';
import { DIALOGUE_SPEEDS, LISTEN_SPEEDS, LearnerSettingsStore } from './learner-settings.store';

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

describe('LearnerSettingsStore — tốc độ hội thoại', () => {
  const providers = [
    { provide: AuthService, useValue: { currentUser: signal({ id: 'u1' }).asReadonly() } },
  ];
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers });
  });

  it('có 3 mức 0.75/1/1.25× (có cả mức nhanh hơn 1×); mặc định 1×', () => {
    expect([...DIALOGUE_SPEEDS]).toEqual([0.75, 1, 1.25]);
    expect(TestBed.inject(LearnerSettingsStore).dialogueSpeed()).toBe(1);
  });

  it('đổi tốc độ được LƯU và nhớ sau khi khởi động lại (trước đây reset mỗi lần vào bài)', () => {
    TestBed.inject(LearnerSettingsStore).setDialogueSpeed(1.25);
    TestBed.tick();
    expect(JSON.parse(localStorage.getItem(KEY) as string).d.dialogueSpeed).toBe(1.25);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers });
    expect(TestBed.inject(LearnerSettingsStore).dialogueSpeed()).toBe(1.25);
  });

  it('không lưu giá trị ngoài danh sách; mức của câu hỏi nghe (0.6) không hợp lệ cho hội thoại', () => {
    const store = TestBed.inject(LearnerSettingsStore);
    store.setDialogueSpeed(0.75);
    for (const bad of [0.6, 0.9, 2, 0, NaN]) store.setDialogueSpeed(bad);
    expect(store.dialogueSpeed()).toBe(0.75);
  });

  it('dữ liệu cũ (chưa có trường, hoặc còn offlineScope đã bỏ) vẫn dùng được → 1×', () => {
    stored({ offlineScope: 'level' });
    TestBed.tick();
    const store = TestBed.inject(LearnerSettingsStore);
    expect(store.dialogueSpeed()).toBe(1);
    expect(store.listenSpeed()).toBe(1);
    expect(store.band()).toBe(1);
  });

  it('giá trị hỏng trong storage rơi về 1× thay vì phát sai tốc độ', () => {
    stored({ dialogueSpeed: 9 });
    expect(TestBed.inject(LearnerSettingsStore).dialogueSpeed()).toBe(1);
  });
});

describe('LearnerSettingsStore — phiên bản HSK', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { currentUser: signal({ id: 'u1' }).asReadonly() } },
      ],
    });
  });

  it('mặc định 3.0; dữ liệu cũ chưa có trường này cũng là 3.0', () => {
    stored({});
    expect(TestBed.inject(LearnerSettingsStore).hskVersion()).toBe('3.0');
  });

  it('giá trị hỏng trong storage rơi về 3.0', () => {
    stored({ version: '9.9' });
    expect(TestBed.inject(LearnerSettingsStore).hskVersion()).toBe('3.0');
  });

  it('đổi sang 2.0 kéo band vượt 6 về 6, được LƯU; về lại 3.0 không đổi band', () => {
    stored({ band: 8 });
    const store = TestBed.inject(LearnerSettingsStore);
    store.setVersion('2.0');
    expect(store.hskVersion()).toBe('2.0');
    expect(store.band()).toBe(6);
    TestBed.tick();
    expect(JSON.parse(localStorage.getItem(KEY) as string).d.version).toBe('2.0');
    store.setVersion('3.0');
    expect(store.band()).toBe(6);
  });

  it('đổi sang 2.0 giữ nguyên band hợp lệ (≤ 6)', () => {
    stored({ band: 3 });
    const store = TestBed.inject(LearnerSettingsStore);
    store.setVersion('2.0');
    expect(store.band()).toBe(3);
  });
});
