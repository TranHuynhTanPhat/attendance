import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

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
}
