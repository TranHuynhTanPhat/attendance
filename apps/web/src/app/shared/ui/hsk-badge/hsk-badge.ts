import { Component, computed, inject, input } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { HskBand } from '../../../core/models/learning/hsk.model';

// Bảng tra tĩnh cho Tailwind. Luôn hiện SỐ band cùng màu nên không chỉ dựa vào màu để phân biệt.
const BAND_BG: Record<HskBand, string> = {
  1: 'bg-band-1',
  2: 'bg-band-2',
  3: 'bg-band-3',
  4: 'bg-band-4',
  5: 'bg-band-5',
  6: 'bg-band-6',
  7: 'bg-band-7',
  8: 'bg-band-8',
  9: 'bg-band-9',
};

/** Badge cấp độ HSK, cùng một kiểu ở mọi nơi (từ vựng, bài tập, kết quả). */
@Component({
  selector: 'app-hsk-badge',
  template: '{{ label() }}',
  host: {
    '[class]': 'classes()',
    '[attr.aria-label]': 'label()',
  },
})
export class HskBadge {
  private readonly i18n = inject(I18nService);

  readonly band = input.required<HskBand>();
  readonly size = input<'sm' | 'md'>('sm');

  protected readonly label = computed(() => this.i18n.t('common.hsk', { band: this.band() }));
  protected readonly classes = computed(
    () =>
      `inline-flex items-center rounded-md font-semibold text-white ${BAND_BG[this.band()]} ${
        this.size() === 'md' ? 'px-2.5 py-1 text-sm' : 'px-1.5 py-0.5 text-[11px]'
      }`,
  );
}
