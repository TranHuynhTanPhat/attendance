import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class ExamsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Chỉ lấy đề của lớp này' })
  @IsOptional()
  @IsUUID()
  classId?: string;
}
