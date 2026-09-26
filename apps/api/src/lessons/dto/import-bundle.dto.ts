import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { ImportFileInfo, UploadedAsset } from '@attendx/shared-types';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

/** Một bài cần nhập: xem `ImportBundle` ở @attendx/shared-types. Nội dung JSON được server tự kiểm bằng JSON Schema. */
export class ImportPlanDto {
  @ApiProperty({ description: 'Nội dung lesson.json' })
  @IsDefined()
  lesson: unknown;

  @ApiPropertyOptional({
    description: 'Từ vựng liên quan (words.json / all-words.json)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2000)
  words?: unknown[];

  @ApiPropertyOptional({ description: 'Nội dung nguyên văn audio-map.json' })
  @IsOptional()
  audioMap?: unknown;

  @ApiPropertyOptional({ description: 'Thư mục chứa audio-map ("" = gốc)' })
  @IsOptional()
  @IsString()
  audioMapDir?: string;

  @ApiProperty({ example: 'hsk1-l01' })
  @IsString()
  lessonDir: string;

  @ApiProperty({
    description: 'Mọi file trong thư mục được kéo vào: [{path, size}]',
  })
  @IsArray()
  @ArrayMaxSize(5000)
  files: ImportFileInfo[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  overwriteWords?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  force?: boolean;
}

export class ImportCommitDto extends ImportPlanDto {
  @ApiProperty({ description: 'path → asset đã tải ở bước /import/files' })
  @IsObject()
  uploaded: Record<string, UploadedAsset>;
}
