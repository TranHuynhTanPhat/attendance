import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';

/**
 * Gắn `Authorization: Bearer <token>` vào request tới API của mình, và khi backend trả 401
 * (token sai hoặc đã hết hạn) thì dọn phiên đăng nhập rồi đưa về trang /login.
 *
 * Chỉ áp dụng cho URL bắt đầu bằng `environment.apiUrl`: request tới nơi khác (nội dung tĩnh /content,
 * CDN, audio…) không được nhận token và cũng không được phép làm người dùng bị đăng xuất khi lỗi 401.
 */
export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }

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
