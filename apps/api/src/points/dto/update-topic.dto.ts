import { PartialType } from '@nestjs/swagger';
import { CreateTopicDto } from './create-topic.dto';

/**
 * Cập nhật một phần. Phải là class (không phải `Partial<CreateTopicDto>`): kiểu `Partial<>` biên dịch ra metatype
 * `Object` nên `ValidationPipe` bỏ qua hoàn toàn — mất whitelist/forbidNonWhitelisted và kiểm tra kiểu.
 */
export class UpdateTopicDto extends PartialType(CreateTopicDto) {}
