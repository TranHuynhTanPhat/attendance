import { Observable, of, throwError } from 'rxjs';
import { deleteWithCascadeConfirm } from './cascade-delete';
import { ConfirmService } from './confirm.service';

describe('deleteWithCascadeConfirm', () => {
  const conflict = (dependents: Record<string, number>) => ({
    status: 409,
    error: { message: 'còn dữ liệu', dependents },
  });

  function setup(answers: boolean[], remove: (force: boolean) => Observable<unknown>) {
    const ask = vi.fn();
    for (const a of answers) ask.mockResolvedValueOnce(a);
    const removeSpy = vi.fn(remove);
    const options = {
      confirm: { ask } as unknown as ConfirmService,
      title: 'Xoá lớp?',
      message: 'Lớp A',
      remove: removeSpy,
      describeDependents: (d: Record<string, number>) => `mất ${d['schedules']} buổi học`,
    };
    return { ask, removeSpy, run: () => deleteWithCascadeConfirm(options) };
  }

  it('người dùng huỷ ở hộp đầu → không gọi API', async () => {
    const { run, removeSpy } = setup([false], () => of(null));
    expect(await run()).toBe(false);
    expect(removeSpy).not.toHaveBeenCalled();
  });

  it('không còn dữ liệu con → xoá luôn, chỉ hỏi MỘT lần', async () => {
    const { run, removeSpy, ask } = setup([true], () => of({ message: 'ok' }));
    expect(await run()).toBe(true);
    expect(removeSpy).toHaveBeenCalledExactlyOnceWith(false);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('409 kèm dependents → hỏi lại CÓ SỐ LIỆU, đồng ý thì xoá với force', async () => {
    const { run, removeSpy, ask } = setup([true, true], (force) =>
      force ? of(null) : throwError(() => conflict({ schedules: 3 })),
    );
    expect(await run()).toBe(true);
    expect(removeSpy.mock.calls.map((c) => c[0])).toEqual([false, true]);
    expect(ask.mock.calls[1][0]).toMatchObject({ message: 'mất 3 buổi học', tone: 'danger' });
  });

  it('409 rồi người dùng từ chối xoá dây chuyền → không xoá, trả false', async () => {
    const { run, removeSpy } = setup([true, false], () =>
      throwError(() => conflict({ schedules: 3 })),
    );
    expect(await run()).toBe(false);
    expect(removeSpy).toHaveBeenCalledTimes(1);
  });

  it('lỗi khác (500, 409 không có dependents) được ném lại cho màn hình xử lý', async () => {
    const boom = { status: 500, error: { message: 'lỗi' } };
    await expect(setup([true], () => throwError(() => boom)).run()).rejects.toBe(boom);
    const plain409 = { status: 409, error: { message: 'trùng tên' } };
    await expect(setup([true], () => throwError(() => plain409)).run()).rejects.toBe(plain409);
  });
});
