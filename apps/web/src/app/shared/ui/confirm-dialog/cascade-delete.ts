import { Observable, firstValueFrom } from 'rxjs';
import { apiErrorDependents, apiErrorStatus } from '../../../core/utils/http-error.util';
import { ConfirmService } from './confirm.service';

export interface CascadeDeleteOptions {
  confirm: ConfirmService;
  /** Hộp xác nhận đầu tiên ("Xoá lớp X?"). */
  title: string;
  message: string;
  /** Gọi API xoá; `force = true` là lần gọi lại sau khi người dùng đã xác nhận mất dữ liệu liên quan. */
  remove: (force: boolean) => Observable<unknown>;
  /** Diễn giải số bản ghi sẽ mất, dựng từ `dependents` của lỗi 409. */
  describeDependents: (dependents: Record<string, number>) => string;
}

/**
 * Xoá một bản ghi có thể kéo theo dữ liệu con (lớp, topic). Xác nhận → thử xoá → nếu backend trả 409 kèm
 * `dependents` thì hỏi lại CÓ NÊU SỐ LIỆU rồi mới xoá với `force`. Trả `true` nếu đã xoá, `false` nếu người dùng
 * huỷ. Lỗi khác 409 được ném lại cho màn hình xử lý.
 */
export async function deleteWithCascadeConfirm(options: CascadeDeleteOptions): Promise<boolean> {
  const { confirm, remove } = options;
  const accepted = await confirm.ask({
    title: options.title,
    message: options.message,
    confirmLabel: 'Xóa',
    tone: 'danger',
  });
  if (!accepted) return false;

  try {
    await firstValueFrom(remove(false));
    return true;
  } catch (error) {
    const dependents = apiErrorStatus(error) === 409 ? apiErrorDependents(error) : null;
    if (!dependents) throw error;

    const sure = await confirm.ask({
      title: 'Dữ liệu liên quan sẽ bị xóa',
      message: options.describeDependents(dependents),
      confirmLabel: 'Vẫn xóa',
      tone: 'danger',
    });
    if (!sure) return false;
    await firstValueFrom(remove(true));
    return true;
  }
}
