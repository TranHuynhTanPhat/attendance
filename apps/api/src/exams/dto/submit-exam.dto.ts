import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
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
  essayText?: string;
}

export class SubmitExamDto {
  @ApiProperty({ type: [SubmitExamAnswerDto] })
  @IsArray()
  @ArrayNotEmpty({ message: 'Bài làm phải có ít nhất 1 câu trả lời' })
  @ValidateNested({ each: true })
  @Type(() => SubmitExamAnswerDto)
  answers: SubmitExamAnswerDto[];
}
