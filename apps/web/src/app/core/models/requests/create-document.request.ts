import { DocumentType } from '../document.model';

/** Khớp với CreateDocumentDto của attendance-api. */
export interface CreateDocumentRequest {
  title: string;
  description?: string;
  url: string;
  type?: DocumentType;
  topic?: string;
}
