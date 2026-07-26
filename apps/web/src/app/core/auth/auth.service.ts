import { Injectable, inject, PLATFORM_ID, computed, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable, tap } from 'rxjs';
import { User } from '../models/user.model';
import { ApiService } from '../http/api.service';
import { LoginRequest } from '../models/requests/login.request';
import { RegisterRequest } from '../models/requests/register.request';
import { ChangePasswordRequest } from '../models/requests/change-password.request';
import { ForgotPasswordRequest } from '../models/requests/forgot-password.request';
import { ResetPasswordRequest } from '../models/requests/reset-password.request';
import { AuthResponse } from '../models/auth-response.model';
import { isJwtExpired } from '../utils/jwt.util';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly TOKEN_KEY = 'auth_token';
  private readonly USER_KEY = 'auth_user';
  private readonly apiService = inject(ApiService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly userState = signal<User | null>(null);

  /** User đang đăng nhập, null nếu chưa đăng nhập hoặc đang render trên server. */
  public readonly currentUser = this.userState.asReadonly();
  public readonly isAdmin = computed(() => this.userState()?.role === 'admin');

  constructor() {
    this.initAuthState();
  }

  private initAuthState(): void {
    if (isPlatformBrowser(this.platformId)) {
      const token = localStorage.getItem(this.TOKEN_KEY);
      const userJson = localStorage.getItem(this.USER_KEY);

      if (token && userJson) {
        try {
          const user = JSON.parse(userJson) as User;
          this.userState.set(user);
        } catch (e) {
          console.error('Could not parse user from localStorage', e);
          this.logout();
        }
      }
    }
  }

  public login(credentials: LoginRequest): Observable<AuthResponse> {
    return this.apiService.post<AuthResponse>('auth/login', credentials).pipe(
      tap((response) => {
        this.setToken(response.token);
        this.setCurrentUser(response.user);
      }),
    );
  }

  public register(dto: RegisterRequest): Observable<AuthResponse> {
    return this.apiService.post<AuthResponse>('auth/register', dto).pipe(
      tap((response) => {
        this.setToken(response.token);
        this.setCurrentUser(response.user);
      }),
    );
  }

  /** POST /auth/change-password/:id — chỉ đổi được của chính mình hoặc (nếu admin) của người khác. */
  public changePassword(
    userId: string,
    dto: ChangePasswordRequest,
  ): Observable<{ message: string }> {
    return this.apiService.post<{ message: string }>(`auth/change-password/${userId}`, dto);
  }

  /** POST /auth/forgot-password — luôn trả về thông báo chung, không tiết lộ email có tồn tại hay không. */
  public forgotPassword(dto: ForgotPasswordRequest): Observable<{ message: string }> {
    return this.apiService.post<{ message: string }>('auth/forgot-password', dto);
  }

  /** POST /auth/reset-password — đặt lại mật khẩu bằng token nhận qua email. */
  public resetPassword(dto: ResetPasswordRequest): Observable<{ message: string }> {
    return this.apiService.post<{ message: string }>('auth/reset-password', dto);
  }

  public getToken(): string | null {
    if (isPlatformBrowser(this.platformId)) {
      return localStorage.getItem(this.TOKEN_KEY);
    }
    return null;
  }

  public setToken(token: string): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem(this.TOKEN_KEY, token);
    }
  }

  public clearToken(): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem(this.TOKEN_KEY);
      localStorage.removeItem(this.USER_KEY);
    }
  }

  public setCurrentUser(user: User): void {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem(this.USER_KEY, JSON.stringify(user));
    }
    this.userState.set(user);
  }

  /** Token tồn tại và chưa hết hạn (`exp`); token còn nhưng đã hết hạn được coi như chưa đăng nhập. */
  public isLoggedIn(): boolean {
    const token = this.getToken();
    if (!token) return false;
    return !isJwtExpired(token);
  }

  public logout(): void {
    this.clearToken();
    this.userState.set(null);
  }
}
