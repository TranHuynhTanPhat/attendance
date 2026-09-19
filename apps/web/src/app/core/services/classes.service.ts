import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../http/api.service';
import { Class } from '../models/class.model';
import { Paginated, PaginationParams } from '../models/paginated.model';
import { CreateClassRequest } from '../models/requests/create-class.request';
import { ManageClassStudentsRequest } from '../models/requests/manage-class-students.request';
import { fetchAllPages, toPaginationParams } from '../utils/pagination.util';

@Injectable({
  providedIn: 'root',
})
export class ClassesService {
  private readonly apiService = inject(ApiService);

  /** GET /classes — user: lớp mình thuộc; admin: tất cả. */
  public list(params?: PaginationParams): Observable<Paginated<Class>> {
    return this.apiService.get<Paginated<Class>>('classes', toPaginationParams(params));
  }

  /** Mọi lớp (tải hết các trang) — đổ ô chọn lớp ở các form. */
  public listAll(): Observable<Class[]> {
    return fetchAllPages((page) => this.list(page));
  }

  /** GET /classes/:id */
  public detail(id: string): Observable<Class> {
    return this.apiService.get<Class>(`classes/${id}`);
  }

  /** POST /classes — [Admin] */
  public create(dto: CreateClassRequest): Observable<Class> {
    return this.apiService.post<Class>('classes', dto);
  }

  /** PUT /classes/:id — [Admin] */
  public update(id: string, dto: Partial<CreateClassRequest>): Observable<Class> {
    return this.apiService.put<Class>(`classes/${id}`, dto);
  }

  /**
   * DELETE /classes/:id — [Admin]. Còn buổi học/đề kiểm tra thì backend trả 409 kèm `dependents` trừ khi `force`
   * (khi đó xoá luôn buổi học, đề và bài nộp của lớp).
   */
  public remove(id: string, force = false): Observable<{ message: string }> {
    return this.apiService.delete<{ message: string }>(
      `classes/${id}`,
      toPaginationParams({ force: force ? 'true' : undefined }),
    );
  }

  /** POST /classes/:id/students — [Admin] */
  public addStudents(id: string, dto: ManageClassStudentsRequest): Observable<Class> {
    return this.apiService.post<Class>(`classes/${id}/students`, dto);
  }

  /** DELETE /classes/:id/students/:userId — [Admin] */
  public removeStudent(id: string, userId: string): Observable<Class> {
    return this.apiService.delete<Class>(`classes/${id}/students/${userId}`);
  }
}
