import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class SubmitExamAnswerDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  questionId: string;

  @ApiPropertyOptional({ description: 'Bắt buộc nếu câu hỏi là trắc nghiệm' })
  @IsOptional()
  @IsString()
  selectedOptionId?: string;

  @ApiPropertyOptional({ description: 'Bắt buộc nếu câu hỏi là tự luận' })
  @IsOptional()
  @IsString()
  @MaxLength(20000, { message: 'Bài tự luận quá dài (tối đa 20.000 ký tự)' })
  essayText?: string;
}

export class SubmitExamDto {
  @ApiProperty({ type: [SubmitExamAnswerDto] })
  @IsArray()
  @ArrayNotEmpty({ message: 'Bài làm phải có ít nhất 1 câu trả lời' })
  @ArrayMaxSize(500, { message: 'Bài làm có quá nhiều câu trả lời' })
  @ValidateNested({ each: true })
  @Type(() => SubmitExamAnswerDto)
  answers: SubmitExamAnswerDto[];
}
