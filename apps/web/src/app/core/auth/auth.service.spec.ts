import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';
import { environment } from '../../../environments/environment';

function makeToken(exp: number): string {
  const base64url = (obj: unknown) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${base64url({ alg: 'HS256' })}.${base64url({ exp })}.sig`;
}

describe('AuthService', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'browser' },
      ],
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  describe('isLoggedIn', () => {
    it('trả về false khi không có token', () => {
      expect(service.isLoggedIn()).toBe(false);
    });

    it('trả về true khi token còn hạn', () => {
      service.setToken(makeToken(Math.floor(Date.now() / 1000) + 3600));
      expect(service.isLoggedIn()).toBe(true);
    });

    it('trả về false khi token đã hết hạn', () => {
      service.setToken(makeToken(Math.floor(Date.now() / 1000) - 3600));
      expect(service.isLoggedIn()).toBe(false);
    });
  });

  describe('changePassword', () => {
    it('gọi đúng POST /auth/change-password/:id', () => {
      const userId = 'user-123';
      service.changePassword(userId, { password: 'newpassword123' }).subscribe();

      const req = httpMock.expectOne(`${environment.apiUrl}auth/change-password/${userId}`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ password: 'newpassword123' });
      req.flush({ message: 'ok' });
    });
  });

  describe('register', () => {
    it('gọi đúng POST /auth/register và lưu token sau khi thành công', () => {
      service
        .register({ fullName: 'Nguyen Van A', email: 'a@example.com', password: 'password123' })
        .subscribe();

      const req = httpMock.expectOne(`${environment.apiUrl}auth/register`);
      expect(req.request.method).toBe('POST');
      req.flush({
        token: makeToken(Math.floor(Date.now() / 1000) + 3600),
        user: { id: '1', email: 'a@example.com', fullName: 'Nguyen Van A', role: 'student' },
      });

      expect(service.isLoggedIn()).toBe(true);
    });
  });
});
