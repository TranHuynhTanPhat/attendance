import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class SchedulesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Chỉ lấy buổi học của lớp này' })
  @IsOptional()
  @IsUUID()
  classId?: string;
}
