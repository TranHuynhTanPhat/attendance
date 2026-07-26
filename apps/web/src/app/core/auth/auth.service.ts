import { Injectable, inject, PLATFORM_ID, computed, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable, tap } from 'rxjs';
import { User } from '../models/user.model';
import { ApiService } from '../http/api.service';
import { LoginRequest } from '../models/requests/login.request';
import { AuthResponse } from '../models/auth-response.model';

@Injectable({
  providedIn: 'root'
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
      })
    );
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

  public isLoggedIn(): boolean {
    return !!this.getToken();
  }

  public logout(): void {
    this.clearToken();
    this.userState.set(null);
  }
}
