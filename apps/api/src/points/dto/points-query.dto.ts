import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class PointsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Chỉ lấy điểm của học sinh thuộc lớp này',
  })
  @IsOptional()
  @IsUUID()
  classId?: string;
}
