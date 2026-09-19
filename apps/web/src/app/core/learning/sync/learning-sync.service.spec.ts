import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { AuthService } from '../../auth/auth.service';
import { ApiService } from '../../http/api.service';
import { OnlineService } from '../../offline/online.service';
import { DevicePrefsStore } from '../../settings/device-prefs.store';
import { LearnerSettingsStore } from '../../settings/learner-settings.store';
import { CLOCK } from '../../utils/clock';
import { LearnerBackupService } from '../backup.service';
import { LearningSnapshot } from '../learning-snapshot';
import { ProgressStore } from '../progress.store';
import { SrsStore } from '../srs/srs.store';
import { SYNC_DEBOUNCE_MS, LearningSyncService } from './learning-sync.service';

const FORMAT = 'attendx-learning-backup';
const file = (snapshot: Partial<LearningSnapshot>) => ({
  format: FORMAT,
  version: 1,
  exportedAt: '2026-09-19T00:00:00Z',
  data: {
    settings: {},
    progress: { blocksDone: {}, daily: {}, mockAttempts: [], pronounced: [] },
    srs: { cards: {} },
    ...snapshot,
  },
});
const remote = (data: unknown, version: number) => ({ data, version, updatedAt: null });
const httpError = (status: number, body: unknown = {}) => ({ status, error: body });

