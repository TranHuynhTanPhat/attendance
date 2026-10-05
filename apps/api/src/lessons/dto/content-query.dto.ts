import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import type { HskVersion } from '@attendx/shared-types';
import { HSK_VERSIONS } from '../hsk-version';

export class WordsQueryDto {
  @ApiPropertyOptional({
    description: 'Danh sách id cách nhau dấu phẩy (tối đa 500)',
  })
  @IsOptional()
  @IsString()
  ids?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(9)
  band?: number;

  @ApiPropertyOptional({
    enum: HSK_VERSIONS,
    description: 'Phiên bản chuẩn HSK; bỏ trống = mọi phiên bản',
  })
  @IsOptional()
  @IsIn(HSK_VERSIONS)
  version?: HskVersion;
}
