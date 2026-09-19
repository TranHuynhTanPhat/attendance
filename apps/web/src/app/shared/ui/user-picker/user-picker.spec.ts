import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { User } from '../../../core/models/user.model';
import { UsersService } from '../../../core/services/users.service';
import { UserPicker } from './user-picker';

const user = (id: string, fullName: string): User =>
  ({ id, fullName, email: `${id}@x.vn`, role: 'student' }) as User;

describe('UserPicker', () => {
  let list: ReturnType<typeof vi.fn>;

  async function setup(inputs: Record<string, unknown> = {}) {
    list = vi.fn().mockReturnValue(of({ items: [], total: 0, page: 1, limit: 20 }));
    await TestBed.configureTestingModule({
      imports: [UserPicker],
      providers: [{ provide: UsersService, useValue: { list } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(UserPicker);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    await fixture.whenStable();
    // Chỉ giả setTimeout SAU khi đã dựng xong: giả cả rAF/timer của Angular sẽ làm whenStable() treo.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input') as HTMLInputElement;
    const type = (text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      vi.advanceTimersByTime(300);
      fixture.detectChanges();
    };
    const options = () => Array.from(el.querySelectorAll('[role="option"]')) as HTMLButtonElement[];
    return { fixture, el, input, type, options };
  }

  afterEach(() => vi.useRealTimers());

  it('có <label> gắn với ô nhập (truy cập được)', async () => {
    const { el, input } = await setup({ label: 'Thêm học sinh' });
    const label = el.querySelector('label') as HTMLLabelElement;
    expect(label.textContent).toContain('Thêm học sinh');
    expect(label.htmlFor).toBe(input.id);
  });

  it('chờ ngừng gõ rồi mới gọi API MỘT lần, kèm từ khoá và vai trò', async () => {
    const { input, fixture } = await setup({ role: 'student' });
    input.value = 'ng';
    input.dispatchEvent(new Event('input'));
    input.value = 'nguyen';
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(299);
    expect(list).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith({ search: 'nguyen', role: 'student', limit: 20 });
  });

  it('hiện kết quả, bấm một người thì phát picked và đóng danh sách', async () => {
    const { type, options, fixture, el } = await setup();
    list.mockReturnValue(
      of({ items: [user('a', 'An'), user('b', 'Bình')], total: 2, page: 1, limit: 20 }),
    );
    let picked: User | undefined;
    fixture.componentInstance.picked.subscribe((u) => (picked = u));

    type('a');
    expect(options().map((o) => o.textContent?.trim())).toEqual([
      expect.stringContaining('An'),
      expect.stringContaining('Bình'),
    ]);
    options()[1].click();
    fixture.detectChanges();

    expect(picked?.id).toBe('b');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect((el.querySelector('input') as HTMLInputElement).value).toBe('');
  });

  it('loại người đã có (excludeIds) khỏi kết quả', async () => {
    const { type, options } = await setup({ excludeIds: ['a'] });
    list.mockReturnValue(
      of({ items: [user('a', 'An'), user('b', 'Bình')], total: 2, page: 1, limit: 20 }),
    );
    type('x');
    expect(options()).toHaveLength(1);
    expect(options()[0].textContent).toContain('Bình');
  });

  it('không có kết quả thì báo rõ; lỗi mạng cũng không làm vỡ giao diện', async () => {
    const { type, el } = await setup({ emptyText: 'Không thấy ai' });
    type('zzz');
    expect(el.textContent).toContain('Không thấy ai');

    list.mockReturnValue(throwError(() => new Error('mạng')));
    type('lỗi');
    expect(el.textContent).toContain('Không thấy ai');
  });

  it('xoá hết chữ thì đóng danh sách và không gọi API', async () => {
    const { type, input, el, fixture } = await setup();
    type('a');
    list.mockClear();
    input.value = '';
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    expect(list).not.toHaveBeenCalled();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('Escape đóng danh sách', async () => {
    const { type, input, el, fixture } = await setup();
    list.mockReturnValue(of({ items: [user('a', 'An')], total: 1, page: 1, limit: 20 }));
    type('a');
    expect(el.querySelector('[role="listbox"]')).not.toBeNull();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });
});
