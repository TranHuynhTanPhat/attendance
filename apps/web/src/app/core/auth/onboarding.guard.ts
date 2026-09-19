import { inject, PLATFORM_ID } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { CanActivateFn, Router } from '@angular/router';
import { LearnerSettingsStore } from '../settings/learner-settings.store';
import { AuthService } from './auth.service';

/**
 * Chạy sau authGuard. Học viên chưa onboarding thì đưa tới /onboarding; admin không bao giờ bị ép.
 * Onboarding có nút "Bỏ qua" nên đây chỉ là gợi ý lần đầu, không phải rào cản.
 */
export const onboardingGuard: CanActivateFn = () => {
  if (isPlatformServer(inject(PLATFORM_ID))) return true;

  const auth = inject(AuthService);
  if (auth.isAdmin() || inject(LearnerSettingsStore).isOnboarded()) return true;

  return inject(Router).createUrlTree(['/onboarding']);
};
