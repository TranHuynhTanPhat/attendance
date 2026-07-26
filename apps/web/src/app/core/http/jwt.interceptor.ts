import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../auth/auth.service';

/**
 * Gắn `Authorization: Bearer <token>` vào mọi request, và khi backend trả 401
 * (token sai hoặc đã hết hạn) thì dọn phiên đăng nhập rồi đưa về trang /login.
 */
export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const token = authService.getToken();

  const authorized = token
    ? req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      })
    : req;

  return next(authorized).pipe(
    catchError((error: HttpErrorResponse) => {
      // Bỏ qua chính request đăng nhập: 401 ở đó là "sai email/mật khẩu",
      // để màn Login tự hiển thị thông báo.
      const isLoginRequest = req.url.includes('auth/login');

      // Dùng getToken() (không phải isLoggedIn()) vì token hết hạn cũng phải
      // được dọn dẹp ở đây — isLoggedIn() giờ đã coi token hết hạn là false.
      if (error.status === 401 && !isLoginRequest && authService.getToken()) {
        authService.logout();
        void router.navigate(['/login']);
      }

      return throwError(() => error);
    }),
  );
};
