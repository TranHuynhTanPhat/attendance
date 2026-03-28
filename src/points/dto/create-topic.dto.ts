import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateTopicDto {
  @ApiProperty({ example: 'JavaScript Cơ Bản' })
  @IsString()
  @IsNotEmpty({ message: 'Tên topic không được để trống' })
  name: string;

  @ApiPropertyOptional({ example: 'Nội dung về nền tảng JavaScript' })
  @IsOptional()
  @IsString()
  description?: string;
}
