import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import type { HskVersion } from '@attendx/shared-types';
import { HSK_VERSIONS } from '../hsk-version';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { LessonStatus } from '../lesson.entity';

export class LessonsAdminQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: HSK_VERSIONS })
  @IsOptional()
  @IsIn(HSK_VERSIONS)
  version?: HskVersion;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(9)
  band?: number;

  @ApiPropertyOptional({ enum: LessonStatus })
  @IsOptional()
  @IsEnum(LessonStatus)
  status?: LessonStatus;
}
