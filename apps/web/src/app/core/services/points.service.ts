import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../http/api.service';
import { Point, TopicPointGroup } from '../models/point.model';
import { Topic } from '../models/topic.model';
import { Paginated, PaginationParams } from '../models/paginated.model';
import { CreatePointRequest } from '../models/requests/create-point.request';
import { CreateTopicRequest } from '../models/requests/create-topic.request';
import { fetchAllPages, toPaginationParams } from '../utils/pagination.util';

@Injectable({
  providedIn: 'root',
})
export class PointsService {
  private readonly apiService = inject(ApiService);

  /** GET /points — điểm của mình, backend đã gom nhóm theo topic kèm average. */
  public myPointsByTopic(): Observable<TopicPointGroup[]> {
    return this.apiService.get<TopicPointGroup[]>('points');
  }

  /** GET /points/topics — phân trang + tìm theo tên. */
  public topics(params?: PaginationParams): Observable<Paginated<Topic>> {
    return this.apiService.get<Paginated<Topic>>('points/topics', toPaginationParams(params));
  }

  /** Mọi topic (tải hết các trang) — dùng đổ ô chọn topic ở các form. */
  public allTopics(): Observable<Topic[]> {
    return fetchAllPages((page) => this.topics(page));
  }

  /** POST /points/topics — [Admin] */
  public createTopic(dto: CreateTopicRequest): Observable<Topic> {
    return this.apiService.post<Topic>('points/topics', dto);
  }

  /** PUT /points/topics/:id — [Admin] */
  public updateTopic(id: string, dto: Partial<CreateTopicRequest>): Observable<Topic> {
    return this.apiService.put<Topic>(`points/topics/${id}`, dto);
  }

  /**
   * DELETE /points/topics/:id — [Admin]. Còn buổi học/điểm số/đề gắn với topic thì backend trả 409 kèm `dependents`
   * trừ khi `force` (khi đó xoá theo tầng lịch học/điểm số).
   */
  public removeTopic(id: string, force = false): Observable<{ message: string }> {
    return this.apiService.delete<{ message: string }>(
      `points/topics/${id}`,
      toPaginationParams({ force: force ? 'true' : undefined }),
    );
  }

  /** GET /points/all — chỉ admin: phân trang, tìm theo tên/email/topic, lọc theo lớp. */
  public findAll(params?: PaginationParams & { classId?: string }): Observable<Paginated<Point>> {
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
