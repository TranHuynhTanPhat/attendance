import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../http/api.service';
import { Schedule } from '../models/schedule.model';
import { Paginated, PaginationParams } from '../models/paginated.model';
import { CreateScheduleRequest } from '../models/requests/create-schedule.request';
import { toPaginationParams } from '../utils/pagination.util';

@Injectable({
  providedIn: 'root',
})
export class SchedulesService {
  private readonly apiService = inject(ApiService);

  /** GET /schedules — sắp xếp theo ngày rồi giờ bắt đầu, hỗ trợ phân trang + tìm kiếm. */
  public list(params?: PaginationParams): Observable<Paginated<Schedule>> {
    return this.apiService.get<Paginated<Schedule>>('schedules', toPaginationParams(params));
  }

  /** GET /schedules/:id */
  public detail(id: string): Observable<Schedule> {
    return this.apiService.get<Schedule>(`schedules/${id}`);
  }

  /** POST /schedules — [Admin] */
  public create(dto: CreateScheduleRequest): Observable<Schedule> {
    return this.apiService.post<Schedule>('schedules', dto);
  }

  /** PUT /schedules/:id — [Admin] */
  public update(id: string, dto: Partial<CreateScheduleRequest>): Observable<Schedule> {
    return this.apiService.put<Schedule>(`schedules/${id}`, dto);
  }

  /** DELETE /schedules/:id — [Admin] */
  public remove(id: string): Observable<{ message: string }> {
    return this.apiService.delete<{ message: string }>(`schedules/${id}`);
  }
}