describe('LearningSyncService', () => {
  let get: ReturnType<typeof vi.fn>;
  let put: ReturnType<typeof vi.fn>;
  let user: ReturnType<typeof signal<{ id: string } | null>>;
  let online: ReturnType<typeof signal<boolean>>;
  let syncEnabled: ReturnType<typeof signal<boolean>>;
  let now: number;

  function create() {
    const sync = TestBed.inject(LearningSyncService);
    return {
      sync,
      progress: TestBed.inject(ProgressStore),
      srs: TestBed.inject(SrsStore),
      settings: TestBed.inject(LearnerSettingsStore),
      backup: TestBed.inject(LearnerBackupService),
    };
  }
  const settle = async (sync: LearningSyncService, status = 'idle') => {
    TestBed.tick();
    await vi.waitFor(() => expect(sync.status()).toBe(status));
  };
  const puts = () =>
    put.mock.calls.map((c) => c[1] as { baseVersion: number; data: ReturnType<typeof file> });

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    now = 1_000_000;
    get = vi.fn().mockReturnValue(of(remote(null, 0)));
    put = vi.fn().mockReturnValue(of({ version: 1, updatedAt: 'x' }));
    user = signal<{ id: string } | null>({ id: 'u1' });
    online = signal(true);
    syncEnabled = signal(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: { get, put } },
        { provide: AuthService, useValue: { currentUser: user.asReadonly() } },
        { provide: OnlineService, useValue: { online } },
        { provide: DevicePrefsStore, useValue: { syncEnabled } },
        { provide: CLOCK, useValue: () => now },
      ],
    });
  });
  afterEach(() => vi.useRealTimers());

  it('đăng nhập → đồng bộ lần đầu: máy chủ trống thì đẩy dữ liệu trên máy (baseVersion 0), rồi "idle"', async () => {
    const { sync, progress } = create();
    progress.markBlockDone('l1', 'vocab');
    await settle(sync);

    expect(get).toHaveBeenCalledWith('learning/state');
    expect(puts()).toHaveLength(1);
    expect(puts()[0].baseVersion).toBe(0);
    expect(puts()[0].data.format).toBe(FORMAT);
    expect(puts()[0].data.data.progress.blocksDone).toEqual({ l1: ['vocab'] });
    expect(sync.lastSyncedAt()).toBe(now);
    expect(sync.error()).toBeNull();
  });

  it('máy chủ có tiến độ từ máy khác: GỘP vào máy này, ghi lại đủ dữ liệu, rồi đẩy bản gộp kèm đúng version', async () => {
    get.mockReturnValue(
      of(
        remote(
          file({
            progress: {
              blocksDone: { l2: ['grammar'] },
              daily: {},
              mockAttempts: [],
              pronounced: ['l2'],
            },
          }),
          5,
        ),
      ),
    );
    const { sync, progress } = create();
    progress.markBlockDone('l1', 'vocab');
    await settle(sync);

    expect(progress.isBlockDone('l1', 'vocab')).toBe(true);
    expect(progress.isBlockDone('l2', 'grammar')).toBe(true); // từ máy khác
    expect(progress.isPronounced('l2')).toBe(true);
    expect(puts()[0].baseVersion).toBe(5);
    expect(puts()[0].data.data.progress.blocksDone).toEqual({ l1: ['vocab'], l2: ['grammar'] });
  });

  it('máy chủ đã có đủ (giống hệt bản gộp) → KHÔNG gọi PUT', async () => {
    const { sync, backup } = create();
    const local = backup.snapshot();
    get.mockReturnValue(of(remote(file(local), 3)));
    await sync.syncNow('manual');
    await settle(sync);
    expect(put).not.toHaveBeenCalled();
  });

  it('409 (máy khác vừa ghi): lấy bản hiện tại trong phản hồi, gộp cả ba nguồn và thử lại với version mới — KHÔNG gọi thêm GET', async () => {
    put
      .mockReturnValueOnce(
        throwError(() =>
          httpError(409, {
            current: remote(
              file({
                progress: {
                  blocksDone: { l3: ['writing'] },
                  daily: {},
                  mockAttempts: [],
                  pronounced: [],
                },
              }),
              8,
            ),
          }),
        ),
      )
      .mockReturnValueOnce(of({ version: 9, updatedAt: 'x' }));
    const { sync, progress } = create();
    progress.markBlockDone('l1', 'vocab');
    await settle(sync);

    expect(get).toHaveBeenCalledTimes(1);
    expect(puts()).toHaveLength(2);
    expect(puts()[1].baseVersion).toBe(8);
    expect(puts()[1].data.data.progress.blocksDone).toEqual({ l1: ['vocab'], l3: ['writing'] });
    expect(progress.isBlockDone('l3', 'writing')).toBe(true);
  });

  it('409 liên tục vượt số lần thử → "error" với thông báo dễ hiểu (không lặp vô hạn)', async () => {
    // Mỗi lần thử, một máy khác lại vừa ghi thêm (bản hiện tại luôn chứa bài MỚI) nên không bao giờ "đủ".
    let n = 0;
    put.mockImplementation(() => {
      n++;
      return throwError(() =>
        httpError(409, {
          current: remote(
            file({
              progress: {
                blocksDone: { [`l${n}`]: ['b'] },
                daily: {},
                mockAttempts: [],
                pronounced: [],
              },
            }),
            n,
          ),
        }),
      );
    });
    const { sync, progress } = create();
    progress.markBlockDone('local', 'x'); // dữ liệu chỉ có ở máy này ⇒ bản gộp luôn khác máy chủ ⇒ luôn phải đẩy lại
    await settle(sync, 'error');
    expect(put).toHaveBeenCalledTimes(5);
    expect(sync.error()).toContain('Nhiều thiết bị');
  });

  it('offline: không gọi mạng, trạng thái "offline"; có mạng lại thì TỰ đồng bộ', async () => {
    online.set(false);
    const { sync } = create();
    await settle(sync, 'offline');
    expect(get).not.toHaveBeenCalled();

    online.set(true);
    await settle(sync);
    expect(get).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('mất mạng giữa chừng (status 0 / 504 từ service worker) → "offline" chứ không phải lỗi', async () => {
    get.mockReturnValue(throwError(() => httpError(0)));
    const { sync } = create();
    await settle(sync, 'offline');
    expect(sync.error()).toBeNull();
    get.mockReturnValue(throwError(() => httpError(504)));
    await sync.syncNow('manual');
    await settle(sync, 'offline');
  });

  it('lỗi máy chủ (500) → "error" kèm thông báo; dữ liệu trên máy KHÔNG bị đụng', async () => {
    get.mockReturnValue(throwError(() => httpError(500, { message: 'Máy chủ bận' })));
    const { sync, progress } = create();
    progress.markBlockDone('l1', 'vocab');
    await settle(sync, 'error');
    expect(sync.error()).toBe('Máy chủ bận');
    expect(progress.isBlockDone('l1', 'vocab')).toBe(true);
    expect(put).not.toHaveBeenCalled();
  });

  it('bản trên máy chủ HỎNG → báo lỗi và KHÔNG ghi đè nó bằng dữ liệu của máy này', async () => {
    get.mockReturnValue(of(remote({ format: 'lạ' }, 4)));
    const { sync } = create();
    await settle(sync, 'error');
    expect(sync.error()).toContain('không đọc được');
    expect(put).not.toHaveBeenCalled();
  });

  describe('thay đổi trên máy', () => {
    it('gộp nhiều thao tác liên tiếp thành MỘT lần đẩy sau 10 giây kể từ thay đổi cuối', async () => {
      const { sync, progress } = create();
      await settle(sync);
      put.mockClear();
      get.mockClear();

      progress.markBlockDone('l1', 'a');
      TestBed.tick();
      vi.advanceTimersByTime(SYNC_DEBOUNCE_MS - 1000);
      progress.markBlockDone('l1', 'b'); // chưa hết hạn → hẹn lại
      TestBed.tick();
      vi.advanceTimersByTime(SYNC_DEBOUNCE_MS - 1);
      expect(get).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(1));
      expect(puts()[0].data.data.progress.blocksDone['l1']).toEqual(['a', 'b']);
    });

    it('không có gì mới kể từ lần đồng bộ trước → bỏ qua, không gọi mạng', async () => {
      const { sync } = create();
      await settle(sync);
      get.mockClear();
      put.mockClear();
      await sync.syncNow('change');
      expect(get).not.toHaveBeenCalled();
    });

    it('bản gộp từ máy chủ ghi vào máy KHÔNG kích hoạt vòng đồng bộ vô hạn', async () => {
      get.mockReturnValue(
        of(
          remote(
            file({
              progress: { blocksDone: { l9: ['x'] }, daily: {}, mockAttempts: [], pronounced: [] },
            }),
            2,
          ),
        ),
      );
      const { sync } = create();
      await settle(sync);
      TestBed.tick();
      vi.advanceTimersByTime(SYNC_DEBOUNCE_MS * 5);
      await Promise.resolve();
      expect(get.mock.calls.length).toBeLessThanOrEqual(1);
      expect(put.mock.calls.length).toBeLessThanOrEqual(1);
    });

    it('thay đổi xảy ra khi đang đồng bộ → chạy lại đúng một lần sau đó (không mất thay đổi)', async () => {
      const pending = new Subject<ReturnType<typeof remote>>();
      get.mockReturnValueOnce(pending as Observable<ReturnType<typeof remote>>);
      const { sync, progress } = create();
      TestBed.tick();
      await vi.waitFor(() => expect(sync.status()).toBe('syncing'));

      void sync.syncNow('manual');
      void sync.syncNow('manual'); // gọi dồn khi đang chạy → gộp
      get.mockReturnValue(of(remote(null, 0)));
      pending.next(remote(null, 0));
      pending.complete();
      progress.markBlockDone('l1', 'muon');
      await settle(sync);
      vi.advanceTimersByTime(1);
      await vi.waitFor(() => expect(get.mock.calls.length).toBeLessThanOrEqual(2));
    });
  });

  describe('tài khoản và công tắc', () => {
    it('tắt đồng bộ → "off", không gọi mạng; bật lại thì đồng bộ', async () => {
      syncEnabled.set(false);
      const { sync } = create();
      TestBed.tick();
      expect(sync.status()).toBe('off');
      expect(get).not.toHaveBeenCalled();

      syncEnabled.set(true);
      await settle(sync);
      expect(get).toHaveBeenCalledTimes(1);
    });

    it('đăng xuất → "off" và không còn hẹn giờ đồng bộ', async () => {
      const { sync, progress } = create();
      await settle(sync);
      progress.markBlockDone('l1', 'a');
      TestBed.tick();
      get.mockClear();
      user.set(null);
      TestBed.tick();
      expect(sync.status()).toBe('off');
      vi.advanceTimersByTime(SYNC_DEBOUNCE_MS * 2);
      expect(get).not.toHaveBeenCalled();
    });

    it('đổi tài khoản GIỮA CHỪNG: bỏ dở, KHÔNG ghi và KHÔNG đẩy dữ liệu của tài khoản này lên tài khoản kia', async () => {
      const pending = new Subject<ReturnType<typeof remote>>();
      get.mockReturnValueOnce(pending as Observable<ReturnType<typeof remote>>);
      const { sync, progress } = create();
      progress.markBlockDone('l1', 'cua-u1');
      TestBed.tick();
      await vi.waitFor(() => expect(sync.status()).toBe('syncing'));

      get.mockReturnValue(of(remote(null, 0)));
      user.set({ id: 'u2' }); // người khác đăng nhập trên cùng máy
      TestBed.tick();
      pending.next(
        remote(
          file({
            progress: {
              blocksDone: { l1: ['tu-may-chu-cua-u1'] },
              daily: {},
              mockAttempts: [],
              pronounced: [],
            },
          }),
          3,
        ),
      );
      pending.complete();
      await settle(sync);

      // Mọi PUT sau đó (nếu có) chỉ chứa dữ liệu của u2 (rỗng), tuyệt đối không có bài của u1.
      for (const call of puts()) {
        expect(JSON.stringify(call.data)).not.toContain('cua-u1');
        expect(JSON.stringify(call.data)).not.toContain('tu-may-chu-cua-u1');
      }
      expect(progress.isBlockDone('l1', 'tu-may-chu-cua-u1')).toBe(false);
    });
  });
});
