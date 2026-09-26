import {
  ApplicationConfig,
  Injector,
  LOCALE_ID,
  inject,
  isDevMode,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withRouterConfig } from '@angular/router';
import { provideHttpClient, withInterceptors, withFetch } from '@angular/common/http';
import { registerLocaleData } from '@angular/common';
import localeVi from '@angular/common/locales/vi';

import { routes } from './app.routes';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { provideServiceWorker } from '@angular/service-worker';
import { jwtInterceptor } from './core/http/jwt.interceptor';
import { AUDIO_SOURCE_RESOLVER } from './core/audio/audio-source';
import { IndexedDbOfflineStore, OfflineStore } from './core/offline/offline-store';
import { offlineContentInterceptor } from './core/offline/offline-content.interceptor';
import { ContentService } from './core/content/content.service';
import { HttpContentService } from './core/content/http-content.service';
import { StaticContentService } from './core/content/static-content.service';
import { provideLearningSync } from './core/learning/sync/provide-learning-sync';

// Để DatePipe hiển thị thứ/ngày bằng tiếng Việt.
registerLocaleData(localeVi);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Đồng bộ tiến độ học với tài khoản: chạy nền, mã chỉ được nạp khi đã đăng nhập.
    provideLearningSync(),
    // 'computed': nút Back của trình duyệt bị guard (vd đang thi) chặn thì URL được khôi phục đúng, không lệch lịch sử.
    provideRouter(routes, withRouterConfig({ canceledNavigationResolution: 'computed' })),
    provideClientHydration(withEventReplay()),
    provideHttpClient(withInterceptors([jwtInterceptor, offlineContentInterceptor]), withFetch()),
    { provide: LOCALE_ID, useValue: 'vi' },
    // Nguồn nội dung học tập: bài + từ vựng từ API (CSDL/Cloudinary); đề thi thử và nét chữ vẫn là file tĩnh.
    StaticContentService,
    { provide: ContentService, useClass: HttpContentService },
    // Kho nội dung ngoại tuyến (IndexedDB) + phát âm thanh từ bản đã tải khi có.
    { provide: OfflineStore, useClass: IndexedDbOfflineStore },
    {
      provide: AUDIO_SOURCE_RESOLVER,
      // Nạp lười: DownloadManager chỉ cần khi phát một âm thanh có `url` (bài mẫu dùng TTS nên thường không cần).
      useFactory: () => {
        const injector = inject(Injector);
        return async (url: string) => {
          const { DownloadManager } = await import('./core/offline/download-manager');
          return injector.get(DownloadManager).audioSrc(url);
        };
      },
    },
    // Service worker chỉ chạy ở bản production. Đăng ký khi app ổn định (hoặc sau 30 giây) để không tranh băng thông lúc tải đầu.
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
