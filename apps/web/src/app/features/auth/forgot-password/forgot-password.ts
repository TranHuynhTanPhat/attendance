import { Component, signal, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideMailCheck } from '@lucide/angular';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

@Component({
  selector: 'app-forgot-password',
  imports: [LucideMailCheck, RouterLink],
  templateUrl: './forgot-password.html',
  styleUrl: './forgot-password.css',
})
export class ForgotPassword {
  private readonly authService = inject(AuthService);
  protected readonly i18n = inject(I18nService);

  readonly email = signal('');
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly submitted = signal(false);

  onEmailInput(event: Event): void {
    this.email.set((event.target as HTMLInputElement).value);
  }

  onSubmit(event: Event): void {
    event.preventDefault();

    if (!this.email().trim()) {
      this.errorMessage.set('Vui lòng nhập email');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.authService.forgotPassword({ email: this.email() }).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.submitted.set(true);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(apiErrorMessage(err, 'Gửi yêu cầu thất bại. Vui lòng thử lại.'));
      },
    });
  }
}
