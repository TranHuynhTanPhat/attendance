import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../http/api.service';
import { Class } from '../models/class.model';
import { Paginated, PaginationParams } from '../models/paginated.model';
import { CreateClassRequest } from '../models/requests/create-class.request';
import { ManageClassStudentsRequest } from '../models/requests/manage-class-students.request';
import { toPaginationParams } from '../utils/pagination.util';

@Injectable({
  providedIn: 'root',
})
export class ClassesService {
  private readonly apiService = inject(ApiService);

  /** GET /classes — user: lớp mình thuộc; admin: tất cả. */
  public list(params?: PaginationParams): Observable<Paginated<Class>> {
    return this.apiService.get<Paginated<Class>>('classes', toPaginationParams(params));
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

  /** DELETE /classes/:id — [Admin] */
  public remove(id: string): Observable<{ message: string }> {
    return this.apiService.delete<{ message: string }>(`classes/${id}`);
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
