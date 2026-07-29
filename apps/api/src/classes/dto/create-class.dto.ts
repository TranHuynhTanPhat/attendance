import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateClassDto {
  @ApiProperty({ example: 'Lớp JavaScript K1' })
  @IsString()
  @IsNotEmpty({ message: 'Tên lớp không được để trống' })
  name: string;

  @ApiPropertyOptional({ example: 'Lớp học buổi tối, khai giảng tháng 1' })
  @IsOptional()
  @IsString()
  description?: string;
}
