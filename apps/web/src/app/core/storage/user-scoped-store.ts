import { WritableSignal, effect, inject, signal, untracked } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { LocalStore } from './local-store';

/**
 * Lớp cha cho state học tập lưu theo từng tài khoản: khoá `learn:v1:u:{uid}:{name}`.
 * - Tự nạp lại khi `AuthService.currentUser` đổi (đổi tài khoản trên cùng thiết bị không lẫn dữ liệu).
 * - Tự ghi khi state đổi; chưa đăng nhập thì không ghi gì.
 * - Nạp lại khi tab khác sửa cùng khoá (last-write-wins).
 * Con gọi `super(name, defaults, version, migrate)` rồi đọc/ghi qua `this.state`.
 */
export abstract class UserScopedStore<T> {
  private readonly auth = inject(AuthService);
  private readonly storage = inject(LocalStore);
  private uid: string | null = null;

  protected readonly state: WritableSignal<T>;

  protected constructor(
    private readonly name: string,
    private readonly defaults: () => T,
    private readonly version = 1,
    private readonly migrate?: (old: unknown, fromVersion: number) => T,
  ) {
    this.state = signal(defaults());
    this.load(this.auth.currentUser()?.id ?? null);

    effect(() => {
      this.auth.currentUser(); // theo dõi đổi tài khoản
      untracked(() => this.syncUser());
    });

    effect(() => {
      const value = this.state();
      untracked(() => {
        if (this.uid) this.storage.write(this.key(this.uid), value, this.version);
      });
    });

    this.storage.onChange((key) => {
      if (this.uid && (key === null || key === this.key(this.uid))) this.load(this.uid);
    });
  }

  /** Trạng thái hiện tại (để sao lưu). */
  snapshot(): T {
    return this.state();
  }

  /** Thay toàn bộ trạng thái (nhập từ file sao lưu); trường còn thiếu được bù bằng mặc định. */
  restore(value: T): void {
    this.state.set(this.withDefaults(value));
  }

  /** Bản công khai của `syncUser`: bộ đồng bộ gọi trước khi đọc để chắc chắn đang cầm dữ liệu của ĐÚNG tài khoản. */
  ensureUser(): void {
    this.syncUser();
  }

  /**
   * Nạp lại nếu tài khoản đăng nhập đã đổi so với lần nạp trước. Effect gọi hàm này bất đồng bộ; guard
   * và code đọc-ngay-sau-đăng-nhập nên gọi trực tiếp để không đọc phải dữ liệu của tài khoản cũ.
   */
  protected syncUser(): void {
    const id = this.auth.currentUser()?.id ?? null;
    if (id !== this.uid) this.load(id);
  }

  private key(uid: string): string {
    return `learn:v1:u:${uid}:${this.name}`;
  }

  private load(id: string | null): void {
    this.uid = id;
    this.state.set(
      id
        ? this.withDefaults(
            this.storage.read(this.key(id), this.defaults, this.version, this.migrate),
          )
        : this.defaults(),
    );
  }

  /** Gộp mặc định dưới dữ liệu đã lưu: trường mới thêm ở bản sau vẫn có giá trị với dữ liệu cũ. */
  private withDefaults(stored: T): T {
    const base = this.defaults();
    const plain = (v: unknown): v is object =>
      typeof v === 'object' && v !== null && !Array.isArray(v);
    return plain(base) && plain(stored) ? ({ ...base, ...stored } as T) : stored;
  }
}
