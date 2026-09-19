import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { LucideCircleCheck } from '@lucide/angular';
import { I18nService } from '../../../core/i18n/i18n.service';
import { blockRoute, nextAvailableBlock } from '../../../core/learning/lesson-routes';
import { ProgressStore } from '../../../core/learning/progress.store';
import { SrsStore } from '../../../core/learning/srs/srs.store';
import { Lesson, LessonBlock } from '../../../core/models/learning/content.model';
import { Button } from '../../../shared/ui/button/button';
import { BLOCK_LABEL } from './lesson-header';

/** Cuối trang block: đánh dấu hoàn thành rồi sang block kế tiếp (hoặc về trang bài nếu hết). */
@Component({
  selector: 'app-block-footer',
  imports: [Button, LucideCircleCheck],
  template: `
    <div
      class="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4"
    >
      @if (done()) {
        <span class="inline-flex items-center gap-2 text-sm font-medium text-ok">
          <svg lucideCircleCheck [size]="18"></svg>
          {{ i18n.t('block.done') }}
        </span>
      } @else {
        <span class="text-sm text-fg-muted">{{ i18n.t('block.doneHint') }}</span>
      }
      <button appButton type="button" (click)="complete()">
        @if (next(); as n) {
          {{ i18n.t('block.doneNext', { next: i18n.t(nextLabel()) }) }}
        } @else {
          {{ i18n.t('block.doneFinish') }}
        }
      </button>
    </div>
  `,
  host: { class: 'block' },
})
export class BlockFooter {
  protected readonly i18n = inject(I18nService);
  private readonly progress = inject(ProgressStore);
  private readonly srs = inject(SrsStore);
  private readonly router = inject(Router);

  readonly lesson = input.required<Lesson>();
  readonly block = input.required<LessonBlock>();

  protected readonly done = computed(() =>
    this.progress.isBlockDone(this.lesson().id, this.block().id),
  );
  protected readonly next = computed(() => nextAvailableBlock(this.lesson(), this.block().type));
  protected readonly nextLabel = computed(() => BLOCK_LABEL[this.next()?.type ?? 'vocabulary']);

  protected complete(): void {
    const block = this.block();
    this.progress.markBlockDone(this.lesson().id, block.id);
    // Hoàn thành phần Từ vựng → các từ vào bộ thẻ ôn tập (thẻ mới).
    if (block.type === 'vocabulary') this.srs.addWords(block.wordIds);
    const next = this.next();
    void this.router.navigate(
      next ? blockRoute(this.lesson().id, next.type) : ['/learn', this.lesson().id],
    );
  }
}
