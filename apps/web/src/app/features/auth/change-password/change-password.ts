import { Component, computed, signal, inject } from '@angular/core';
import { LucideEye, LucideEyeOff, LucideKeyRound } from '@lucide/angular';
import { AuthService } from '../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

@Component({
  selector: 'app-change-password',
  imports: [LucideEye, LucideEyeOff, LucideKeyRound],
  templateUrl: './change-password.html',
  styleUrl: './change-password.css',
})
export class ChangePassword {
  private readonly authService = inject(AuthService);

  readonly currentUser = this.authService.currentUser;

  readonly typePassword = signal(false);
  readonly showPassword = computed(() => this.typePassword());
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  readonly newPassword = signal('');
  readonly confirmPassword = signal('');

  togglePassword(): void {
    this.typePassword.set(!this.typePassword());
  }

  onNewPasswordInput(event: Event): void {
    this.newPassword.set((event.target as HTMLInputElement).value);
  }

  onConfirmPasswordInput(event: Event): void {
    this.confirmPassword.set((event.target as HTMLInputElement).value);
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    this.successMessage.set(null);

    const userId = this.currentUser()?.id;
    if (!userId) return;

    if (this.newPassword().length < 8) {
      this.errorMessage.set('Mật khẩu mới phải có ít nhất 8 ký tự');
      return;
    }
    if (this.newPassword() !== this.confirmPassword()) {
      this.errorMessage.set('Mật khẩu nhập lại không khớp');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.authService.changePassword(userId, { password: this.newPassword() }).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.successMessage.set('Đổi mật khẩu thành công');
        this.newPassword.set('');
        this.confirmPassword.set('');
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(apiErrorMessage(err, 'Đổi mật khẩu thất bại. Vui lòng thử lại.'));
      },
    });
  }
}
