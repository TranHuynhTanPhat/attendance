import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
} from 'class-validator';
import { DocumentType } from '../document.entity';

export class CreateDocumentDto {
  @ApiProperty({ example: 'Slide Buổi 1 - JavaScript Cơ Bản' })
  @IsString()
  @IsNotEmpty({ message: 'Tiêu đề không được để trống' })
  title: string;

  @ApiPropertyOptional({ example: 'Tài liệu slide tổng hợp buổi học đầu tiên' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'https://drive.google.com/file/...' })
  @IsUrl({}, { message: 'URL không hợp lệ' })
  @IsNotEmpty({ message: 'URL không được để trống' })
  url: string;

  @ApiPropertyOptional({ enum: DocumentType, default: DocumentType.OTHER })
  @IsOptional()
  @IsEnum(DocumentType)
  type?: DocumentType;

  @ApiPropertyOptional({ example: 'JavaScript' })
  @IsOptional()
  @IsString()
  topic?: string;
}
