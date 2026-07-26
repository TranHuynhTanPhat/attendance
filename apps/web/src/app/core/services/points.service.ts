import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../http/api.service';
import { Point, TopicPointGroup } from '../models/point.model';
import { Topic } from '../models/topic.model';
import { Paginated, PaginationParams } from '../models/paginated.model';
import { CreatePointRequest } from '../models/requests/create-point.request';
import { CreateTopicRequest } from '../models/requests/create-topic.request';
import { toPaginationParams } from '../utils/pagination.util';

@Injectable({
  providedIn: 'root',
})
export class PointsService {
  private readonly apiService = inject(ApiService);

  /** GET /points — điểm của mình, backend đã gom nhóm theo topic kèm average. */
  public myPointsByTopic(): Observable<TopicPointGroup[]> {
    return this.apiService.get<TopicPointGroup[]>('points');
  }

  /** GET /points/topics */
  public topics(): Observable<Topic[]> {
    return this.apiService.get<Topic[]>('points/topics');
  }

  /** POST /points/topics — [Admin] */
  public createTopic(dto: CreateTopicRequest): Observable<Topic> {
    return this.apiService.post<Topic>('points/topics', dto);
  }

  /** PUT /points/topics/:id — [Admin] */
  public updateTopic(id: string, dto: Partial<CreateTopicRequest>): Observable<Topic> {
    return this.apiService.put<Topic>(`points/topics/${id}`, dto);
  }

  /** DELETE /points/topics/:id — [Admin]. Xóa topic sẽ xóa theo tầng lịch học/điểm số gắn với nó. */
  public removeTopic(id: string): Observable<{ message: string }> {
    return this.apiService.delete<{ message: string }>(`points/topics/${id}`);
  }

  /** GET /points/all — chỉ admin, hỗ trợ phân trang. */
  public findAll(params?: PaginationParams): Observable<Paginated<Point>> {
    return this.apiService.get<Paginated<Point>>('points/all', toPaginationParams(params));
  }

  /** POST /points — [Admin] chấm điểm cho user */
  public addPoint(dto: CreatePointRequest): Observable<Point> {
    return this.apiService.post<Point>('points', dto);
  }

  /** PUT /points/:id — [Admin] */
  public updatePoint(id: string, dto: Partial<CreatePointRequest>): Observable<Point> {
    return this.apiService.put<Point>(`points/${id}`, dto);
  }

  /** DELETE /points/:id — [Admin] */
  public removePoint(id: string): Observable<{ message: string }> {
    return this.apiService.delete<{ message: string }>(`points/${id}`);
  }
}
