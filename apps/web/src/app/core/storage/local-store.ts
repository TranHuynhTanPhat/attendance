import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

interface Envelope<T> {
  v: number;
  d: T;
}

/**
 * Cổng duy nhất để code học tập chạm vào localStorage (AuthService vẫn dùng trực tiếp key riêng của nó).
 * - SSR-safe: trên server luôn trả `fallback`, không ghi gì.
 * - Có version: dữ liệu cũ hơn được đưa qua `migrate`; version mới hơn bị bỏ qua để không phá dữ liệu.
 * - Chịu được JSON hỏng và lỗi quota (trả false thay vì ném).
 */
@Injectable({ providedIn: 'root' })
export class LocalStore {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  read<T>(
    key: string,
    fallback: () => T,
    version = 1,
    migrate?: (old: unknown, fromVersion: number) => T,
  ): T {
    if (!this.isBrowser) return fallback();
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback();
      const env = JSON.parse(raw) as Envelope<unknown>;
      if (typeof env?.v !== 'number' || !('d' in env)) return fallback();
      if (env.v === version) return env.d as T;
      if (env.v < version && migrate) return migrate(env.d, env.v);
      return fallback();
    } catch {
      return fallback();
    }
  }

  write<T>(key: string, value: T, version = 1): boolean {
    if (!this.isBrowser) return false;
    try {
      localStorage.setItem(key, JSON.stringify({ v: version, d: value } satisfies Envelope<T>));
      return true;
    } catch {
      return false; // quota đầy hoặc bị chặn (private mode)
    }
  }

  remove(key: string): void {
    if (!this.isBrowser) return;
    try {
      localStorage.removeItem(key);
    } catch {
      /* bỏ qua */
    }
  }

  /** Nghe mọi thay đổi storage do TAB KHÁC gây ra (`key` là null khi clear()); trả về hàm huỷ. */
  onChange(handler: (key: string | null) => void): () => void {
    if (!this.isBrowser) return () => undefined;
    const listener = (e: StorageEvent) => handler(e.key);
    window.addEventListener('storage', listener);
    return () => window.removeEventListener('storage', listener);
  }
}
