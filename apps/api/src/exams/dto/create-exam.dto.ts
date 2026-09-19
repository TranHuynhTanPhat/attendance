import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreateExamDto {
  @ApiProperty({ example: 'Kiểm tra giữa kỳ - JavaScript' })
  @IsString()
  @IsNotEmpty({ message: 'Tiêu đề không được để trống' })
  title: string;

  @ApiPropertyOptional({ example: 'Bài kiểm tra 45 phút' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'c44f579f-ad8b-450f-ae3a-684f45c28270' })
  @IsString()
  @IsNotEmpty({ message: 'Lớp học không được để trống' })
  classId: string;

  @ApiProperty({
    type: [String],
    example: ['b33e468e-9c7a-449e-9d29-573e34b17169'],
  })
  @IsArray()
  @ArrayNotEmpty({ message: 'Đề kiểm tra phải gắn ít nhất 1 topic' })
  @IsString({ each: true })
  topicIds: string[];

  @ApiPropertyOptional({
    example: 1,
    default: 1,
    description: 'Số lượt làm bài tối đa mỗi học sinh',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  maxAttempts?: number;

  @ApiPropertyOptional({
    example: '2026-08-01T08:00:00.000Z',
    nullable: true,
    description: 'null = không giới hạn (dùng khi sửa để xoá giới hạn)',
  })
  @IsOptional()
  @IsDateString()
  openAt?: string | null;

  @ApiPropertyOptional({
    example: '2026-08-01T09:00:00.000Z',
    nullable: true,
    description: 'null = không giới hạn (dùng khi sửa để xoá giới hạn)',
  })
  @IsOptional()
  @IsDateString()
  closeAt?: string | null;
}
