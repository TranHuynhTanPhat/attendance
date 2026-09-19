import { Injectable, inject } from '@angular/core';
import { LearnerSettingsStore } from '../settings/learner-settings.store';
import { ProgressStore } from './progress.store';
import { SrsStore } from './srs/srs.store';
import { LearningSnapshot } from './learning-snapshot';

const FORMAT = 'attendx-learning-backup';
const VERSION = 1;

export interface BackupFile {
  format: typeof FORMAT;
  version: number;
  exportedAt: string;
  data: { settings: unknown; progress: unknown; srs: unknown };
}

export class BackupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupError';
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Xuất/nhập tiến độ học ra file JSON. Dữ liệu chỉ nằm ở localStorage của thiết bị này nên đây là lưới an toàn
 * khi đổi máy hoặc xoá dữ liệu trình duyệt. Nhập luôn kiểm tra cấu trúc trước khi ghi đè bất cứ thứ gì.
 */
@Injectable({ providedIn: 'root' })
export class LearnerBackupService {
  private readonly progress = inject(ProgressStore);
  private readonly srs = inject(SrsStore);
  private readonly settings = inject(LearnerSettingsStore);

  /** Chắc chắn ba store đang giữ dữ liệu của ĐÚNG tài khoản hiện tại (effect nạp lại của chúng có thể chưa chạy). */
  ensureUser(): void {
    this.settings.ensureUser();
    this.progress.ensureUser();
    this.srs.ensureUser();
  }

  /** Dữ liệu học hiện tại của tài khoản đang đăng nhập (đọc từ ba store). */
  snapshot(): LearningSnapshot {
    return {
      settings: this.settings.snapshot(),
      progress: this.progress.snapshot(),
      srs: this.srs.snapshot(),
    };
  }

  /** Thay TOÀN BỘ dữ liệu học bằng `snapshot` (trường còn thiếu được bù mặc định). */
  apply(snapshot: LearningSnapshot): void {
    this.settings.restore(snapshot.settings);
    this.progress.restore(snapshot.progress);
    this.srs.restore(snapshot.srs);
  }

  buildFile(snapshot: LearningSnapshot, now: Date = new Date()): BackupFile {
    return {
      format: FORMAT,
      version: VERSION,
      exportedAt: now.toISOString(),
      data: { ...snapshot },
    };
  }

  export(now: Date = new Date()): string {
    return JSON.stringify(this.buildFile(this.snapshot(), now), null, 2);
  }

  /** Kiểm tra và giải mã file sao lưu; ném `BackupError` nếu không hợp lệ. Không ghi gì. */
  parse(text: string): BackupFile {
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new BackupError('Không phải JSON hợp lệ.');
    }
    if (!isRecord(json) || json['format'] !== FORMAT)
      throw new BackupError('Không phải file sao lưu của ứng dụng.');
    if (typeof json['version'] !== 'number' || json['version'] > VERSION)
      throw new BackupError('Phiên bản file sao lưu không được hỗ trợ.');

    const data = json['data'];
    if (!isRecord(data)) throw new BackupError('Thiếu dữ liệu.');
    const { settings, progress, srs } = data;
    if (!isRecord(settings)) throw new BackupError('Thiếu cài đặt học tập.');
    if (!isRecord(progress) || !isRecord(progress['daily']) || !isRecord(progress['blocksDone']))
      throw new BackupError('Tiến độ học không hợp lệ.');
    if (!isRecord(srs) || !isRecord(srs['cards']))
      throw new BackupError('Bộ thẻ ôn tập không hợp lệ.');
    return json as unknown as BackupFile;
  }

  /** Nhập toàn bộ (thay thế dữ liệu hiện tại). Chỉ ghi sau khi mọi phần đã được kiểm tra hợp lệ. */
  import(text: string): void {
    this.apply(this.parse(text).data as unknown as LearningSnapshot);
  }
}
