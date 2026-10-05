import { Injectable, computed, inject } from '@angular/core';
import {
  DEFAULT_HSK_VERSION,
  HskBand,
  HskVersion,
  MAX_BAND,
  versionOf,
} from '../models/learning/hsk.model';
import { UserScopedStore } from '../storage/user-scoped-store';
import { CLOCK } from '../utils/clock';

export interface DialogueToggles {
  hanzi: boolean;
  pinyin: boolean;
  meaning: boolean;
}

/** Cài đặt học tập theo TÀI KHOẢN (khác với DevicePrefs theo thiết bị). */
export interface LearnerSettings {
  onboarded: boolean;
  /** Phiên bản chuẩn HSK đang học (3.0/2.0); thiếu (dữ liệu/bản đồng bộ từ máy cũ) ⇒ 3.0 — đọc qua `hskVersion`. */
  version?: HskVersion;
  band: HskBand;
  /** Số thẻ mới thêm vào ôn tập mỗi ngày. */
  dailyNew: number;
  dialogue: DialogueToggles;
  /** Tốc độ phát ở màn Hội thoại (có cả mức nhanh hơn 1×); 1 = tốc độ giọng chuẩn. */
  dialogueSpeed: number;
  /** Tốc độ phát âm thanh của câu hỏi nghe (luyện tập + thi thử); 1 = tốc độ giọng chuẩn. */
  listenSpeed: number;
  /**
   * Lần sửa cuối (epoch ms) — để đồng bộ nhiều thiết bị: khi hai máy khác nhau về cài đặt thì bản sửa MUỘN HƠN thắng
   * (xem `mergeSettings`). 0 = chưa từng sửa (mặc định), nên luôn thua bản đã được người dùng chỉnh ở máy khác.
   */
  updatedAt: number;
}

export const DAILY_NEW_OPTIONS = [5, 10, 20, 30] as const;

/**
 * Các mức tốc độ cho câu hỏi nghe. Chỉ có mức bằng hoặc chậm hơn 1×: mục đích là nghe rõ từng âm.
 * Màn hội thoại có bộ mức riêng (`DIALOGUE_SPEEDS`, có cả 1.25×) vì mục đích khác: nghe cả đoạn hội thoại.
 */
export const LISTEN_SPEEDS = [0.6, 0.75, 0.9, 1] as const;
export type ListenSpeed = (typeof LISTEN_SPEEDS)[number];

export const DIALOGUE_SPEEDS = [0.75, 1, 1.25] as const;
export type DialogueSpeed = (typeof DIALOGUE_SPEEDS)[number];

/** Chỉ nhận đúng các mức cho phép; dữ liệu cũ/hỏng/sửa tay rơi về 1×. */
const speedOf = <T extends number>(allowed: readonly T[], value: unknown): T =>
  typeof value === 'number' && (allowed as readonly number[]).includes(value)
    ? (value as T)
    : (1 as T);
const asListenSpeed = (value: unknown): ListenSpeed => speedOf(LISTEN_SPEEDS, value);
const asDialogueSpeed = (value: unknown): DialogueSpeed => speedOf(DIALOGUE_SPEEDS, value);

const defaults = (): LearnerSettings => ({
  onboarded: false,
  version: DEFAULT_HSK_VERSION,
  band: 1,
  dailyNew: 10,
  dialogue: { hanzi: true, pinyin: true, meaning: false },
  dialogueSpeed: 1,
  listenSpeed: 1,
  updatedAt: 0,
});

@Injectable({ providedIn: 'root' })
export class LearnerSettingsStore extends UserScopedStore<LearnerSettings> {
  private readonly clock = inject(CLOCK);
  readonly settings = this.state.asReadonly();
  readonly onboarded = computed(() => this.state().onboarded);
  /** Luôn là một phiên bản hợp lệ (dữ liệu cũ/hỏng ⇒ 3.0). */
  readonly hskVersion = computed<HskVersion>(() => versionOf(this.state()));
  readonly band = computed(() => this.state().band);
  readonly dailyNew = computed(() => this.state().dailyNew);
  readonly dialogue = computed(() => this.state().dialogue);
  /** Luôn là một mức hợp lệ: dữ liệu cũ chưa có trường này, hoặc bị sửa/hỏng, đều rơi về 1×. */
  readonly listenSpeed = computed<ListenSpeed>(() => asListenSpeed(this.state().listenSpeed));
  readonly dialogueSpeed = computed<DialogueSpeed>(() =>
    asDialogueSpeed(this.state().dialogueSpeed),
  );

  constructor() {
    super('settings', defaults);
  }

  /** Dành cho guard: đồng bộ tài khoản trước khi đọc để không dính dữ liệu của user trước đó. */
  isOnboarded(): boolean {
    this.syncUser();
    return this.state().onboarded;
  }

  update(patch: Partial<LearnerSettings>): void {
    this.state.update((s) => ({ ...s, ...patch, updatedAt: this.clock() }));
  }

  /** Đổi phiên bản HSK; band vượt mức tối đa của phiên bản mới (vd 8 → HSK 2.0) bị kéo về band cao nhất. */
  setVersion(version: HskVersion): void {
    this.state.update((s) => ({
      ...s,
      version,
      band: Math.min(s.band, MAX_BAND[version]) as HskBand,
      updatedAt: this.clock(),
    }));
  }

  /** Bỏ qua giá trị không thuộc `LISTEN_SPEEDS` (không lưu số tuỳ ý vào cài đặt). */
  setListenSpeed(speed: number): void {
    if (asListenSpeed(speed) !== speed) return;
    this.state.update((s) => ({ ...s, listenSpeed: speed, updatedAt: this.clock() }));
  }

  /** Bỏ qua giá trị không thuộc `DIALOGUE_SPEEDS`. */
  setDialogueSpeed(speed: number): void {
    if (asDialogueSpeed(speed) !== speed) return;
    this.state.update((s) => ({ ...s, dialogueSpeed: speed, updatedAt: this.clock() }));
  }

  setDialogueToggle(key: keyof DialogueToggles, value: boolean): void {
    this.state.update((s) => ({
      ...s,
      dialogue: { ...s.dialogue, [key]: value },
      updatedAt: this.clock(),
    }));
  }
}
