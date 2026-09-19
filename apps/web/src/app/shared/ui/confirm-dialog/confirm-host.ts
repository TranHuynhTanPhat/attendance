import { Component, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { Button } from '../button/button';
import { Modal } from '../modal/modal';
import { ConfirmService } from './confirm.service';

/** Vẽ hộp thoại xác nhận do `ConfirmService.ask()` yêu cầu. Đặt một lần ở app root. */
@Component({
  selector: 'app-confirm-host',
  imports: [Modal, Button],
  template: `
    @let req = confirm.pending();
    <app-modal
      [open]="!!req"
      [title]="req?.options?.title ?? ''"
      size="sm"
      (closed)="confirm.answer(false)"
    >
      <p class="text-sm text-slate-600">{{ req?.options?.message }}</p>
      <div class="mt-5 flex justify-end gap-2">
        <button appButton variant="secondary" type="button" (click)="confirm.answer(false)">
          {{ req?.options?.cancelLabel ?? i18n.t('common.cancel') }}
        </button>
        <button
          appButton
          type="button"
          [variant]="req?.options?.tone === 'danger' ? 'danger' : 'primary'"
          (click)="confirm.answer(true)"
        >
          {{ req?.options?.confirmLabel ?? i18n.t('common.confirm') }}
        </button>
      </div>
    </app-modal>
  `,
})
export class ConfirmHost {
  protected readonly confirm = inject(ConfirmService);
  protected readonly i18n = inject(I18nService);
}
