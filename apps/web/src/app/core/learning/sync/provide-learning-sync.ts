import {
  EnvironmentProviders,
  Injector,
  effect,
  inject,
  provideAppInitializer,
} from '@angular/core';
import { AuthService } from '../../auth/auth.service';

/**
 * Khởi động đồng bộ tiến độ học khi app chạy, nhưng chỉ NẠP mã đồng bộ (hàm gộp + dịch vụ + các store học tập) khi đã
 * có người dùng đăng nhập: trang đăng nhập/đăng ký không phải tải chúng, và bundle ban đầu không phình thêm. Sau khi
 * dịch vụ được tạo, nó tự theo dõi đăng nhập/công tắc/mạng/thay đổi (xem `LearningSyncService`).
 */
export function provideLearningSync(): EnvironmentProviders {
  return provideAppInitializer(() => {
    const injector = inject(Injector);
    const auth = inject(AuthService);
    let started = false;
    effect(
      () => {
        if (started || !auth.currentUser()) return;
        started = true;
        void import('./learning-sync.service').then((m) => injector.get(m.LearningSyncService));
      },
      { injector },
    );
  });
}
