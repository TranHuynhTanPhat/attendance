import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, UrlTree } from '@angular/router';
import { LearnerSettingsStore } from '../settings/learner-settings.store';
import { AuthService } from './auth.service';
import { onboardingGuard } from './onboarding.guard';

describe('onboardingGuard', () => {
  function setup(opts: { isAdmin: boolean; onboarded: boolean; platform?: 'browser' | 'server' }) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isAdmin: () => opts.isAdmin } },
        { provide: LearnerSettingsStore, useValue: { isOnboarded: () => opts.onboarded } },
        { provide: PLATFORM_ID, useValue: opts.platform ?? 'browser' },
      ],
    });
    return TestBed.runInInjectionContext(() => onboardingGuard({} as never, {} as never));
  }

  it('học viên chưa onboarding → chuyển tới /onboarding', () => {
    const result = setup({ isAdmin: false, onboarded: false });
    expect(result instanceof UrlTree).toBe(true);
    expect(String(result)).toBe('/onboarding');
  });

  it('học viên đã onboarding → cho qua', () => {
    expect(setup({ isAdmin: false, onboarded: true })).toBe(true);
  });

  it('admin không bao giờ bị ép onboarding', () => {
    expect(setup({ isAdmin: true, onboarded: false })).toBe(true);
  });

  it('trên server luôn cho qua (chờ client rehydrate)', () => {
    expect(setup({ isAdmin: false, onboarded: false, platform: 'server' })).toBe(true);
  });
});
