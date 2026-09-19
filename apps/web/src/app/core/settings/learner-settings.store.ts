import { Injectable, computed } from '@angular/core';
import { HskBand } from '../models/learning/hsk.model';
import { UserScopedStore } from '../storage/user-scoped-store';

export interface DialogueToggles {
  hanzi: boolean;
  pinyin: boolean;
  meaning: boolean;
}

/** Cài đặt học tập theo TÀI KHOẢN (khác với DevicePrefs theo thiết bị). */
export interface LearnerSettings {
  onboarded: boolean;
  band: HskBand;
  /** Số thẻ mới thêm vào ôn tập mỗi ngày. */
  dailyNew: number;
  dialogue: DialogueToggles;
  offlineScope: 'lesson' | 'level';
}

export const DAILY_NEW_OPTIONS = [5, 10, 20, 30] as const;

const defaults = (): LearnerSettings => ({
  onboarded: false,
  band: 1,
  dailyNew: 10,
  dialogue: { hanzi: true, pinyin: true, meaning: false },
  offlineScope: 'lesson',
});

@Injectable({ providedIn: 'root' })
export class LearnerSettingsStore extends UserScopedStore<LearnerSettings> {
  readonly settings = this.state.asReadonly();
  readonly onboarded = computed(() => this.state().onboarded);
  readonly band = computed(() => this.state().band);
  readonly dailyNew = computed(() => this.state().dailyNew);
  readonly dialogue = computed(() => this.state().dialogue);

  constructor() {
    super('settings', defaults);
  }

  /** Dành cho guard: đồng bộ tài khoản trước khi đọc để không dính dữ liệu của user trước đó. */
  isOnboarded(): boolean {
    this.syncUser();
    return this.state().onboarded;
  }

  update(patch: Partial<LearnerSettings>): void {
    this.state.update((s) => ({ ...s, ...patch }));
  }

  setDialogueToggle(key: keyof DialogueToggles, value: boolean): void {
    this.state.update((s) => ({ ...s, dialogue: { ...s.dialogue, [key]: value } }));
  }
}
