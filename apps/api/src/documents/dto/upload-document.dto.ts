import { OmitType } from '@nestjs/swagger';
import { CreateDocumentDto } from './create-document.dto';

/** Trường văn bản đi kèm file (multipart) — `url` do server điền từ Cloudinary. */
export class UploadDocumentDto extends OmitType(CreateDocumentDto, [
  'url',
] as const) {}
