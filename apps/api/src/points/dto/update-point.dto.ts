import { PartialType } from '@nestjs/swagger';
import { CreatePointDto } from './create-point.dto';

/**
 * Cập nhật một phần. Phải là class (không phải `Partial<CreatePointDto>`): kiểu `Partial<>` biên dịch ra metatype
 * `Object` nên `ValidationPipe` bỏ qua hoàn toàn — mất whitelist/forbidNonWhitelisted và kiểm tra kiểu.
 */
export class UpdatePointDto extends PartialType(CreatePointDto) {}
