import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nKey } from '../../core/i18n/dict.vi';
import { I18nService } from '../../core/i18n/i18n.service';
import { HskBand, HskVersion, Lang, bandsOf } from '../../core/models/learning/hsk.model';
import { DevicePrefsStore, HanziSize, ThemePref } from '../../core/settings/device-prefs.store';
import {
  DAILY_NEW_OPTIONS,
  LISTEN_SPEEDS,
  LearnerSettingsStore,
} from '../../core/settings/learner-settings.store';
import { BackupError, LearnerBackupService } from '../../core/learning/backup.service';
import { LearningSyncService, SyncStatus } from '../../core/learning/sync/learning-sync.service';
import { DownloadManager } from '../../core/offline/download-manager';
import { formatBytes } from '../../core/utils/format-bytes.util';
import { todayIso } from '../../core/utils/date.util';
import { Button } from '../../shared/ui/button/button';
import { Card } from '../../shared/ui/card/card';
import { ConfirmService } from '../../shared/ui/confirm-dialog/confirm.service';
import { Segmented, SegmentedOption } from '../../shared/ui/segmented/segmented';
import { ToggleChip } from '../../shared/ui/toggle-chip/toggle-chip';

const SYNC_STATUS_KEY: Record<SyncStatus, I18nKey> = {
  off: 'sync.status.off',
  idle: 'sync.status.idle',
  syncing: 'sync.status.syncing',
  offline: 'sync.status.offline',
  error: 'sync.status.error',
};

@Component({
  selector: 'app-settings',
  imports: [Card, Segmented, RouterLink, Button, ToggleChip],
  templateUrl: './settings.html',
})
export class Settings {
  protected readonly i18n = inject(I18nService);
  protected readonly prefs = inject(DevicePrefsStore);
  protected readonly learner = inject(LearnerSettingsStore);
  private readonly backup = inject(LearnerBackupService);
  private readonly confirm = inject(ConfirmService);
  protected readonly downloads = inject(DownloadManager);
  protected readonly sync = inject(LearningSyncService);

  protected readonly syncStatusText = computed(() =>
    this.i18n.t(SYNC_STATUS_KEY[this.sync.status()]),
  );
  /** Giờ đồng bộ gần nhất theo ngôn ngữ giao diện; null nếu phiên này chưa đồng bộ lần nào. */
  protected readonly lastSynced = computed(() => {
    const at = this.sync.lastSyncedAt();
    return at === null
      ? null
      : new Intl.DateTimeFormat(this.i18n.locale(), {
          dateStyle: 'short',
          timeStyle: 'short',
        }).format(at);
  });
  protected readonly syncBusy = computed(() => this.sync.status() === 'syncing');

  /** Dung lượng trình duyệt cho origin này (nếu biết); đọc lại sau mỗi lần thay đổi gói tải. */
  protected readonly storage = signal<{ used: string; quota: string } | null>(null);

  /** Kết quả lần xuất/nhập gần nhất (đọc bằng trình đọc màn hình qua role=status). */
  protected readonly dataMessage = signal<{ kind: 'ok' | 'error'; text: string } | null>(null);

  protected readonly themeOptions = computed<SegmentedOption<ThemePref>[]>(() => [
    { value: 'system', label: this.i18n.t('settings.theme.system') },
    { value: 'light', label: this.i18n.t('settings.theme.light') },
    { value: 'dark', label: this.i18n.t('settings.theme.dark') },
  ]);
  protected readonly hanziOptions = computed<SegmentedOption<HanziSize>[]>(() => [
    { value: 'sm', label: this.i18n.t('settings.hanzi.sm') },
    { value: 'md', label: this.i18n.t('settings.hanzi.md') },
    { value: 'lg', label: this.i18n.t('settings.hanzi.lg') },
  ]);
  protected readonly langOptions: SegmentedOption<Lang>[] = [
    { value: 'vi', label: 'Tiếng Việt' },
    { value: 'en', label: 'English' },
  ];
  protected readonly dailyOptions: SegmentedOption<number>[] = DAILY_NEW_OPTIONS.map((n) => ({
    value: n,
    label: String(n),
  }));
  protected readonly listenSpeedOptions: SegmentedOption<number>[] = LISTEN_SPEEDS.map((s) => ({
    value: s,
    label: `${s}×`,
  }));
  protected readonly versionOptions: SegmentedOption<HskVersion>[] = [
    { value: '3.0', label: 'HSK 3.0' },
    { value: '2.0', label: 'HSK 2.0' },
  ];
  protected readonly bandOptions = computed<SegmentedOption<HskBand>[]>(() =>
    bandsOf(this.learner.hskVersion()).map((b) => ({ value: b, label: String(b) })),
  );

  protected setSync(enabled: boolean): void {
    this.prefs.setSyncEnabled(enabled);
  }

  protected syncNow(): void {
    if (this.syncBusy()) return;
    void this.sync.syncNow('manual');
  }

  protected setDaily(n: number): void {
    this.learner.update({ dailyNew: n });
  }

  protected setListenSpeed(speed: number): void {
    this.learner.setListenSpeed(speed);
  }

  protected setVersion(version: HskVersion): void {
    this.learner.setVersion(version);
  }

  protected setBand(band: HskBand): void {
    this.learner.update({ band });
  }

  protected exportData(): void {
    const blob = new Blob([this.backup.export()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `attendx-progress-${todayIso()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  protected async importData(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // cho phép chọn lại cùng một file
    if (!file) return;

    const text = await file.text();
    try {
      this.backup.parse(text); // kiểm tra trước khi hỏi: file hỏng thì không làm phiền người dùng
    } catch (error) {
      this.dataMessage.set({
        kind: 'error',
        text:
          error instanceof BackupError
            ? `${this.i18n.t('settings.import.error')} (${error.message})`
            : this.i18n.t('settings.import.error'),
      });
      return;
    }

    const accepted = await this.confirm.ask({
      title: this.i18n.t('settings.import.confirmTitle'),
      message: this.i18n.t('settings.import.confirmMessage'),
      tone: 'danger',
    });
    if (!accepted) return;

    this.backup.import(text);
    this.dataMessage.set({ kind: 'ok', text: this.i18n.t('settings.import.ok') });
  }

  constructor() {
    // Đọc lại mức dùng bộ nhớ mỗi khi tổng dung lượng các gói tải đổi.
    effect(() => {
      this.downloads.totalBytes();
      void this.refreshStorage();
    });
  }

  protected bytes(value: number): string {
    return formatBytes(value, this.i18n.locale());
  }

  protected async removeAllDownloads(): Promise<void> {
    const accepted = await this.confirm.ask({
      title: this.i18n.t('offline.settings.removeAll'),
      message: this.i18n.t('offline.settings.removeAllMessage'),
      confirmLabel: this.i18n.t('offline.dl.remove.confirm'),
      tone: 'danger',
    });
    if (!accepted) return;
    await this.downloads.removeAll();
    this.dataMessage.set({ kind: 'ok', text: this.i18n.t('offline.settings.removed') });
  }

  private async refreshStorage(): Promise<void> {
    const estimate = await this.downloads.storageEstimate();
    this.storage.set(
      estimate ? { used: this.bytes(estimate.usage), quota: this.bytes(estimate.quota) } : null,
    );
  }
}
