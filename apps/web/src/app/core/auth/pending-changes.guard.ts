import { CanDeactivateFn } from '@angular/router';

/** Màn hình có thể chặn việc rời đi (vd đang làm bài thi). */
export interface CanLeave {
  /** true = cho rời; Promise để hỏi xác nhận người dùng. */
  canLeave(): boolean | Promise<boolean>;
}

/** Gắn vào `canDeactivate` của route; màn nào không cài `canLeave` thì luôn cho rời. */
export const pendingChangesGuard: CanDeactivateFn<Partial<CanLeave>> = (component) =>
  component.canLeave?.() ?? true;
