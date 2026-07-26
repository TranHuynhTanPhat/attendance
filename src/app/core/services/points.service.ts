import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../http/api.service';
import { Point, TopicPointGroup } from '../models/point.model';
import { Topic } from '../models/topic.model';

@Injectable({
  providedIn: 'root'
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

  /** GET /points/all — chỉ admin. */
  public findAll(): Observable<Point[]> {
    return this.apiService.get<Point[]>('points/all');
  }
}
