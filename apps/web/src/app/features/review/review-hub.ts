import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideClock, LucideSparkles, LucideTriangleAlert } from '@lucide/angular';
import { I18nService } from '../../core/i18n/i18n.service';
import { SrsStore } from '../../core/learning/srs/srs.store';
import { Button } from '../../shared/ui/button/button';
import { StatTile } from '../../shared/ui/stat-tile/stat-tile';

/** Trang Ôn tập: số thẻ đến hạn / thẻ mới hôm nay / từ hay quên, và nút vào phiên ôn. */
@Component({
  selector: 'app-review-hub',
  imports: [RouterLink, Button, StatTile, LucideClock, LucideSparkles, LucideTriangleAlert],
  templateUrl: './review-hub.html',
})
export class ReviewHub {
  private readonly srs = inject(SrsStore);
  protected readonly i18n = inject(I18nService);

  protected readonly counts = computed(() => this.srs.counts());
  protected readonly toStudy = computed(() => this.counts().due + this.counts().newAvailable);
}
