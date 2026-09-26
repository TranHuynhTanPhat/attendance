import { Component, computed, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { I18nService } from '../../../core/i18n/i18n.service';
import { I18nKey } from '../../../core/i18n/dict.vi';
import { TAB_BLOCK_TYPES, blockRoute, orderedBlocks } from '../../../core/learning/lesson-routes';
import { Lesson, LessonBlockType } from '../../../core/models/learning/content.model';
import { HskBadge } from '../../../shared/ui/hsk-badge/hsk-badge';

export const BLOCK_LABEL: Record<LessonBlockType, I18nKey> = {
  vocabulary: 'block.vocabulary',
  grammar: 'block.grammar',
  dialogue: 'block.dialogue',
  writing: 'block.writing',
  exercises: 'block.exercises',
};

/** Đầu trang của mọi màn block: đường dẫn, tên bài, và thanh chuyển nhanh giữa các block. */
@Component({
  selector: 'app-lesson-header',
  imports: [RouterLink, RouterLinkActive, HskBadge],
  template: `
    <nav
      class="flex flex-wrap items-center gap-1 text-sm text-fg-muted"
      [attr.aria-label]="i18n.t('learn.breadcrumb')"
    >
      <a routerLink="/learn" class="hover:text-fg hover:underline">{{ i18n.t('nav.learn') }}</a>
      <span aria-hidden="true">›</span>
      <a [routerLink]="['/learn', lesson().id]" class="hover:text-fg hover:underline">{{
        i18n.loc(lesson().title)
      }}</a>
    </nav>

    <div class="mt-2 flex items-center gap-3">
      <app-hsk-badge [band]="lesson().band" size="md" />
      <h1 class="text-2xl font-semibold text-fg">{{ i18n.loc(lesson().title) }}</h1>
    </div>

    <div
      class="mt-4 flex gap-1 overflow-x-auto overflow-y-visible border-b border-line"
      role="tablist"
    >
      @for (tab of tabs(); track tab.type) {
        <a
          [routerLink]="tab.route"
          routerLinkActive
          #rla="routerLinkActive"
          ariaCurrentWhenActive="page"
          role="tab"
          class="-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium transition-colors"
          [class.border-brand]="rla.isActive"
          [class.text-brand-text]="rla.isActive"
          [class.border-transparent]="!rla.isActive"
          [class.text-fg-muted]="!rla.isActive"
        >
          {{ i18n.t(tab.label) }}
        </a>
      }
    </div>
  `,
  host: { class: 'block' },
})
export class LessonHeader {
  protected readonly i18n = inject(I18nService);

  readonly lesson = input.required<Lesson>();

  protected readonly tabs = computed(() =>
    orderedBlocks(this.lesson())
      .filter((b) => TAB_BLOCK_TYPES.includes(b.type))
      .map((b) => ({
        type: b.type,
        label: BLOCK_LABEL[b.type],
        route: blockRoute(this.lesson().id, b.type),
      })),
  );
}
