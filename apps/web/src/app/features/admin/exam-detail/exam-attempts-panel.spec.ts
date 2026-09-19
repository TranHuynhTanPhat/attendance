import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ExamsService } from '../../../core/services/exams.service';
import { ExamAttemptRow } from '../../../core/models/exam.model';
import { ConfirmService } from '../../../shared/ui/confirm-dialog/confirm.service';
import { ExamAttemptsPanel } from './exam-attempts-panel';

const row = (id: string, over: Partial<ExamAttemptRow> = {}): ExamAttemptRow => ({
  student: { id, fullName: `HS ${id}`, email: `${id}@x.vn` },
  attemptsUsed: 1,
  attemptsAllowed: 1,
  bestScore: 7,
  availability: 'no_attempts_left',
  lastStatus: 'graded',
  lastSubmittedAt: '2026-09-19T03:00:00Z',
  ...over,
});

describe('ExamAttemptsPanel', () => {
  let attempts: ReturnType<typeof vi.fn>;
  let reopen: ReturnType<typeof vi.fn>;
  let ask: ReturnType<typeof vi.fn>;

  async function setup() {
    attempts = vi.fn().mockReturnValue(
      of({
        items: [
          row('a'),
          row('b', {
            attemptsUsed: 0,
            bestScore: null,
            availability: 'open',
            lastSubmittedAt: null,
          }),
        ],
        total: 2,
        page: 1,
        limit: 15,
      }),
    );
    reopen = vi.fn().mockReturnValue(of({ attemptsUsed: 1, attemptsAllowed: 2 }));
    ask = vi.fn().mockResolvedValue(true);
    await TestBed.configureTestingModule({
      imports: [ExamAttemptsPanel],
      providers: [
        { provide: ExamsService, useValue: { attempts, reopen } },
        { provide: ConfirmService, useValue: { ask } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ExamAttemptsPanel);
    fixture.componentRef.setInput('examId', 'e1');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const reopenButtons = () =>
      Array.from(el.querySelectorAll('button')).filter((b) => b.textContent?.includes('Mở lại'));
    return { fixture, el, reopenButtons };
  }

  it('tải theo đề và hiện đã dùng/tối đa, điểm cao nhất, trạng thái từng học sinh', async () => {
    const { el } = await setup();
    expect(attempts).toHaveBeenCalledWith('e1', { page: 1, limit: 15, search: undefined });
    expect(el.textContent).toContain('1 / 1');
    expect(el.textContent).toContain('Hết lượt');
    expect(el.textContent).toContain('Còn lượt');
  });

  it('mở lại: hỏi xác nhận, gọi API đúng học sinh, báo kết quả và tải lại danh sách', async () => {
    const { el, fixture, reopenButtons } = await setup();
    attempts.mockClear();
    reopenButtons()[0].click();
    await fixture.whenStable();
    await fixture.whenStable();

    expect(ask.mock.calls[0][0].title).toContain('HS a');
    expect(reopen).toHaveBeenCalledWith('e1', 'a');
    expect(el.textContent).toContain('Đã cấp thêm 1 lượt cho HS a (1/2 lượt)');
    expect(attempts).toHaveBeenCalledTimes(1);
  });

  it('người dùng huỷ xác nhận → KHÔNG cấp lượt', async () => {
    const { fixture, reopenButtons } = await setup();
    ask.mockResolvedValue(false);
    reopenButtons()[0].click();
    await fixture.whenStable();
    await fixture.whenStable();
    expect(reopen).not.toHaveBeenCalled();
  });

  it('bấm đúp không cộng hai lượt: lần bấm thứ hai bị bỏ qua khi lần đầu chưa xong', async () => {
    const { fixture, reopenButtons } = await setup();
    let finish!: () => void;
    reopen.mockReturnValue(
      new (await import('rxjs')).Observable((subscriber) => {
        finish = () => {
          subscriber.next({ attemptsUsed: 1, attemptsAllowed: 2 });
          subscriber.complete();
        };
      }),
    );
    reopenButtons()[0].click();
    await fixture.whenStable();
    await fixture.whenStable();
    reopenButtons()[0].click();
    await fixture.whenStable();
    await fixture.whenStable();
    expect(reopen).toHaveBeenCalledTimes(1);
    finish();
  });

  it('lỗi từ server được hiển thị', async () => {
    const { el, fixture, reopenButtons } = await setup();
    reopen.mockReturnValue(
      throwError(() => ({ error: { message: 'Học sinh không thuộc lớp của đề kiểm tra này' } })),
    );
    reopenButtons()[0].click();
    await fixture.whenStable();
    await fixture.whenStable();
    expect(el.textContent).toContain('không thuộc lớp');
  });
});
