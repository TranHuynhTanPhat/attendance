import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../http/api.service';
import { Document } from '../models/document.model';

@Injectable({
  providedIn: 'root'
})
export class DocumentsService {
  private readonly apiService = inject(ApiService);

  /** GET /documents — mới nhất trước. */
  public list(): Observable<Document[]> {
    return this.apiService.get<Document[]>('documents');
  }

  /** GET /documents/:id */
  public detail(id: number): Observable<Document> {
    return this.apiService.get<Document>(`documents/${id}`);
  }
}
