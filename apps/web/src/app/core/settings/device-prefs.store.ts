import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { Lang } from '../models/learning/hsk.model';
import { LocalStore } from '../storage/local-store';

export type ThemePref = 'system' | 'light' | 'dark';
export type HanziSize = 'sm' | 'md' | 'lg';

/** Tuỳ chọn theo THIẾT BỊ (không theo user) vì trang đăng nhập cần dùng trước khi biết user là ai. */
export interface DevicePrefs {
  theme: ThemePref;
  hanziSize: HanziSize;
  lang: Lang;
  /** Đồng bộ tiến độ học với tài khoản trên máy này (mặc định BẬT). Theo thiết bị: máy dùng chung có thể tắt. */
  syncEnabled: boolean;
}

/** Khớp với script khởi động trong index.html. */
export const DEVICE_PREFS_KEY = 'learn:v1:device';

const defaults = (): DevicePrefs => ({
  theme: 'system',
  hanziSize: 'md',
  lang: 'vi',
  syncEnabled: true,
});

@Injectable({ providedIn: 'root' })
export class DevicePrefsStore {
  private readonly storage = inject(LocalStore);
  private readonly doc = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly state = signal<DevicePrefs>({
    ...defaults(),
    ...this.storage.read<Partial<DevicePrefs>>(DEVICE_PREFS_KEY, () => ({})),
  });
  private readonly systemDark = signal(false);

  readonly theme = computed(() => this.state().theme);
  readonly hanziSize = computed(() => this.state().hanziSize);
  readonly lang = computed(() => this.state().lang);
  readonly syncEnabled = computed(() => this.state().syncEnabled !== false);
  /** Theme thực sự áp dụng (đã giải quyết 'system'). */
  readonly resolvedTheme = computed<'light' | 'dark'>(() => {
    const theme = this.theme();
    return theme === 'system' ? (this.systemDark() ? 'dark' : 'light') : theme;
  });

  constructor() {
    if (!this.isBrowser) return;

    if (typeof matchMedia === 'function') {
      const media = matchMedia('(prefers-color-scheme: dark)');
      this.systemDark.set(media.matches);
      media.addEventListener('change', (e) => this.systemDark.set(e.matches));
    }

    effect(() => {
      const root = this.doc.documentElement;
      root.dataset['theme'] = this.resolvedTheme();
      root.dataset['hanzi'] = this.hanziSize();
      root.lang = this.lang();
    });
    effect(() => {
      this.storage.write(DEVICE_PREFS_KEY, this.state());
    });
    this.storage.onChange((key) => {
      if (key === DEVICE_PREFS_KEY || key === null) {
        this.state.set({
          ...defaults(),
          ...this.storage.read<Partial<DevicePrefs>>(DEVICE_PREFS_KEY, () => ({})),
        });
      }
    });
  }

  setTheme(theme: ThemePref): void {
    this.state.update((s) => ({ ...s, theme }));
  }

  setHanziSize(hanziSize: HanziSize): void {
    this.state.update((s) => ({ ...s, hanziSize }));
  }

  setLang(lang: Lang): void {
    this.state.update((s) => ({ ...s, lang }));
  }

  setSyncEnabled(syncEnabled: boolean): void {
    this.state.update((s) => ({ ...s, syncEnabled }));
  }
}
