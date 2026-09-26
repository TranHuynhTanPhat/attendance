import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  public get<T>(path: string, params: HttpParams = new HttpParams()): Observable<T> {
    return this.http.get<T>(this.url(path), { params });
  }

  public post<T>(path: string, body: unknown): Observable<T> {
    return this.http.post<T>(this.url(path), body);
  }

  public put<T>(path: string, body: unknown): Observable<T> {
    return this.http.put<T>(this.url(path), body);
  }

  public patch<T>(path: string, body: unknown): Observable<T> {
    return this.http.patch<T>(this.url(path), body);
  }

  public delete<T>(path: string, params: HttpParams = new HttpParams()): Observable<T> {
    return this.http.delete<T>(this.url(path), { params });
  }

  /** baseUrl đã có sẵn dấu '/' ở cuối nên bỏ dấu '/' đầu của path để không thành '//'. */
  private url(path: string): string {
    return `${this.baseUrl}${path.replace(/^\/+/, '')}`;
  }
}
