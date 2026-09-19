import { InjectionToken } from '@angular/core';

/**
 * Đổi URL âm thanh thành nguồn thật sự để phát. Mặc định giữ nguyên URL; gói ngoại tuyến thay bằng blob URL của
 * bản đã tải (Safari không phát media từ cache của service worker khi thiếu Range, nên đọc từ IndexedDB).
 */
export type AudioSourceResolver = (url: string) => Promise<string>;

export const AUDIO_SOURCE_RESOLVER = new InjectionToken<AudioSourceResolver>(
  'AUDIO_SOURCE_RESOLVER',
  {
    providedIn: 'root',
    factory: () => async (url) => url,
  },
);
