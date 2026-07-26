import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../http/api.service';
import { Document } from '../models/document.model';
import { Paginated, PaginationParams } from '../models/paginated.model';
import { CreateDocumentRequest } from '../models/requests/create-document.request';
import { toPaginationParams } from '../utils/pagination.util';

@Injectable({
  providedIn: 'root',
})
export class DocumentsService {
  private readonly apiService = inject(ApiService);

  /** GET /documents — mới nhất trước, hỗ trợ phân trang + tìm kiếm theo tiêu đề. */
  public list(params?: PaginationParams): Observable<Paginated<Document>> {
    return this.apiService.get<Paginated<Document>>('documents', toPaginationParams(params));
  }

  /** GET /documents/:id */
  public detail(id: number): Observable<Document> {
    return this.apiService.get<Document>(`documents/${id}`);
  }

  /** POST /documents — [Admin] */
  public create(dto: CreateDocumentRequest): Observable<Document> {
    return this.apiService.post<Document>('documents', dto);
  }

  /** PUT /documents/:id — [Admin] */
  public update(id: number, dto: Partial<CreateDocumentRequest>): Observable<Document> {
    return this.apiService.put<Document>(`documents/${id}`, dto);
  }

  /** DELETE /documents/:id — [Admin] */
  public remove(id: number): Observable<{ message: string }> {
    return this.apiService.delete<{ message: string }>(`documents/${id}`);
  }
}
