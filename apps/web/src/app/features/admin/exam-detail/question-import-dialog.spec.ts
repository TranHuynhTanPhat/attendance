import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ExamsService } from '../../../core/services/exams.service';
import { QuestionImportDialog } from './question-import-dialog';

const CSV_OK =
  'type,content,points,optionA,optionB,correct\nmultiple_choice,Q1,2,a,b,A\nessay,Q2,3,,,\n';
const CSV_BAD =
  'type,content,points,optionA,optionB,correct\nmultiple_choice,Q1,2,a,b,A\nmultiple_choice,Q2,2,a,,C\n';

describe('QuestionImportDialog', () => {
  let addQuestionsBulk: ReturnType<typeof vi.fn>;

  async function setup() {
    addQuestionsBulk = vi.fn().mockReturnValue(of({ created: 2, questionIds: ['x', 'y'] }));
    await TestBed.configureTestingModule({
      imports: [QuestionImportDialog],
      providers: [{ provide: ExamsService, useValue: { addQuestionsBulk } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(QuestionImportDialog);
    fixture.componentRef.setInput('examId', 'e1');
    fixture.componentRef.setInput('open', true);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const pick = async (text: string, name = 'cau-hoi.csv') => {
      const input = el.querySelector('#import-file') as HTMLInputElement;
      Object.defineProperty(input, 'files', {
        value: [new File([text], name)],
        configurable: true,
      });
      input.dispatchEvent(new Event('change'));
      for (let i = 0; i < 5; i++) await fixture.whenStable(); // đọc file là bất đồng bộ
    };
    const importButton = () =>
      Array.from(el.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Nhập'),
      ) as HTMLButtonElement;
    return { fixture, el, pick, importButton };
  }

  it('file hợp lệ: xem trước mọi câu, cho nhập, gửi MỘT lần rồi báo số câu đã thêm', async () => {
    const { fixture, el, pick, importButton } = await setup();
    let imported: number | undefined;
    fixture.componentInstance.imported.subscribe((n) => (imported = n));

    await pick(CSV_OK);
    expect(el.textContent).toContain('2 câu hỏi');
    expect(el.textContent).toContain('tất cả đều hợp lệ');
    expect(importButton().disabled).toBe(false);

    importButton().click();
    await fixture.whenStable();
    expect(addQuestionsBulk).toHaveBeenCalledTimes(1);
    expect(addQuestionsBulk.mock.calls[0][0]).toBe('e1');
    expect(addQuestionsBulk.mock.calls[0][1].questions).toHaveLength(2);
    expect(imported).toBe(2);
  });

  it('có dòng lỗi: liệt kê lỗi theo dòng và KHÔNG cho nhập', async () => {
    const { el, pick, importButton } = await setup();
    await pick(CSV_BAD);
    expect(el.textContent).toContain('1 câu có lỗi');
    expect(el.textContent).toContain('Dòng 3');
    expect(importButton().disabled).toBe(true);
    expect(addQuestionsBulk).not.toHaveBeenCalled();
  });

  it('file sai định dạng → thông báo lỗi, không có bảng xem trước', async () => {
    const { el, pick } = await setup();
    await pick('gì đó', 'ghi-chu.txt');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('.csv');
    expect(el.querySelector('table')).toBeNull();
  });

  it('server từ chối (400 kèm chỉ số dòng) → gắn lỗi đúng dòng, không có câu nào được thêm', async () => {
    const { el, pick, importButton, fixture } = await setup();
    await pick(CSV_OK);
    addQuestionsBulk.mockReturnValue(
      throwError(() => ({
        error: {
          message: 'Có 1 câu hỏi không hợp lệ',
          errors: [{ index: 2, message: 'Câu trắc nghiệm phải có đúng 1 đáp án đúng' }],
        },
      })),
    );
    importButton().click();
    await fixture.whenStable();
    expect(el.textContent).toContain('Có 1 câu hỏi không hợp lệ');
    expect(el.textContent).toContain('Dòng 3');
    expect(el.textContent).toContain('đúng 1 đáp án đúng');
    expect(importButton().disabled).toBe(true);
  });

  it('mở lại hộp thoại thì xoá sạch file/xem trước của lần trước', async () => {
    const { fixture, el, pick } = await setup();
    await pick(CSV_OK);
    expect(el.querySelector('table')).not.toBeNull();
    fixture.componentRef.setInput('open', false);
    await fixture.whenStable();
    fixture.componentRef.setInput('open', true);
    await fixture.whenStable();
    expect(el.querySelector('table')).toBeNull();
  });
});
