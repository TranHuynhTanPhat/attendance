import { ApplicationInitStatus, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../auth/auth.service';
import { LearningSyncService } from './learning-sync.service';
import { provideLearningSync } from './provide-learning-sync';

describe('provideLearningSync', () => {
  const user = signal<{ id: string } | null>(null);
  const created = vi.fn();

  beforeEach(() => {
    user.set(null);
    created.mockClear();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { currentUser: user.asReadonly() } },
        {
          provide: LearningSyncService,
          useFactory: () => {
            created();
            return {};
          },
        },
        provideLearningSync(),
      ],
    });
  });

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 20));

  it('chưa đăng nhập thì KHÔNG tạo dịch vụ đồng bộ', async () => {
    await TestBed.inject(ApplicationInitStatus).donePromise;
    TestBed.tick();
    await settle();
    expect(created).not.toHaveBeenCalled();
  });

  it('đăng nhập rồi mới nạp và tạo dịch vụ', async () => {
    await TestBed.inject(ApplicationInitStatus).donePromise;
    user.set({ id: 'u1' });
    TestBed.tick();
    await vi.waitFor(() => expect(created).toHaveBeenCalledTimes(1));
  });

  it('đổi tài khoản / đăng xuất rồi đăng nhập lại: chỉ khởi tạo MỘT lần (dịch vụ tự theo dõi tài khoản)', async () => {
    await TestBed.inject(ApplicationInitStatus).donePromise;
    user.set({ id: 'u1' });
    TestBed.tick();
    await vi.waitFor(() => expect(created).toHaveBeenCalledTimes(1));

    user.set(null);
    TestBed.tick();
    user.set({ id: 'u2' });
    TestBed.tick();
    await settle();
    expect(created).toHaveBeenCalledTimes(1);
  });
});
