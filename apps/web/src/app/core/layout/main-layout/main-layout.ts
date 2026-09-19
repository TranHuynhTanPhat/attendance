import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  LucideDynamicIcon,
  LucideGraduationCap,
  LucideKeyRound,
  LucideLogOut,
  LucideMenu,
  LucideSettings,
  LucideX,
} from '@lucide/angular';
import { filter, map, startWith } from 'rxjs';
import { AuthService } from '../../auth/auth.service';
import { I18nService } from '../../i18n/i18n.service';
import { BOTTOM_TABS, NAV_GROUPS } from '../nav.config';
import { ProgressPanel } from '../progress-panel/progress-panel';
import { ConnectivityBanner } from '../connectivity-banner';

/**
 * Shell chính: sidebar cố định ở `lg`, drawer ở mobile (mở từ ô "Menu" của thanh tab dưới).
 * Nav dựng từ dữ liệu `NAV_GROUPS` — thêm mục mới chỉ cần sửa `nav.config.ts`.
 */
@Component({
  selector: 'app-main-layout',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    LucideDynamicIcon,
    LucideGraduationCap,
    LucideKeyRound,
    LucideLogOut,
    LucideMenu,
    LucideSettings,
    LucideX,
    ProgressPanel,
    ConnectivityBanner,
  ],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.css',
})
export class MainLayout {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly i18n = inject(I18nService);

  readonly user = this.authService.currentUser;
  readonly isAdmin = this.authService.isAdmin;
  readonly sidebarOpen = signal(false);

  /** Panel tiến độ bên phải: route nào khai báo `data: { panel: true }` mới hiện (chỉ từ breakpoint xl). */
  protected readonly showPanel = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => this.readPanelFlag()),
    ),
    { initialValue: false },
  );

  protected readonly tabs = BOTTOM_TABS;
  protected readonly groups = computed(() =>
    NAV_GROUPS.filter((group) => !group.adminOnly || this.isAdmin()),
  );

  /** Chữ cái đầu của tên để làm avatar chữ. */
  readonly initials = computed(() => {
    const fullName = this.user()?.fullName?.trim();
    if (!fullName) return '?';
    const parts = fullName.split(/\s+/);
    const lastName = parts[parts.length - 1] ?? '';
    return lastName.charAt(0).toUpperCase() || '?';
  });

  private readPanelFlag(): boolean {
    let route = this.router.routerState.snapshot.root as
      typeof this.router.routerState.snapshot.root | null;
    let flag = false;
    while (route) {
      if (route.data['panel'] === true) flag = true;
      route = route.firstChild;
    }
    return flag;
  }

  toggleSidebar(): void {
    this.sidebarOpen.update((open) => !open);
  }

  closeSidebar(): void {
    this.sidebarOpen.set(false);
  }

  logout(): void {
    this.authService.logout();
    void this.router.navigate(['/login']);
  }
}
