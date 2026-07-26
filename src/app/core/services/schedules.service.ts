import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../http/api.service';
import { Schedule } from '../models/schedule.model';

@Injectable({
  providedIn: 'root'
})
export class SchedulesService {
  private readonly apiService = inject(ApiService);

  /** GET /schedules — backend trả về đã sắp xếp theo ngày rồi giờ bắt đầu. */
  public list(): Observable<Schedule[]> {
    return this.apiService.get<Schedule[]>('schedules');
  }

  /** GET /schedules/:id */
  public detail(id: string): Observable<Schedule> {
    return this.apiService.get<Schedule>(`schedules/${id}`);
  }
}
