import { PartialType } from '@nestjs/swagger';
import { CreateDocumentDto } from './create-document.dto';

/**
 * Cập nhật một phần. Phải là class (không phải `Partial<CreateDocumentDto>`): kiểu `Partial<>` biên dịch ra metatype
 * `Object` nên `ValidationPipe` bỏ qua hoàn toàn — mất whitelist/forbidNonWhitelisted và kiểm tra kiểu.
 */
export class UpdateDocumentDto extends PartialType(CreateDocumentDto) {}
