import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../http/api.service';
import { User } from '../models/user.model';

@Injectable({
  providedIn: 'root',
})
export class UsersService {
  private readonly apiService = inject(ApiService);

  /** GET /users — [Admin] danh sách toàn bộ người dùng, dùng để chọn học viên khi chấm điểm. */
  public list(): Observable<User[]> {
    return this.apiService.get<User[]>('users');
  }
}
