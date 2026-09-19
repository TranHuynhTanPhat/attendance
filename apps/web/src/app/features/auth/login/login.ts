import { Component, computed, signal, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LoginRequest } from '../../../core/models/requests/login.request';
import { email, form, FormField, required } from '@angular/forms/signals';
import { LucideEye, LucideEyeOff } from '@lucide/angular';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

@Component({
  selector: 'app-login',
  templateUrl: './login.html',
  imports: [LucideEye, LucideEyeOff, FormField, RouterLink],
  styleUrl: './login.css',
})
export class Login {
  private readonly authService = inject(AuthService);
  protected readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  typePassword = signal(false);
  isLoading = signal(false);
  errorMessage = signal<string | null>(null);

  showPassword = computed(() => this.typePassword());

  togglePassword() {
    this.typePassword.set(!this.typePassword());
  }

  loginModel = signal<LoginRequest>({
    email: '',
    password: '',
  });

  loginForm = form(this.loginModel, (schemaPath) => {
    required(schemaPath.email, { message: 'Vui lòng nhập email' });
    email(schemaPath.email, { message: 'Email không hợp lệ' });
    required(schemaPath.password, { message: 'Vui lòng nhập mật khẩu' });
  });

  onSubmit(event: Event) {
    event.preventDefault();

    if (this.loginForm().invalid()) {
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.authService.login(this.loginModel()).subscribe({
      next: () => {
        this.isLoading.set(false);
        // authGuard đính returnUrl khi chặn một route cần đăng nhập.
        const returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/';
        void this.router.navigateByUrl(returnUrl);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(apiErrorMessage(err, 'Đăng nhập thất bại. Vui lòng thử lại.'));
      },
    });
  }
}
