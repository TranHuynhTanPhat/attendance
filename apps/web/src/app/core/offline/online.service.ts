import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

/**
 * Trạng thái mạng theo `navigator.onLine`. Chỉ đáng tin ở chiều "chắc chắn offline": `true` chưa chắc đã ra được
 * Internet (captive portal, Wi-Fi không có mạng), nên mọi nơi vẫn phải xử lý lỗi tải thật sự.
 */
@Injectable({ providedIn: 'root' })
export class OnlineService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly online = signal(this.isBrowser ? navigator.onLine : true);

  constructor() {
    if (!this.isBrowser) return;
    const update = () => this.online.set(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    });
  }
}
