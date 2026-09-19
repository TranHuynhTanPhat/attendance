import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, of, switchMap, throwError } from 'rxjs';
import { contentKey, isContentUrl } from './asset-refs';
import { isNetworkDown } from './network-errors';
import { OfflineStore } from './offline-store';

/**
 * Nội dung học tập: MẠNG TRƯỚC, mất mạng (status 0, hoặc 504 do service worker trả thay) thì đọc bản đã tải về máy. Mạng trước để khi còn mạng học sinh
 * luôn thấy nội dung mới nhất; các lỗi 4xx/5xx khác được giữ nguyên (lỗi thật của máy chủ, không phải mất mạng).
 * Đặt ở tầng HTTP nên `StaticContentService` và mọi nơi dùng `HttpClient` cho `/content/**` được offline mà không sửa gì.
 */
export const offlineContentInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.method !== 'GET' || !isContentUrl(req.url)) return next(req);
  const store = inject(OfflineStore);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || !isNetworkDown(error.status))
        return throwError(() => error);
      return from(store.getAsset(contentKey(req.url)).catch(() => null)).pipe(
        switchMap((asset) => {
          if (!asset) return throwError(() => error);
          try {
            const body: unknown = JSON.parse(new TextDecoder().decode(asset.data));
            return of(new HttpResponse({ body, status: 200, url: req.url }));
          } catch {
            return throwError(() => error); // bản lưu hỏng: coi như không có
          }
        }),
      );
    }),
  );
};
