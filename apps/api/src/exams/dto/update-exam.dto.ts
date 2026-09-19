import { PartialType } from '@nestjs/swagger';
import { CreateExamDto } from './create-exam.dto';

/**
 * Cập nhật một phần. Phải là class (không phải `Partial<CreateExamDto>`): kiểu `Partial<>` biên dịch ra metatype
 * `Object` nên `ValidationPipe` bỏ qua hoàn toàn — mất whitelist/forbidNonWhitelisted và kiểm tra kiểu.
 */
export class UpdateExamDto extends PartialType(CreateExamDto) {}
