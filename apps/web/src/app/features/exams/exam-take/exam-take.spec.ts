import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ExamsService } from '../../../core/services/exams.service';
import { ExamDetail } from '../../../core/models/exam.model';
import { ConfirmService } from '../../../shared/ui/confirm-dialog/confirm.service';
import { ExamTake } from './exam-take';

const question = (id: string, type: 'multiple_choice' | 'essay') => ({
  id,
  type,
  content: `Câu ${id}`,
  points: 5,
  order: 1,
  options:
    type === 'multiple_choice'
      ? [
          { id: `${id}-a`, content: 'A' },
          { id: `${id}-b`, content: 'B' },
        ]
      : [],
});

const attempt = (n: number, status = 'graded', total = 5) => ({
  id: `s${n}`,
  attemptNumber: n,
  status,
  totalScore: total,
  answers: [
    {
      id: `a${n}`,
      question: { id: 'q1' },
      selectedOption: { content: 'A' },
      isCorrect: n === 2,
      essayText: null,
      score: 5,
    },
  ],
});

const detail = (over: Partial<ExamDetail> = {}): ExamDetail =>
  ({
    id: 'e1',
    title: 'Giữa kỳ',
    maxAttempts: 2,
    attemptsUsed: 0,
    attemptsAllowed: 2,
    bestScore: null,
    availability: 'open',
    questions: [question('q1', 'multiple_choice'), question('q2', 'essay')],
    mySubmissions: [],
    mySubmission: null,
    ...over,
  }) as unknown as ExamDetail;

describe('ExamTake', () => {
  let detailFn: ReturnType<typeof vi.fn>;
  let submit: ReturnType<typeof vi.fn>;
  let ask: ReturnType<typeof vi.fn>;

  async function setup(exam: ExamDetail) {
    detailFn = vi.fn().mockReturnValue(of(exam));
    submit = vi.fn().mockReturnValue(of({ id: 'new' }));
    ask = vi.fn().mockResolvedValue(true);
    await TestBed.configureTestingModule({
      imports: [ExamTake],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: 'e1' }) } },
        },
        { provide: ExamsService, useValue: { detail: detailFn, submit } },
        { provide: ConfirmService, useValue: { ask } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ExamTake);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const button = (text: string) =>
      Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes(text)) as
        HTMLButtonElement | undefined;
    return { fixture, component: fixture.componentInstance, el, button };
  }

  it('chưa làm lượt nào và còn lượt → vào thẳng form làm bài', async () => {
    const { component, el } = await setup(detail());
    expect(component.taking()).toBe(true);
    expect(el.querySelectorAll('input[type="radio"]').length).toBe(2);
    expect(el.textContent).toContain('Đã làm 0/2 lượt');
  });

  it('đã làm 1/2 lượt: xem kết quả lượt gần nhất và có nút "Làm lại" với số lượt còn lại', async () => {
    const { component, el, button } = await setup(
      detail({
        attemptsUsed: 1,
        mySubmissions: [attempt(1)] as never,
        mySubmission: attempt(1) as never,
      }),
    );
    expect(component.taking()).toBe(false);
    expect(el.textContent).toContain('Lượt 1 đã chấm xong');
    expect(el.textContent).toContain('Bạn còn 1 lượt');
    expect(button('Làm lại')).toBeTruthy();
  });

  it('nhiều lượt: chọn xem lượt khác, mặc định là lượt gần nhất', async () => {
    const { component, fixture, el } = await setup(
      detail({
        attemptsUsed: 2,
        availability: 'no_attempts_left',
        mySubmissions: [attempt(1, 'graded', 3), attempt(2, 'graded', 9)] as never,
      }),
    );
    expect(component.shownAttempt()?.attemptNumber).toBe(2);
    expect(el.textContent).toContain('tổng điểm:');
    component.viewedAttempt.set(1);
    await fixture.whenStable();
    expect(component.shownAttempt()?.attemptNumber).toBe(1);
    expect(el.textContent).toContain('Lượt 1 đã chấm xong');
  });

  it.each([
    ['no_attempts_left', 'hết lượt'],
    ['closed', 'đã đóng'],
    ['not_open', 'chưa mở'],
  ] as const)(
    'availability = %s → KHÔNG có nút làm bài, hiện lý do',
    async (availability, text) => {
      const { el, button } = await setup(
        detail({ availability, attemptsUsed: 2, mySubmissions: [attempt(1)] as never }),
      );
      expect(button('Làm lại')).toBeUndefined();
      expect(button('Làm bài')).toBeUndefined();
      expect(el.textContent?.toLowerCase()).toContain(text);
    },
  );

  it('đếm số câu chưa trả lời (trắc nghiệm chưa chọn, tự luận trống/chỉ khoảng trắng)', async () => {
    const { component } = await setup(detail());
    expect(component.unansweredCount()).toBe(2);
    component.selectOption('q1', 'q1-a');
    expect(component.unansweredCount()).toBe(1);
    component.essayAnswers.set({ q2: '   ' });
    expect(component.unansweredCount()).toBe(1);
    component.essayAnswers.set({ q2: 'bài làm' });
    expect(component.unansweredCount()).toBe(0);
  });

  it('nộp bài: hỏi xác nhận (nêu số câu bỏ trống + lượt còn lại) và chỉ nộp khi đồng ý', async () => {
    const { component } = await setup(detail());
    component.selectOption('q1', 'q1-a');

    ask.mockResolvedValueOnce(false);
    await component.submit();
    expect(submit).not.toHaveBeenCalled();
    expect(ask.mock.calls[0][0].message).toContain('1 câu chưa trả lời');
    expect(ask.mock.calls[0][0].message).toContain('1 trong 2 lượt');

    await component.submit();
    expect(submit).toHaveBeenCalledWith('e1', {
      answers: [
        { questionId: 'q1', selectedOptionId: 'q1-a', essayText: undefined },
        { questionId: 'q2', selectedOptionId: undefined, essayText: undefined },
      ],
    });
    expect(detailFn).toHaveBeenCalledTimes(2); // nộp xong tải lại để lấy lượt/trạng thái mới từ server
  });

  it('lỗi khi nộp (vd hết lượt do làm ở tab khác) → hiện lỗi, không mất bài làm đang nhập', async () => {
    const { component, el, fixture } = await setup(detail());
    submit.mockReturnValue(
      throwError(() => ({ error: { message: 'Bạn đã hết lượt làm bài kiểm tra này' } })),
    );
    component.selectOption('q1', 'q1-b');
    await component.submit();
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('hết lượt');
    expect(component.selectedOptions()['q1']).toBe('q1-b');
  });

  it('bắt đầu lượt mới xoá bài làm dở của lượt trước', async () => {
    const { component } = await setup(
      detail({ attemptsUsed: 1, mySubmissions: [attempt(1)] as never }),
    );
    component.selectOption('q1', 'q1-a');
    component.startAttempt();
    expect(component.selectedOptions()).toEqual({});
    expect(component.taking()).toBe(true);
  });
});
