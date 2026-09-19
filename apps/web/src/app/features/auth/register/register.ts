import { Component, computed, signal, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideEye, LucideEyeOff } from '@lucide/angular';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { RegisterRequest } from '../../../core/models/requests/register.request';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

@Component({
  selector: 'app-register',
  imports: [LucideEye, LucideEyeOff, RouterLink],
  templateUrl: './register.html',
  styleUrl: './register.css',
})
export class Register {
  private readonly authService = inject(AuthService);
  protected readonly i18n = inject(I18nService);
  private readonly router = inject(Router);

  readonly typePassword = signal(false);
  readonly showPassword = computed(() => this.typePassword());
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly model = signal<RegisterRequest>({
    fullName: '',
    email: '',
    phone: '',
    password: '',
  });
  readonly confirmPassword = signal('');

  readonly validationError = computed(() => {
    const { fullName, email, password } = this.model();
    if (!fullName.trim()) return 'Vui lòng nhập họ tên';
    if (!email.trim()) return 'Vui lòng nhập email';
    if (!password || password.length < 6) return 'Mật khẩu phải có ít nhất 6 ký tự';
    if (password !== this.confirmPassword()) return 'Mật khẩu nhập lại không khớp';
    return null;
  });

  togglePassword(): void {
    this.typePassword.set(!this.typePassword());
  }

  onFullNameInput(event: Event): void {
    this.model.update((m) => ({ ...m, fullName: (event.target as HTMLInputElement).value }));
  }

  onEmailInput(event: Event): void {
    this.model.update((m) => ({ ...m, email: (event.target as HTMLInputElement).value }));
  }

  onPhoneInput(event: Event): void {
    this.model.update((m) => ({ ...m, phone: (event.target as HTMLInputElement).value }));
  }

  onPasswordInput(event: Event): void {
    this.model.update((m) => ({ ...m, password: (event.target as HTMLInputElement).value }));
  }

  onConfirmPasswordInput(event: Event): void {
    this.confirmPassword.set((event.target as HTMLInputElement).value);
  }

  onSubmit(event: Event): void {
    event.preventDefault();

    const validationError = this.validationError();
    if (validationError) {
      this.errorMessage.set(validationError);
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const { fullName, email, password, phone } = this.model();
    const dto: RegisterRequest = { fullName, email, password, ...(phone ? { phone } : {}) };

    this.authService.register(dto).subscribe({
      next: () => {
        this.isLoading.set(false);
        void this.router.navigateByUrl('/');
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(apiErrorMessage(err, 'Đăng ký thất bại. Vui lòng thử lại.'));
      },
    });
  }
}
