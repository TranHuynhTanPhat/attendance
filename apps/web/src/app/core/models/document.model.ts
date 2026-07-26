import { User } from './user.model';

export type DocumentType = 'slide' | 'video' | 'pdf' | 'link' | 'other';

export interface Document {
  /** Bảng documents ở backend vẫn dùng khóa int, khác các bảng còn lại (uuid). */
  id: number;
  title: string;
  description?: string | null;
  url: string;
  type: DocumentType;
  /** Chuỗi tự do, không phải quan hệ tới bảng topics. */
  topic?: string | null;
  createdBy?: User | null;
  createdAt: string;
  updatedAt: string;
}

export const DOCUMENT_TYPE_LABEL: Record<DocumentType, string> = {
  slide: 'Slide',
  video: 'Video',
  pdf: 'PDF',
  link: 'Liên kết',
  other: 'Khác',
};
