import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { UsersService } from '../../../core/services/users.service';
import { User, UserRole } from '../../../core/models/user.model';
import { UsersAdmin } from './users-admin';

const user = (id: string, role: UserRole = 'student') =>
  ({
    id,
    fullName: `Người ${id}`,
    email: `${id}@x.vn`,
    role,
    createdAt: new Date().toISOString(),
  }) as User;

describe('UsersAdmin', () => {
  let list: ReturnType<typeof vi.fn>;
  let createStudent: ReturnType<typeof vi.fn>;

  async function setup() {
    list = vi
      .fn()
      .mockReturnValue(
        of({ items: [user('a'), user('b', 'admin')], total: 2, page: 1, limit: 10 }),
      );
    createStudent = vi
      .fn()
      .mockReturnValue(of({ user: user('new'), temporaryPassword: 'Abcd2345wxyz' }));
    await TestBed.configureTestingModule({
      imports: [UsersAdmin],
      providers: [{ provide: UsersService, useValue: { list, createStudent } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(UsersAdmin);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const clickText = async (text: string) => {
      const button = Array.from(el.querySelectorAll('button')).find((b) =>
        b.textContent?.includes(text),
      );
      expect(button, `nút "${text}"`).toBeTruthy();
      button!.click();
      await fixture.whenStable();
    };
    const type = async (id: string, value: string) => {
      const input = el.querySelector(`#${id}`) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    return { fixture, el, clickText, type };
  }

  it('liệt kê người dùng kèm nhãn vai trò', async () => {
    const { el } = await setup();
    expect(el.textContent).toContain('Người a');
    expect(el.textContent).toContain('Giáo viên');
    expect(list).toHaveBeenCalledWith({ page: 1, limit: 10, search: undefined });
  });

  it('lọc theo vai trò gọi lại API từ trang 1 với role', async () => {
    const { clickText } = await setup();
    await clickText('Học sinh');
    expect(list).toHaveBeenLastCalledWith({
      role: 'student',
      page: 1,
      limit: 10,
      search: undefined,
    });
  });

  it('tạo học sinh: hiện mật khẩu tạm MỘT lần; đóng hộp thoại thì mật khẩu biến mất khỏi màn hình', async () => {
    const { el, clickText, type, fixture } = await setup();
    await clickText('Tạo tài khoản học sinh');
    await type('student-full-name', 'HS Mới');
    await type('student-email', 'moi@x.vn');
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(createStudent).toHaveBeenCalledWith({
      fullName: 'HS Mới',
      email: 'moi@x.vn',
      phone: undefined,
    });
    expect(el.textContent).toContain('Abcd2345wxyz');
    expect(el.textContent).toContain('chỉ hiển thị');

    list.mockClear();
    await clickText('Đã lưu, đóng');
    expect(el.textContent).not.toContain('Abcd2345wxyz');
    expect(list).toHaveBeenCalledTimes(1); // tải lại danh sách để thấy học sinh mới
  });

  it('thiếu họ tên/email → báo lỗi và KHÔNG tạo tài khoản', async () => {
    const { el, clickText, fixture } = await setup();
    await clickText('Tạo tài khoản học sinh');
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('họ tên và email');
    expect(createStudent).not.toHaveBeenCalled();
  });

  it('email trùng (409) → hiện lỗi của server, không có mật khẩu nào lộ ra', async () => {
    const { el, clickText, type, fixture } = await setup();
    createStudent.mockReturnValue(
      throwError(() => ({ error: { message: 'Email đã được sử dụng' } })),
    );
    await clickText('Tạo tài khoản học sinh');
    await type('student-full-name', 'A');
    await type('student-email', 'a@x.vn');
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Email đã được sử dụng');
    expect(el.textContent).not.toContain('Mật khẩu tạm');
  });
});
