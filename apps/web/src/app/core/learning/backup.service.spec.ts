import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../auth/auth.service';
import { LearnerSettingsStore } from '../settings/learner-settings.store';
import { CLOCK } from '../utils/clock';
import { BackupError, LearnerBackupService } from './backup.service';
import { ProgressStore } from './progress.store';
import { SrsStore } from './srs/srs.store';

describe('LearnerBackupService', () => {
  let backup: LearnerBackupService;
  let progress: ProgressStore;
  let srs: SrsStore;
  let learner: LearnerSettingsStore;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { currentUser: signal({ id: 'u1' }).asReadonly() } },
        { provide: CLOCK, useValue: () => new Date(2026, 8, 19, 10, 0).getTime() },
      ],
    });
    backup = TestBed.inject(LearnerBackupService);
    progress = TestBed.inject(ProgressStore);
    srs = TestBed.inject(SrsStore);
    learner = TestBed.inject(LearnerSettingsStore);
  });

  it('xuất rồi nhập lại cho đúng trạng thái ban đầu (round-trip)', () => {
    learner.update({ onboarded: true, band: 3, dailyNew: 20 });
    progress.markBlockDone('l1', 'b1');
    progress.recordActivity('reviews', 5);
    srs.addWords(['a', 'b']);
    srs.rate('a', 'easy');
    const before = { s: learner.snapshot(), p: progress.snapshot(), c: srs.snapshot() };
    const text = backup.export(new Date('2026-09-19T03:00:00Z'));

    // Giả lập máy mới / xoá dữ liệu.
    learner.restore({
      onboarded: false,
      band: 1,
      dailyNew: 10,
      dialogue: { hanzi: true, pinyin: true, meaning: false },
      dialogueSpeed: 1,
      listenSpeed: 1,
      updatedAt: 0,
    });
    progress.restore({ blocksDone: {}, daily: {}, mockAttempts: [], pronounced: [] });
    srs.restore({ cards: {} });
    expect(srs.cards().length).toBe(0);

    backup.import(text);
    expect({ s: learner.snapshot(), p: progress.snapshot(), c: srs.snapshot() }).toEqual(before);
  });

  it('file xuất có định dạng, phiên bản và thời điểm xuất', () => {
    const file = JSON.parse(backup.export(new Date('2026-09-19T03:00:00Z')));
    expect(file).toMatchObject({
      format: 'attendx-learning-backup',
      version: 1,
      exportedAt: '2026-09-19T03:00:00.000Z',
    });
    expect(Object.keys(file.data).sort()).toEqual(['progress', 'settings', 'srs']);
  });

  it.each([
    ['không phải JSON', '{không hợp lệ'],
    ['JSON nhưng sai định dạng', JSON.stringify({ hello: 'world' })],
    ['sai format', JSON.stringify({ format: 'khac', version: 1, data: {} })],
    [
      'phiên bản mới hơn',
      JSON.stringify({ format: 'attendx-learning-backup', version: 99, data: {} }),
    ],
    ['thiếu data', JSON.stringify({ format: 'attendx-learning-backup', version: 1 })],
    [
      'tiến độ hỏng',
      JSON.stringify({
        format: 'attendx-learning-backup',
        version: 1,
        data: { settings: {}, progress: { daily: 1 }, srs: { cards: {} } },
      }),
    ],
    [
      'bộ thẻ hỏng',
      JSON.stringify({
        format: 'attendx-learning-backup',
        version: 1,
        data: { settings: {}, progress: { daily: {}, blocksDone: {} }, srs: [] },
      }),
    ],
  ])('từ chối file không hợp lệ: %s', (_name, text) => {
    expect(() => backup.parse(text)).toThrow(BackupError);
  });

  it('nhập file hỏng KHÔNG làm mất dữ liệu hiện tại', () => {
    progress.markBlockDone('l1', 'b1');
    const before = progress.snapshot();
    expect(() =>
      backup.import(
        '{"format":"attendx-learning-backup","version":1,"data":{"settings":{},"progress":{"daily":{}},"srs":{"cards":{}}}}',
      ),
    ).toThrow(BackupError);
    expect(progress.snapshot()).toEqual(before);
  });

  it('nhập file thiếu trường mới của bản sau vẫn chạy nhờ gộp mặc định (vd thiếu mockAttempts)', () => {
    const text = JSON.stringify({
      format: 'attendx-learning-backup',
      version: 1,
      exportedAt: 'x',
      data: {
        settings: { onboarded: true },
        progress: { daily: {}, blocksDone: { l1: ['b1'] } },
        srs: { cards: {} },
      },
    });
    backup.import(text);
    expect(progress.snapshot().mockAttempts).toEqual([]);
    expect(progress.isBlockDone('l1', 'b1')).toBe(true);
    expect(learner.snapshot().dailyNew).toBe(10);
  });
});
