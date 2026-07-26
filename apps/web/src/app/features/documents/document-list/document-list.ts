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
import { DOCUMENT_TYPE_LABEL, Document, DocumentType } from '../../../core/models/document.model';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

const PAGE_SIZE = 12;
const SEARCH_DEBOUNCE_MS = 350;

@Component({
  selector: 'app-document-list',
  imports: [
    DatePipe,
    StateBlock,
    Pagination,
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
  private searchTimer?: ReturnType<typeof setTimeout>;

  readonly typeLabel = DOCUMENT_TYPE_LABEL;
  readonly typeOptions: DocumentType[] = ['slide', 'video', 'pdf', 'link', 'other'];

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly items = signal<Document[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly keyword = signal('');
  /** null = không lọc theo loại. Chỉ lọc trong trang hiện tại vì backend chưa hỗ trợ lọc theo type. */
  readonly activeType = signal<DocumentType | null>(null);

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));

  readonly filtered = computed(() => {
    const type = this.activeType();
    if (!type) return this.items();
    return this.items().filter((doc) => doc.type === type);
  });

  constructor() {
    this.load(1);
  }

  load(page: number = this.page()): void {
    this.page.set(page);
    this.loading.set(true);
    this.error.set(null);

    this.documentsService
      .list({ page, limit: PAGE_SIZE, search: this.keyword().trim() || undefined })
      .subscribe({
        next: (result) => {
          this.items.set(result.items);
          this.total.set(result.total);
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
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(1), SEARCH_DEBOUNCE_MS);
  }

  filterByType(type: DocumentType | null): void {
    this.activeType.set(type);
  }
}
