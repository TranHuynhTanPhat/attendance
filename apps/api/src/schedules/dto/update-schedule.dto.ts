import { PartialType } from '@nestjs/swagger';
import { CreateScheduleDto } from './create-schedule.dto';

/**
 * Cập nhật một phần. Phải là class (không phải `Partial<CreateScheduleDto>`): kiểu `Partial<>` biên dịch ra metatype
 * `Object` nên `ValidationPipe` bỏ qua hoàn toàn — mất whitelist/forbidNonWhitelisted và kiểm tra kiểu.
 */
export class UpdateScheduleDto extends PartialType(CreateScheduleDto) {}
