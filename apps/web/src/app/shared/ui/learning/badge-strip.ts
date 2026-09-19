import { Component, computed, inject, input } from '@angular/core';
import {
  type LucideIcon,
  LucideBookOpen,
  LucideCircleCheck,
  LucideDynamicIcon,
  LucideFlame,
  LucideFootprints,
  LucideGraduationCap,
  LucideRepeat,
  LucideTimer,
  LucideTrophy,
} from '@lucide/angular';
import { BadgeIcon, BadgeState } from '../../../core/learning/badges';
import { I18nService } from '../../../core/i18n/i18n.service';
import { ProgressBar } from '../progress-bar/progress-bar';

const ICON: Record<BadgeIcon, LucideIcon> = {
  footprints: LucideFootprints,
  flame: LucideFlame,
  book: LucideBookOpen,
  repeat: LucideRepeat,
  graduation: LucideGraduationCap,
  timer: LucideTimer,
  trophy: LucideTrophy,
};

// Bảng tra tĩnh, mỗi trạng thái một bộ class loại trừ nhau.
const CARD = {
  earned: 'border-ok-line bg-ok-soft',
  locked: 'border-line bg-surface',
} as const;
const MEDAL = {
  earned: 'bg-ok text-surface',
  locked: 'bg-surface-muted text-fg-subtle',
} as const;
const LAYOUT = {
  strip: 'flex snap-x gap-3 overflow-x-auto pb-2',
  grid: 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3',
} as const;
const ITEM = { strip: 'w-40 shrink-0 snap-start', grid: '' } as const;

/**
 * Huy hiệu. `strip` = dải ngang cuộn được (không chiếm nhiều chỗ ở dashboard); `grid` = lưới đầy đủ.
 * Trạng thái luôn có chữ ("Đã đạt" / tiến độ x/y) chứ không chỉ dựa vào màu.
 */
@Component({
  selector: 'app-badge-strip',
  imports: [LucideDynamicIcon, LucideCircleCheck, ProgressBar],
  template: `
    <ul [class]="layoutClass()" role="list" [attr.aria-label]="i18n.t('badges.strip')">
      @for (badge of badges(); track badge.def.id) {
        <li class="rounded-xl border p-3" [class]="itemClass(badge)">
          <span
            class="inline-flex h-10 w-10 items-center justify-center rounded-full"
            [class]="medalClass[badge.earned ? 'earned' : 'locked']"
          >
            <svg [lucideIcon]="icons[badge.def.icon]" [size]="20"></svg>
          </span>
          <p class="mt-2 text-sm font-semibold text-fg">{{ i18n.t(badge.def.title) }}</p>
          <p class="mt-0.5 text-xs text-fg-muted">{{ i18n.t(badge.def.description) }}</p>
          @if (badge.earned) {
            <p class="mt-2 inline-flex items-center gap-1 text-xs font-medium text-ok">
              <svg lucideCircleCheck [size]="14"></svg>
              {{ i18n.t('badge.earned') }}
            </p>
          } @else {
            <div class="mt-2">
              <app-progress-bar [value]="badge.percent" [label]="i18n.t(badge.def.title)" />
              <p class="mt-1 text-[11px] text-fg-subtle">
                {{ i18n.t('badge.locked') }} ·
                {{ i18n.t('badge.progress', { value: badge.value, target: badge.def.target }) }}
              </p>
            </div>
          }
        </li>
      }
    </ul>
  `,
  host: { class: 'block' },
})
export class BadgeStrip {
  protected readonly i18n = inject(I18nService);

  readonly badges = input.required<BadgeState[]>();
  readonly layout = input<'strip' | 'grid'>('strip');

  protected readonly icons = ICON;
  protected readonly medalClass = MEDAL;
  protected readonly layoutClass = computed(() => LAYOUT[this.layout()]);

  protected itemClass(badge: BadgeState): string {
    return `${CARD[badge.earned ? 'earned' : 'locked']} ${ITEM[this.layout()]}`.trim();
  }
}
