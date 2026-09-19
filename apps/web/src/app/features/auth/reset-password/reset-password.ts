import { Component, computed, signal, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideEye, LucideEyeOff, LucideCircleCheck } from '@lucide/angular';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

@Component({
  selector: 'app-reset-password',
  imports: [LucideEye, LucideEyeOff, LucideCircleCheck, RouterLink],
  templateUrl: './reset-password.html',
  styleUrl: './reset-password.css',
})
export class ResetPassword {
  private readonly authService = inject(AuthService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly token = this.route.snapshot.queryParams['token'] as string | undefined;
  readonly hasToken = !!this.token;

  readonly typePassword = signal(false);
  readonly showPassword = computed(() => this.typePassword());
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly submitted = signal(false);

  readonly password = signal('');
  readonly confirmPassword = signal('');

  togglePassword(): void {
    this.typePassword.set(!this.typePassword());
  }

  onPasswordInput(event: Event): void {
    this.password.set((event.target as HTMLInputElement).value);
  }

  onConfirmPasswordInput(event: Event): void {
    this.confirmPassword.set((event.target as HTMLInputElement).value);
  }

  onSubmit(event: Event): void {
    event.preventDefault();

    if (!this.token) return;

    if (this.password().length < 6) {
      this.errorMessage.set('Mật khẩu phải có ít nhất 6 ký tự');
      return;
    }
    if (this.password() !== this.confirmPassword()) {
      this.errorMessage.set('Mật khẩu nhập lại không khớp');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.authService.resetPassword({ token: this.token, password: this.password() }).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.submitted.set(true);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          apiErrorMessage(err, 'Đặt lại mật khẩu thất bại. Liên kết có thể đã hết hạn.'),
        );
      },
    });
  }

  goToLogin(): void {
    void this.router.navigateByUrl('/login');
  }
}
