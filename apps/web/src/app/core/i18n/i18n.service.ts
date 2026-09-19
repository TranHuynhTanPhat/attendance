import { Injectable, computed, inject } from '@angular/core';
import { Lang, Localized } from '../models/learning/hsk.model';
import { DevicePrefsStore } from '../settings/device-prefs.store';
import { I18nKey, vi } from './dict.vi';
import { en } from './dict.en';

/**
 * i18n nhỏ gọn: gọi `i18n.t('key')` trực tiếp trong template. Vì `t()` đọc signal `lang`, template
 * tự cập nhật khi đổi ngôn ngữ (không cần pipe impure).
 * `LOCALE_ID` của app cố định 'vi' (DatePipe) → màn mới định dạng ngày/số bằng `Intl` với `locale()`.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly prefs = inject(DevicePrefsStore);

  readonly lang = this.prefs.lang;
  readonly locale = computed(() => (this.lang() === 'en' ? 'en-US' : 'vi-VN'));

  t(key: I18nKey, params?: Record<string, string | number>): string {
    const dict: Record<I18nKey, string> = this.lang() === 'en' ? en : vi;
    let text = dict[key] ?? vi[key];
    if (params) {
      for (const [name, value] of Object.entries(params)) {
        text = text.replaceAll(`{${name}}`, String(value));
      }
    }
    return text;
  }

  /** Chọn bản dịch của nội dung bài học; thiếu `en` thì dùng `vi`. */
  loc(text: Localized | null | undefined): string {
    if (!text) return '';
    return (this.lang() === 'en' && text.en) || text.vi;
  }

  setLang(lang: Lang): void {
    this.prefs.setLang(lang);
  }
}
