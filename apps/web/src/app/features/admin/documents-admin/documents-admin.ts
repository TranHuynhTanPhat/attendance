import { Component, computed, inject, signal } from '@angular/core';
import { LucidePencil, LucidePlus, LucideSearch, LucideTrash2 } from '@lucide/angular';
import { DocumentsService } from '../../../core/services/documents.service';
import { DOCUMENT_TYPE_LABEL, Document, DocumentType } from '../../../core/models/document.model';
import { CreateDocumentRequest } from '../../../core/models/requests/create-document.request';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { Modal } from '../../../shared/ui/modal/modal';
import { apiErrorMessage } from '../../../core/utils/http-error.util';

const PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 350;

const EMPTY_FORM: CreateDocumentRequest = {
  title: '',
  description: '',
  url: '',
  type: 'other',
  topic: '',
};

@Component({
  selector: 'app-documents-admin',
  imports: [StateBlock, Pagination, Modal, LucidePlus, LucidePencil, LucideTrash2, LucideSearch],
  templateUrl: './documents-admin.html',
  styleUrl: './documents-admin.css',
})
export class DocumentsAdmin {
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

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));

  readonly modalOpen = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly form = signal<CreateDocumentRequest>({ ...EMPTY_FORM });
  readonly formError = signal<string | null>(null);
  readonly submitting = signal(false);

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

  openCreate(): void {
    this.editingId.set(null);
    this.form.set({ ...EMPTY_FORM });
    this.formError.set(null);
    this.modalOpen.set(true);
  }

  openEdit(doc: Document): void {
    this.editingId.set(doc.id);
    this.form.set({
      title: doc.title,
      description: doc.description ?? '',
      url: doc.url,
      type: doc.type,
      topic: doc.topic ?? '',
    });
    this.formError.set(null);
    this.modalOpen.set(true);
  }

  closeModal(): void {
    this.modalOpen.set(false);
  }

  onFieldInput(field: keyof CreateDocumentRequest, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.form.update((f) => ({ ...f, [field]: value }));
  }

  submit(): void {
    const dto = this.form();
    if (!dto.title.trim() || !dto.url.trim()) {
      this.formError.set('Vui lòng điền tiêu đề và URL.');
      return;
    }

    this.submitting.set(true);
    this.formError.set(null);

    const payload: CreateDocumentRequest = {
      ...dto,
      description: dto.description?.trim() || undefined,
      topic: dto.topic?.trim() || undefined,
    };

    const editingId = this.editingId();
    const request = editingId
      ? this.documentsService.update(editingId, payload)
      : this.documentsService.create(payload);

    request.subscribe({
      next: () => {
        this.submitting.set(false);
        this.modalOpen.set(false);
        this.load(this.page());
      },
      error: (err) => {
        this.submitting.set(false);
        this.formError.set(apiErrorMessage(err, 'Lưu tài liệu thất bại. Vui lòng thử lại.'));
      },
    });
  }

  remove(doc: Document): void {
    if (!confirm(`Xóa tài liệu "${doc.title}"?`)) return;

    this.documentsService.remove(doc.id).subscribe({
      next: () => {
        const nextPage =
          this.items().length === 1 && this.page() > 1 ? this.page() - 1 : this.page();
        this.load(nextPage);
      },
      error: (err) => this.error.set(apiErrorMessage(err, 'Xóa tài liệu thất bại.')),
    });
  }
}
