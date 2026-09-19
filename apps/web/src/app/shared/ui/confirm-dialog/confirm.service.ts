import { Injectable, signal } from '@angular/core';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** `danger` tô đỏ nút xác nhận (hành động mất dữ liệu). */
  tone?: 'brand' | 'danger';
}

interface PendingConfirm {
  options: ConfirmOptions;
  resolve: (accepted: boolean) => void;
}

/**
 * Hộp thoại xác nhận bằng Promise, vẽ bởi `<app-confirm-host />` đặt ở root.
 * Dùng được trong guard: `canDeactivate: () => confirm.ask({...})`.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly pendingState = signal<PendingConfirm | null>(null);
  readonly pending = this.pendingState.asReadonly();

  ask(options: ConfirmOptions): Promise<boolean> {
    // Một hộp thoại tại một thời điểm: yêu cầu mới huỷ yêu cầu đang treo.
    this.pendingState()?.resolve(false);
    return new Promise<boolean>((resolve) => this.pendingState.set({ options, resolve }));
  }

  answer(accepted: boolean): void {
    const current = this.pendingState();
    this.pendingState.set(null);
    current?.resolve(accepted);
  }
}
