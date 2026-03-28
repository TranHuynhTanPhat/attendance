import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreatePointDto {
  @ApiProperty({ example: 1, description: 'ID của user' })
  @IsNumber()
  @IsNotEmpty()
  userId: number;

  @ApiProperty({ example: 1, description: 'ID của topic' })
  @IsNumber()
  @IsNotEmpty()
  topicId: number;

  @ApiProperty({ example: 85.5, description: 'Điểm số (0-100)' })
  @IsNumber()
  @Min(0)
  @Max(100)
  score: number;

  @ApiPropertyOptional({ example: 'Làm bài tập đầy đủ' })
  @IsOptional()
  @IsString()
  note?: string;
}
