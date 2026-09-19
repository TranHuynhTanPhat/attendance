import { PartialType } from '@nestjs/swagger';
import { CreateClassDto } from './create-class.dto';

/**
 * Cập nhật một phần. Phải là class (không phải `Partial<CreateClassDto>`): kiểu `Partial<>` biên dịch ra metatype
 * `Object` nên `ValidationPipe` bỏ qua hoàn toàn — mất whitelist/forbidNonWhitelisted và kiểm tra kiểu.
 */
export class UpdateClassDto extends PartialType(CreateClassDto) {}
