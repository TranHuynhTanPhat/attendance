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
  /** Tốc độ phát âm thanh của câu hỏi nghe (luyện tập + thi thử); 1 = tốc độ giọng chuẩn. */
  listenSpeed: number;
}

export const DAILY_NEW_OPTIONS = [5, 10, 20, 30] as const;

/**
 * Các mức tốc độ cho câu hỏi nghe. Chỉ có mức bằng hoặc chậm hơn 1×: mục đích là nghe rõ từng âm.
 * (Màn hội thoại có bộ chọn tốc độ riêng 0.75/1/1.25×, không lưu.)
 */
export const LISTEN_SPEEDS = [0.6, 0.75, 0.9, 1] as const;
export type ListenSpeed = (typeof LISTEN_SPEEDS)[number];

const asListenSpeed = (value: unknown): ListenSpeed =>
  typeof value === 'number' && (LISTEN_SPEEDS as readonly number[]).includes(value)
    ? (value as ListenSpeed)
    : 1;

const defaults = (): LearnerSettings => ({
  onboarded: false,
  band: 1,
  dailyNew: 10,
  dialogue: { hanzi: true, pinyin: true, meaning: false },
  offlineScope: 'lesson',
  listenSpeed: 1,
});

@Injectable({ providedIn: 'root' })
export class LearnerSettingsStore extends UserScopedStore<LearnerSettings> {
  readonly settings = this.state.asReadonly();
  readonly onboarded = computed(() => this.state().onboarded);
  readonly band = computed(() => this.state().band);
  readonly dailyNew = computed(() => this.state().dailyNew);
  readonly dialogue = computed(() => this.state().dialogue);
  /** Luôn là một mức hợp lệ: dữ liệu cũ chưa có trường này, hoặc bị sửa/hỏng, đều rơi về 1×. */
  readonly listenSpeed = computed<ListenSpeed>(() => asListenSpeed(this.state().listenSpeed));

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

  /** Bỏ qua giá trị không thuộc `LISTEN_SPEEDS` (không lưu số tuỳ ý vào cài đặt). */
  setListenSpeed(speed: number): void {
    if (asListenSpeed(speed) !== speed) return;
    this.state.update((s) => ({ ...s, listenSpeed: speed }));
  }

  setDialogueToggle(key: keyof DialogueToggles, value: boolean): void {
    this.state.update((s) => ({ ...s, dialogue: { ...s.dialogue, [key]: value } }));
  }
}
