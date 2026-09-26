import type { DocumentType } from '@attendx/shared-types';

export type { Document, DocumentType } from '@attendx/shared-types';

export const DOCUMENT_TYPE_LABEL: Record<DocumentType, string> = {
  slide: 'Slide',
  video: 'Video',
  pdf: 'PDF',
  link: 'Liên kết',
  other: 'Khác',
};
