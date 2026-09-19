import { InjectionToken } from '@angular/core';

/** Đồng hồ inject được (trả về epoch ms) để test streak / SRS / timer thi thử không phụ thuộc giờ thật. */
export const CLOCK = new InjectionToken<() => number>('CLOCK', {
  providedIn: 'root',
  factory: () => () => Date.now(),
});
