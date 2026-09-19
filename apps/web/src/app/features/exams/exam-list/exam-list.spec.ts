import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ExamsService } from '../../../core/services/exams.service';
import { Exam } from '../../../core/models/exam.model';
import { ExamList } from './exam-list';

const exam = (over: Partial<Exam> = {}): Exam =>
  ({
    id: 'e1',
    title: 'Giữa kỳ',
    class: { name: 'Lớp A' },
    maxAttempts: 1,
    attemptsUsed: 0,
    attemptsAllowed: 1,
    bestScore: null,
    availability: 'open',
    mySubmission: null,
    ...over,
  }) as Exam;

describe('ExamList', () => {
  async function setup(items: Exam[]) {
    await TestBed.configureTestingModule({
      imports: [ExamList],
      providers: [
        provideRouter([]),
        {
          provide: ExamsService,
          useValue: {
            list: vi.fn().mockReturnValue(of({ items, total: items.length, page: 1, limit: 10 })),
          },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ExamList);
    await fixture.whenStable();
    return {
      fixture,
      component: fixture.componentInstance,
      el: fixture.nativeElement as HTMLElement,
    };
  }

  it.each([
    ['chưa làm, còn lượt', { availability: 'open', attemptsUsed: 0 }, 'Chưa làm'],
    [
      'đã dùng 1/3 lượt',
      { availability: 'open', attemptsUsed: 1, attemptsAllowed: 3 },
      'Còn 2 lượt',
    ],
    ['hết lượt', { availability: 'no_attempts_left', attemptsUsed: 1 }, 'Hết lượt'],
    ['đề chưa mở', { availability: 'not_open' }, 'Chưa mở'],
    ['đề đã đóng', { availability: 'closed' }, 'Đã đóng'],
  ] as [string, Partial<Exam>, string][])(
    'nhãn trạng thái: %s → "%s"',
    async (_name, over, label) => {
      const { component } = await setup([]);
      expect(component.statusOf(exam(over)).label).toBe(label);
    },
  );

  it('dòng phụ: số lượt đã làm, điểm cao nhất (kể cả 0), đang chờ chấm', async () => {
    const { component } = await setup([]);
    expect(component.details(exam())).toEqual([]); // đề 1 lượt chưa làm: không có gì để nói
    expect(component.details(exam({ maxAttempts: 3, attemptsAllowed: 3 }))).toEqual([
      'Đã làm 0/3 lượt',
    ]);
    expect(component.details(exam({ attemptsUsed: 2, attemptsAllowed: 3, bestScore: 0 }))).toEqual([
      'Đã làm 2/3 lượt',
      'Điểm cao nhất: 0',
    ]);
    expect(
      component.details(
        exam({ attemptsUsed: 1, mySubmission: { status: 'grading' } as Exam['mySubmission'] }),
      ),
    ).toContain('Đang chờ chấm');
  });

  it('hiển thị danh sách kèm nhãn và cho phép tìm kiếm', async () => {
    const { el } = await setup([
      exam({ title: 'Đề một' }),
      exam({ id: 'e2', title: 'Đề hai', availability: 'closed' }),
    ]);
    expect(el.textContent).toContain('Đề một');
    expect(el.textContent).toContain('Đã đóng');
    expect(el.querySelector('input[type="search"]')).not.toBeNull();
  });
});
