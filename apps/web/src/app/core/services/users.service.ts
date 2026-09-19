import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../http/api.service';
import { User } from '../models/user.model';
import { Paginated, PaginationParams } from '../models/paginated.model';
import {
  CreateStudentRequest,
  CreateStudentResult,
} from '../models/requests/create-student.request';
import { fetchAllPages, toPaginationParams } from '../utils/pagination.util';

export type UserRole = 'admin' | 'student';

export interface UsersQuery extends PaginationParams {
  role?: UserRole;
}

@Injectable({
  providedIn: 'root',
})
export class UsersService {
  private readonly apiService = inject(ApiService);

  /** GET /users — [Admin] phân trang, tìm theo tên/email, lọc vai trò. */
  public list(params?: UsersQuery): Observable<Paginated<User>> {
    return this.apiService.get<Paginated<User>>('users', toPaginationParams(params));
  }

  /** Mọi người dùng của một vai trò (tải hết các trang) — dùng cho ô chọn nhỏ như "giáo viên phụ trách". */
  public listAll(role?: UserRole): Observable<User[]> {
    return fetchAllPages((page) => this.list({ ...page, role }));
  }

  /** POST /users — [Admin] tạo học sinh; mật khẩu tạm chỉ được trả về một lần trong kết quả. */
  public createStudent(dto: CreateStudentRequest): Observable<CreateStudentResult> {
    return this.apiService.post<CreateStudentResult>('users', dto);
  }
}
