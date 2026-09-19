import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { DocumentType } from '../document.entity';

export class DocumentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: DocumentType,
    description: 'Lọc theo loại tài liệu',
  })
  @IsOptional()
  @IsEnum(DocumentType)
  type?: DocumentType;
}
