import { isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  Injectable,
  PLATFORM_ID,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../auth/auth.service';
import { ApiService } from '../../http/api.service';
import { isNetworkDown } from '../../offline/network-errors';
import { OnlineService } from '../../offline/online.service';
import { DevicePrefsStore } from '../../settings/device-prefs.store';
import { CLOCK } from '../../utils/clock';
import { apiErrorMessage, apiErrorStatus } from '../../utils/http-error.util';
import { BackupError, LearnerBackupService } from '../backup.service';
import { LearningSnapshot } from '../learning-snapshot';
import { mergeSnapshots, stableStringify } from './learning-merge';

/** `off`: chưa đăng nhập hoặc đã tắt · `idle`: đã đồng bộ · `syncing` · `offline`: chờ có mạng · `error`. */
export type SyncStatus = 'off' | 'idle' | 'syncing' | 'offline' | 'error';
export type SyncReason = 'login' | 'change' | 'online' | 'visible' | 'manual';

interface RemoteState {
  data: unknown;
  version: number;
  updatedAt: string | null;
}

/** Sau chừng này ms kể từ thay đổi cuối mới đẩy lên (gộp nhiều thao tác học liên tiếp thành một lần). */
export const SYNC_DEBOUNCE_MS = 10_000;
/** Quay lại tab (visible) chỉ kéo về nếu lần đồng bộ trước đã lâu hơn ngần này. */
const VISIBLE_MIN_INTERVAL_MS = 30_000;
/** Số lần thử lại khi bị 409 liên tục (hai máy đồng bộ dồn dập). */
const MAX_ATTEMPTS = 5;

class RemoteDataError extends Error {}
class TooManyConflictsError extends Error {}

/**
 * Đồng bộ tiến độ học (cài đặt học + tiến độ + bộ thẻ ôn tập) của tài khoản giữa các thiết bị. Server chỉ là kho JSON có
 * phiên bản (`GET/PUT /learning/state`, compare-and-swap); mọi việc GỘP dữ liệu làm ở đây bằng `mergeSnapshots`
 * (giao hoán, kết hợp, lũy đẳng, không làm mất tiến độ). Luồng một lần đồng bộ:
 *   GET bản máy chủ → gộp với bản trên máy → ghi lại vào máy nếu đổi → PUT nếu khác máy chủ; 409 (máy khác vừa ghi) →
 *   lấy luôn bản hiện tại trong phản hồi, gộp và thử lại.
 * Kích hoạt: sau đăng nhập/đổi tài khoản, 10 giây sau thay đổi cuối, khi có mạng trở lại, khi quay lại tab, và nút thủ công.
 * KHÔNG bao giờ đẩy dữ liệu của tài khoản này lên tài khoản khác: uid được chốt lúc bắt đầu, đổi giữa chừng thì bỏ dở.
 */
@Injectable({ providedIn: 'root' })
export class LearningSyncService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly backup = inject(LearnerBackupService);
  private readonly prefs = inject(DevicePrefsStore);
  private readonly online = inject(OnlineService);
  private readonly clock = inject(CLOCK);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly status = signal<SyncStatus>('off');
  readonly error = signal<string | null>(null);
  /** Epoch ms của lần đồng bộ thành công gần nhất trong phiên này. */
  readonly lastSyncedAt = signal<number | null>(null);

  private active = false;
  private running = false;
  private rerun = false;
  private timer?: ReturnType<typeof setTimeout>;
  /** Trạng thái các store ngay sau lần đồng bộ thành công gần nhất — để bỏ qua khi chưa có gì mới. */
  private lastSyncedHash: string | null = null;
  private lastAttemptAt = 0;

  constructor() {
    if (!this.isBrowser) return;

    effect(() => {
      const uid = this.auth.currentUser()?.id ?? null;
      const enabled = this.prefs.syncEnabled();
      untracked(() => this.onSessionChange(uid, enabled));
    });
    effect(() => {
      // Đọc snapshot trong effect để theo dõi mọi thay đổi của ba store; chỉ đặt lịch, việc so sánh làm lúc chạy.
      this.backup.snapshot();
      untracked(() => {
        if (this.active) this.arm(SYNC_DEBOUNCE_MS);
      });
    });
    effect(() => {
      const online = this.online.online();
      untracked(() => {
        if (online && this.status() === 'offline') void this.syncNow('online');
      });
    });

    const onVisibility = () => {
      if (!this.active) return;
      if (document.visibilityState === 'hidden') {
        // Người học sắp rời trang: đẩy nốt thay đổi đang chờ thay vì đợi hết 10 giây.
        if (this.timer !== undefined) void this.syncNow('change');
      } else if (this.clock() - this.lastAttemptAt > VISIBLE_MIN_INTERVAL_MS) {
        void this.syncNow('visible');
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearTimeout(this.timer);
    });
  }

  private onSessionChange(uid: string | null, enabled: boolean): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.lastSyncedHash = null;
    this.rerun = false;
    this.error.set(null);
    this.lastSyncedAt.set(null);
    this.active = uid !== null && enabled;
    if (!this.active) {
      this.status.set('off');
      return;
    }
    this.status.set('idle');
    void this.syncNow('login');
  }

  private arm(delayMs: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.syncNow('change');
    }, delayMs);
  }

  /** Đồng bộ ngay. Gọi khi đang chạy thì gộp thành đúng một lần chạy lại sau khi lần hiện tại xong. */
  async syncNow(reason: SyncReason = 'manual'): Promise<void> {
    if (!this.active) return;
    const uid = this.auth.currentUser()?.id;
    if (!uid) return;
    if (this.running) {
      this.rerun = true;
      return;
    }
    if (reason === 'change') {
      this.backup.ensureUser();
      if (stableStringify(this.backup.snapshot()) === this.lastSyncedHash) return;
    }
    if (!this.online.online()) {
      this.status.set('offline');
      return;
    }

    clearTimeout(this.timer);
    this.timer = undefined;
    this.running = true;
    this.lastAttemptAt = this.clock();
    this.status.set('syncing');
    this.error.set(null);
    try {
      await this.reconcile(uid);
      if (this.stale(uid)) return;
      this.lastSyncedHash = stableStringify(this.backup.snapshot());
      this.lastSyncedAt.set(this.clock());
      this.status.set('idle');
    } catch (error) {
      if (this.stale(uid)) return;
      const status = apiErrorStatus(error);
      if (status !== undefined && isNetworkDown(status)) {
        this.status.set('offline');
      } else {
        this.status.set('error');
        this.error.set(this.messageOf(error));
      }
    } finally {
      this.running = false;
      if (this.rerun && this.active) {
        this.rerun = false;
        this.arm(0);
      }
    }
  }

  /** Tài khoản đã đổi/đăng xuất/tắt đồng bộ kể từ lúc bắt đầu → bỏ dở, không đụng gì nữa. */
  private stale(uid: string): boolean {
    return !this.active || this.auth.currentUser()?.id !== uid;
  }

  private async reconcile(uid: string): Promise<void> {
    // Effect nạp lại của ba store có thể chưa chạy sau khi đổi tài khoản: nạp NGAY để không gộp nhầm dữ liệu tài khoản cũ.
    this.backup.ensureUser();
    let remote = await firstValueFrom(this.api.get<RemoteState>('learning/state'));

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      if (this.stale(uid)) return;

      // Đọc bản trên máy → gộp → ghi lại: KHÔNG có `await` ở giữa nên người học không thể chen một thao tác vào
      // khoảng đó rồi bị `apply` ghi đè.
      const local = this.backup.snapshot();
      const remoteSnapshot = remote.data === null ? null : this.parseRemote(remote.data);
      const merged = remoteSnapshot ? mergeSnapshots(local, remoteSnapshot) : local;
      const mergedText = stableStringify(merged);
      if (stableStringify(local) !== mergedText) this.backup.apply(merged);
      if (remoteSnapshot && stableStringify(remoteSnapshot) === mergedText) return; // máy chủ đã có đủ

      try {
        await firstValueFrom(
          this.api.put('learning/state', {
            baseVersion: remote.version,
            data: this.backup.buildFile(merged, new Date(this.clock())),
          }),
        );
        return;
      } catch (error) {
        const current = (error as { error?: { current?: RemoteState } })?.error?.current;
        if (apiErrorStatus(error) === 409 && current) {
          remote = current; // máy khác vừa ghi: gộp với bản mới nhất rồi thử lại, khỏi gọi thêm GET
          continue;
        }
        throw error;
      }
    }
    throw new TooManyConflictsError();
  }

  private parseRemote(data: unknown): LearningSnapshot {
    try {
      return this.backup.parse(JSON.stringify(data)).data as unknown as LearningSnapshot;
    } catch (error) {
      // Bản trên máy chủ hỏng: KHÔNG ghi đè nó bằng dữ liệu của máy này (có thể còn cứu được), chỉ báo lỗi.
      if (error instanceof BackupError) throw new RemoteDataError(error.message);
      throw error;
    }
  }

  private messageOf(error: unknown): string {
    if (error instanceof RemoteDataError) return 'Dữ liệu tiến độ trên máy chủ không đọc được.';
    if (error instanceof TooManyConflictsError) {
      return 'Nhiều thiết bị đang đồng bộ cùng lúc. Hãy thử lại sau ít giây.';
    }
    return apiErrorMessage(error, 'Không đồng bộ được tiến độ. Hãy thử lại sau.');
  }
}
