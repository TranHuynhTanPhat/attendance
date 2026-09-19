import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideFlame } from '@lucide/angular';
import { I18nService } from '../../i18n/i18n.service';
import { LearningStats } from '../../learning/learning-stats';
import { SrsStore } from '../../learning/srs/srs.store';
import { LearnerSettingsStore } from '../../settings/learner-settings.store';
import { Button } from '../../../shared/ui/button/button';
import { ProgressBar } from '../../../shared/ui/progress-bar/progress-bar';

/**
 * Panel tiến độ bên phải (chỉ ≥ xl, bật bằng `data: { panel: true }` của route): tóm tắt HÔM NAY — mục tiêu
 * từ mới, lượt ôn, chuỗi ngày và số thẻ đang chờ. Cố ý không lặp lại 3 chỉ số lớn của dashboard.
 * Dùng phương thức thay vì computed vì các con số phụ thuộc "hôm nay" (đồng hồ không phải signal).
 */
@Component({
  selector: 'app-progress-panel',
  imports: [RouterLink, Button, ProgressBar, LucideFlame],
  template: `
    @let today = stats.todayStat();
    @let streak = stats.streak();
    @let counts = srs.counts();
    @let goal = learner.dailyNew();
    <section
      class="sticky top-8 space-y-5 rounded-xl border border-line bg-surface p-5"
      [attr.aria-label]="i18n.t('panel.title')"
    >
      <h2 class="font-semibold text-fg">{{ i18n.t('panel.title') }}</h2>

      <div>
        <p class="mb-1.5 text-sm text-fg-muted">
          {{ i18n.t('panel.goal', { n: today.newCards, goal }) }}
        </p>
        <app-progress-bar
          [value]="goal === 0 ? 0 : (today.newCards / goal) * 100"
          tone="ok"
          [label]="i18n.t('panel.newWords')"
        />
      </div>

      <p class="flex items-baseline justify-between text-sm">
        <span class="text-fg-muted">{{ i18n.t('panel.reviews') }}</span>
        <span class="text-lg font-semibold text-fg">{{ today.reviews }}</span>
      </p>

      <div class="flex gap-3 rounded-lg bg-surface-muted p-3">
        <svg
          lucideFlame
          [size]="20"
          class="mt-0.5 shrink-0"
          [class]="streak.activeToday ? 'text-warn' : 'text-fg-subtle'"
        ></svg>
        <p class="text-sm text-fg">
          @if (streak.activeToday) {
            {{ i18n.t('panel.streak.active') }}
          } @else if (streak.current > 0) {
            {{ i18n.t('panel.streak.idle', { n: streak.current }) }}
          } @else {
            {{ i18n.t('panel.streak.none') }}
          }
        </p>
      </div>

      @if (counts.due + counts.newAvailable > 0) {
        <div class="space-y-2">
          <p class="text-sm text-fg-muted">
            {{ i18n.t('panel.due', { n: counts.due + counts.newAvailable }) }}
          </p>
          <a
            appButton
            size="sm"
            [block]="true"
            routerLink="/review/session"
            [queryParams]="{ filter: 'due' }"
            >{{ i18n.t('panel.cta') }}</a
          >
        </div>
      }
    </section>
  `,
  host: { class: 'block' },
})
export class ProgressPanel {
  protected readonly i18n = inject(I18nService);
  protected readonly stats = inject(LearningStats);
  protected readonly srs = inject(SrsStore);
  protected readonly learner = inject(LearnerSettingsStore);
}
