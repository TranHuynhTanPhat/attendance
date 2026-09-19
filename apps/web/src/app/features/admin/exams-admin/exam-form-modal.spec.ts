import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ExamsService } from '../../../core/services/exams.service';
import { Exam } from '../../../core/models/exam.model';
import { Class } from '../../../core/models/class.model';
import { Topic } from '../../../core/models/topic.model';
import { toDatetimeLocal } from '../../../core/utils/date.util';
import { ExamFormModal } from './exam-form-modal';

const classes = [
  { id: 'c1', name: 'Lớp A' },
  { id: 'c2', name: 'Lớp B' },
] as Class[];
const topics = [
  { id: 't1', name: 'Topic 1' },
  { id: 't2', name: 'Topic 2' },
] as Topic[];

describe('ExamFormModal', () => {
  let create: ReturnType<typeof vi.fn>;
  let update: ReturnType<typeof vi.fn>;

  async function setup(exam: Exam | null = null) {
    create = vi.fn().mockReturnValue(of({ id: 'new' }));
    update = vi.fn().mockReturnValue(of({ id: 'e1' }));
    await TestBed.configureTestingModule({
      imports: [ExamFormModal],
      providers: [{ provide: ExamsService, useValue: { create, update } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(ExamFormModal);
    fixture.componentRef.setInput('classes', classes);
    fixture.componentRef.setInput('topics', topics);
    fixture.componentRef.setInput('exam', exam);
    fixture.componentRef.setInput('open', true);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const field = (id: string) =>
      el.querySelector(`#${id}`) as HTMLInputElement | HTMLSelectElement;
    const type = async (id: string, value: string) => {
      const input = field(id);
      input.value = value;
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    const checkTopic = async (index: number) => {
      const boxes = el.querySelectorAll('input[type="checkbox"]');
      (boxes[index] as HTMLInputElement).click();
      await fixture.whenStable();
    };
    const submit = async () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
    };
    const error = () => el.querySelector('[role="alert"]')?.textContent?.trim();
    return { fixture, el, field, type, checkTopic, submit, error };
  }

  it('tạo đề: mặc định 1 lượt, không giới hạn thời gian; gửi null cho hai mốc', async () => {
    const { type, checkTopic, submit, fixture } = await setup();
    let saved: unknown;
    fixture.componentInstance.saved.subscribe((e) => (saved = e));

    await type('exam-title', '  Giữa kỳ  ');
    await checkTopic(0);
    await submit();

    expect(create).toHaveBeenCalledWith({
      title: 'Giữa kỳ',
      description: undefined,
      classId: 'c1',
      topicIds: ['t1'],
      maxAttempts: 1,
      openAt: null,
      closeAt: null,
    });
    expect(saved).toEqual({ id: 'new' });
  });

  it('thiếu tiêu đề/topic → báo lỗi, không gọi API', async () => {
    const { submit, error } = await setup();
    await submit();
    expect(error()).toContain('tiêu đề');
    expect(create).not.toHaveBeenCalled();
  });

  it.each(['0', '11', '1.5', ''])('số lượt "%s" không hợp lệ → báo lỗi', async (value) => {
    const { type, checkTopic, submit, error } = await setup();
    await type('exam-title', 'Đề');
    await checkTopic(0);
    await type('exam-max-attempts', value);
    await submit();
    expect(error()).toContain('từ 1 đến 10');
    expect(create).not.toHaveBeenCalled();
  });

  it('đóng đề không sau mở đề → báo lỗi', async () => {
    const { type, checkTopic, submit, error } = await setup();
    await type('exam-title', 'Đề');
    await checkTopic(0);
    await type('exam-open-at', '2026-09-20T10:00');
    await type('exam-close-at', '2026-09-20T10:00');
    await submit();
    expect(error()).toContain('sau thời điểm mở');
    expect(create).not.toHaveBeenCalled();
  });

  it('mốc thời gian được đổi sang ISO (UTC) khi gửi', async () => {
    const { type, checkTopic, submit } = await setup();
    await type('exam-title', 'Đề');
    await checkTopic(0);
    await type('exam-open-at', '2026-09-20T08:00');
    await type('exam-close-at', '2026-09-20T09:30');
    await submit();
    const payload = create.mock.calls[0][0];
    expect(payload.openAt).toBe(new Date(2026, 8, 20, 8, 0).toISOString());
    expect(payload.closeAt).toBe(new Date(2026, 8, 20, 9, 30).toISOString());
  });

  describe('sửa đề', () => {
    const exam = {
      id: 'e1',
      title: 'Cũ',
      description: 'Mô tả cũ',
      class: { id: 'c2' },
      topics: [{ id: 't2' }],
      maxAttempts: 3,
      openAt: new Date(2026, 8, 20, 8, 0).toISOString(),
      closeAt: null,
    } as unknown as Exam;

    it('nạp sẵn dữ liệu của đề đang sửa', async () => {
      const { field, el } = await setup(exam);
      expect((field('exam-title') as HTMLInputElement).value).toBe('Cũ');
      expect((field('exam-class') as HTMLSelectElement).value).toBe('c2');
      expect((field('exam-max-attempts') as HTMLInputElement).value).toBe('3');
      expect((field('exam-open-at') as HTMLInputElement).value).toBe(toDatetimeLocal(exam.openAt));
      expect((field('exam-close-at') as HTMLInputElement).value).toBe('');
      const boxes = Array.from(el.querySelectorAll('input[type="checkbox"]')) as HTMLInputElement[];
      expect(boxes.map((b) => b.checked)).toEqual([false, true]);
    });

    it('xoá mô tả và mốc mở đề → gửi chuỗi rỗng / null để server XOÁ chúng', async () => {
      const { type, submit } = await setup(exam);
      await type('exam-description', '');
      await type('exam-open-at', '');
      await submit();
      expect(update).toHaveBeenCalledWith(
        'e1',
        expect.objectContaining({
          description: '',
          openAt: null,
          closeAt: null,
          maxAttempts: 3,
          topicIds: ['t2'],
        }),
      );
      expect(create).not.toHaveBeenCalled();
    });
  });

  it('hiện thông báo lỗi của server và cho thử lại', async () => {
    const { type, checkTopic, submit, error } = await setup();
    create.mockReturnValue(throwError(() => ({ error: { message: 'Lớp không tồn tại' } })));
    await type('exam-title', 'Đề');
    await checkTopic(0);
    await submit();
    expect(error()).toBe('Lớp không tồn tại');
  });
});
