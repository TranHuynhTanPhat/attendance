import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../http/api.service';
import { Attendance, AttendanceStats } from '../models/attendance.model';
import { AttendanceRequest } from '../models/requests/attendance.request';
import { Paginated, PaginationParams } from '../models/paginated.model';
import { toPaginationParams } from '../utils/pagination.util';

@Injectable({
  providedIn: 'root',
})
export class AttendanceService {
  private readonly apiService = inject(ApiService);

  /** POST /attendance/check-in — 409 nếu đã điểm danh buổi đó. */
  public checkIn(body: AttendanceRequest): Observable<Attendance> {
    return this.apiService.post<Attendance>('attendance/check-in', body);
  }

  /** GET /attendance — lịch sử của chính mình. */
  public myHistory(): Observable<Attendance[]> {
    return this.apiService.get<Attendance[]>('attendance');
  }

  /** GET /attendance/stats */
  public myStats(): Observable<AttendanceStats> {
    return this.apiService.get<AttendanceStats>('attendance/stats');
  }

  /** GET /attendance/all — chỉ admin, hỗ trợ phân trang. */
  public findAll(params?: PaginationParams): Observable<Paginated<Attendance>> {
    return this.apiService.get<Paginated<Attendance>>('attendance/all', toPaginationParams(params));
  }
}
