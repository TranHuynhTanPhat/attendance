import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { I18nService } from '../../core/i18n/i18n.service';
import { FocusChrome } from '../../core/layout/focus-chrome';
import { HSK_BANDS, HskBand, Lang } from '../../core/models/learning/hsk.model';
import { DevicePrefsStore } from '../../core/settings/device-prefs.store';
import {
  DAILY_NEW_OPTIONS,
  LearnerSettingsStore,
} from '../../core/settings/learner-settings.store';
import { Button } from '../../shared/ui/button/button';
import { HskBadge } from '../../shared/ui/hsk-badge/hsk-badge';

interface LangChoice {
  value: Lang;
  label: string;
  hint: string;
}

/** Lần đầu vào app: ngôn ngữ → cấp HSK mục tiêu → số thẻ mới mỗi ngày. Có thể bỏ qua bất cứ lúc nào. */
@Component({
  selector: 'app-onboarding',
  imports: [Button, HskBadge],
  templateUrl: './onboarding.html',
})
export class Onboarding {
  private readonly router = inject(Router);
  private readonly learner = inject(LearnerSettingsStore);
  private readonly prefs = inject(DevicePrefsStore);
  protected readonly i18n = inject(I18nService);

  protected readonly totalSteps = 3;
  protected readonly bands = HSK_BANDS;
  protected readonly goals = DAILY_NEW_OPTIONS;
  protected readonly languages: LangChoice[] = [
    { value: 'vi', label: 'Tiếng Việt', hint: 'Mặc định' },
    { value: 'en', label: 'English', hint: 'Default: Vietnamese' },
  ];

  protected readonly step = signal(1);
  protected readonly band = signal<HskBand>(this.learner.band());
  protected readonly daily = signal<number>(this.learner.dailyNew());

  constructor() {
    // Không có nút ✕: lối thoát duy nhất là "Bỏ qua" hoặc hoàn tất (✕ → /home sẽ bị guard đẩy lại đây).
    inject(FocusChrome).configure({ title: this.i18n.t('app.name'), closable: false });
  }

  protected chooseLang(lang: Lang): void {
    this.prefs.setLang(lang);
  }

  protected next(): void {
    if (this.step() < this.totalSteps) this.step.update((s) => s + 1);
    else this.finish();
  }

  protected back(): void {
    if (this.step() > 1) this.step.update((s) => s - 1);
  }

  protected finish(): void {
    this.learner.update({ onboarded: true, band: this.band(), dailyNew: this.daily() });
    void this.router.navigateByUrl('/home');
  }
}
