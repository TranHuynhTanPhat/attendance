import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsString,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ExamQuestionType } from '../exam-question.entity';

export class ExamQuestionOptionInput {
  @ApiProperty({ example: 'Ngôn ngữ thông dịch chạy trên trình duyệt' })
  @IsString()
  @IsNotEmpty()
  content: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  isCorrect: boolean;
}

export class CreateExamQuestionDto {
  @ApiProperty({
    enum: ExamQuestionType,
    example: ExamQuestionType.MULTIPLE_CHOICE,
  })
  @IsEnum(ExamQuestionType)
  type: ExamQuestionType;

  @ApiProperty({ example: 'JavaScript là ngôn ngữ lập trình gì?' })
  @IsString()
  @IsNotEmpty({ message: 'Nội dung câu hỏi không được để trống' })
  content: string;

  @ApiProperty({ example: 10 })
  @IsNumber()
  @Min(0)
  points: number;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  order: number;

  @ApiProperty({ type: [ExamQuestionOptionInput], required: false })
  @ValidateIf(
    (o: CreateExamQuestionDto) => o.type === ExamQuestionType.MULTIPLE_CHOICE,
  )
  @IsArray()
  @ArrayMinSize(2, { message: 'Câu trắc nghiệm cần ít nhất 2 lựa chọn' })
  @ValidateNested({ each: true })
  @Type(() => ExamQuestionOptionInput)
  options?: ExamQuestionOptionInput[];
}
