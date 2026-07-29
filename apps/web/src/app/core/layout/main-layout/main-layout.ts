import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  LucideAward,
  LucideBookOpen,
  LucideCalendar,
  LucideClipboardCheck,
  LucideFileQuestionMark,
  LucideGraduationCap,
  LucideHistory,
  LucideKeyRound,
  LucideLogOut,
  LucideMenu,
  LucideUsers,
  LucideX,
} from '@lucide/angular';
import { AuthService } from '../../auth/auth.service';

@Component({
  selector: 'app-main-layout',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    LucideGraduationCap,
    LucideClipboardCheck,
    LucideHistory,
    LucideAward,
    LucideCalendar,
    LucideBookOpen,
    LucideKeyRound,
    LucideLogOut,
    LucideMenu,
    LucideUsers,
    LucideFileQuestionMark,
    LucideX,
  ],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.css',
})
export class MainLayout {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly user = this.authService.currentUser;
  readonly isAdmin = this.authService.isAdmin;
  readonly sidebarOpen = signal(false);

  /** Chữ cái đầu của tên để làm avatar chữ. */
  readonly initials = computed(() => {
    const fullName = this.user()?.fullName?.trim();
    if (!fullName) return '?';
    const parts = fullName.split(/\s+/);
    const lastName = parts[parts.length - 1] ?? '';
    return lastName.charAt(0).toUpperCase() || '?';
  });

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
