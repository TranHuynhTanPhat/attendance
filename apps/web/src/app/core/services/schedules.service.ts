import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../http/api.service';
import { Schedule } from '../models/schedule.model';
import { Attendance } from '../models/attendance.model';
import { User } from '../models/user.model';
import { Paginated, PaginationParams } from '../models/paginated.model';
import { CreateScheduleRequest } from '../models/requests/create-schedule.request';
import { toPaginationParams } from '../utils/pagination.util';

export interface RosterEntry {
  student: User;
  attendance: Attendance | null;
}

@Injectable({
  providedIn: 'root',
})
export class SchedulesService {
  private readonly apiService = inject(ApiService);

  /** GET /schedules — sắp xếp theo ngày rồi giờ bắt đầu, hỗ trợ phân trang + tìm kiếm. */
  public list(params?: PaginationParams & { classId?: string }): Observable<Paginated<Schedule>> {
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

  /** GET /schedules/:id/roster — [Admin] danh sách học sinh của lớp kèm trạng thái điểm danh. */
  public getRoster(id: string): Observable<RosterEntry[]> {
    return this.apiService.get<RosterEntry[]>(`schedules/${id}/roster`);
  }
}
