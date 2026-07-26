import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { provideRouter, UrlTree } from '@angular/router';
import { adminGuard } from './admin.guard';
import { AuthService } from './auth.service';

describe('adminGuard', () => {
  function setup(isAdmin: boolean, platform: 'browser' | 'server' = 'browser') {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isAdmin: () => isAdmin } },
        { provide: PLATFORM_ID, useValue: platform },
      ],
    });
  }

  it('cho phép truy cập khi user là admin', () => {
    setup(true);
    const result = TestBed.runInInjectionContext(() =>
      adminGuard({} as never, { url: '/admin/schedules' } as never),
    );
    expect(result).toBe(true);
  });

  it('chặn và trả về UrlTree khi user không phải admin', () => {
    setup(false);
    const result = TestBed.runInInjectionContext(() =>
      adminGuard({} as never, { url: '/admin/schedules' } as never),
    );
    expect(result instanceof UrlTree).toBe(true);
  });

  it('luôn cho phép khi đang chạy trên server (chờ client rehydrate)', () => {
    setup(false, 'server');
    const result = TestBed.runInInjectionContext(() =>
      adminGuard({} as never, { url: '/admin/schedules' } as never),
    );
    expect(result).toBe(true);
  });
});
