import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import {
  LucideExternalLink,
  LucideFile,
  LucideFileText,
  LucideLink,
  LucidePresentation,
  LucideSearch,
  LucideVideo,
} from '@lucide/angular';
import { DocumentsService } from '../../../core/services/documents.service';
import {
  DOCUMENT_TYPE_LABEL,
  Document,
  DocumentType,
} from '../../../core/models/document.model';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

@Component({
  selector: 'app-document-list',
  imports: [
    DatePipe,
    StateBlock,
    LucideSearch,
    LucideExternalLink,
    LucidePresentation,
    LucideVideo,
    LucideFileText,
    LucideLink,
    LucideFile,
  ],
  templateUrl: './document-list.html',
  styleUrl: './document-list.css',
})
export class DocumentList {
  private readonly documentsService = inject(DocumentsService);

  readonly typeLabel = DOCUMENT_TYPE_LABEL;
  readonly typeOptions: DocumentType[] = ['slide', 'video', 'pdf', 'link', 'other'];

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly documents = signal<Document[]>([]);
  readonly keyword = signal('');
  /** null = không lọc theo loại. */
  readonly activeType = signal<DocumentType | null>(null);

  readonly filtered = computed(() => {
    const keyword = this.keyword().trim().toLowerCase();
    const type = this.activeType();

    return this.documents().filter((doc) => {
      if (type && doc.type !== type) {
        return false;
      }
      if (!keyword) {
        return true;
      }
      return [doc.title, doc.description ?? '', doc.topic ?? ''].some((field) =>
        field.toLowerCase().includes(keyword),
      );
    });
  });

  /** Số tài liệu theo từng loại, để hiển thị lên chip lọc. */
  readonly countByType = computed(() => {
    const counts = new Map<DocumentType, number>();
    for (const doc of this.documents()) {
      counts.set(doc.type, (counts.get(doc.type) ?? 0) + 1);
    }
    return counts;
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.documentsService.list().subscribe({
      next: (documents) => {
        this.documents.set(documents);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, 'Không tải được danh sách tài liệu.'));
        this.loading.set(false);
      },
    });
  }

  onKeywordInput(event: Event): void {
    this.keyword.set((event.target as HTMLInputElement).value);
  }

  filterByType(type: DocumentType | null): void {
    this.activeType.set(type);
  }

  countOf(type: DocumentType): number {
    return this.countByType().get(type) ?? 0;
  }
}
