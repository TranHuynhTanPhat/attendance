import { TestBed } from '@angular/core/testing';
import { Pagination } from './pagination';

describe('Pagination', () => {
  it('không render gì khi chỉ có 1 trang', async () => {
    await TestBed.configureTestingModule({ imports: [Pagination] }).compileComponents();
    const fixture = TestBed.createComponent(Pagination);
    fixture.componentRef.setInput('page', 1);
    fixture.componentRef.setInput('totalPages', 1);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });

  it('phát pageChange với số trang kế tiếp khi bấm "Sau"', async () => {
    await TestBed.configureTestingModule({ imports: [Pagination] }).compileComponents();
    const fixture = TestBed.createComponent(Pagination);
    fixture.componentRef.setInput('page', 2);
    fixture.componentRef.setInput('totalPages', 5);
    await fixture.whenStable();

    let emitted: number | undefined;
    fixture.componentInstance.pageChange.subscribe((page) => (emitted = page));

    const buttons = fixture.nativeElement.querySelectorAll('button');
    (buttons[1] as HTMLButtonElement).click();

    expect(emitted).toBe(3);
  });

  it('vô hiệu hoá nút "Sau" khi đang ở trang cuối', async () => {
    await TestBed.configureTestingModule({ imports: [Pagination] }).compileComponents();
    const fixture = TestBed.createComponent(Pagination);
    fixture.componentRef.setInput('page', 5);
    fixture.componentRef.setInput('totalPages', 5);
    await fixture.whenStable();

    const buttons = fixture.nativeElement.querySelectorAll('button');
    expect((buttons[1] as HTMLButtonElement).disabled).toBe(true);
  });

  it('vô hiệu hoá nút "Trước" khi đang ở trang đầu', async () => {
    await TestBed.configureTestingModule({ imports: [Pagination] }).compileComponents();
    const fixture = TestBed.createComponent(Pagination);
    fixture.componentRef.setInput('page', 1);
    fixture.componentRef.setInput('totalPages', 5);
    await fixture.whenStable();

    const buttons = fixture.nativeElement.querySelectorAll('button');
    expect((buttons[0] as HTMLButtonElement).disabled).toBe(true);
  });
});
