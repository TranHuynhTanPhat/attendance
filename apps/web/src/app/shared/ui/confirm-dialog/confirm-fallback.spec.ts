import { TestBed } from '@angular/core/testing';
import { ConfirmFallback } from './confirm-fallback';
import { ConfirmService } from './confirm.service';

describe('ConfirmFallback', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function setup(answer: boolean) {
    const confirmDialog = vi.fn().mockReturnValue(answer);
    vi.stubGlobal('confirm', confirmDialog);
    await TestBed.configureTestingModule({ imports: [ConfirmFallback] }).compileComponents();
    const fixture = TestBed.createComponent(ConfirmFallback);
    await fixture.whenStable();
    return { service: TestBed.inject(ConfirmService), confirmDialog, fixture };
  }

  it('yêu cầu xác nhận được trả lời bằng hộp thoại của trình duyệt (đồng ý → true)', async () => {
    const { service, confirmDialog, fixture } = await setup(true);
    const answered = service.ask({ title: 'Xoá lớp?', message: 'Không hoàn tác được' });
    await fixture.whenStable();
    await expect(answered).resolves.toBe(true);
    expect(confirmDialog).toHaveBeenCalledWith('Xoá lớp?\n\nKhông hoàn tác được');
  });

  it('người dùng bấm Huỷ → false (không treo mãi)', async () => {
    const { service, fixture } = await setup(false);
    const answered = service.ask({ title: 'Nộp bài?', message: 'x' });
    await fixture.whenStable();
    await expect(answered).resolves.toBe(false);
  });

  it('xử lý được NHIỀU yêu cầu liên tiếp (khối @defer đã lỗi không tự thử lại)', async () => {
    const { service, confirmDialog, fixture } = await setup(true);
    for (let i = 0; i < 3; i++) {
      const answered = service.ask({ title: `Hỏi ${i}`, message: 'm' });
      await fixture.whenStable();
      await expect(answered).resolves.toBe(true);
    }
    expect(confirmDialog).toHaveBeenCalledTimes(3);
    expect(service.pending()).toBeNull();
  });
});
