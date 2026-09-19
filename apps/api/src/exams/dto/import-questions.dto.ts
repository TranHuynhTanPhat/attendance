import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';
import { CreateExamQuestionDto } from './create-exam-question.dto';

/** Câu hỏi khi nhập hàng loạt: `order` tuỳ chọn — bỏ trống thì nối tiếp sau câu cuối cùng của đề. */
export class ImportQuestionDto extends OmitType(CreateExamQuestionDto, [
  'order',
] as const) {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  order?: number;
}

export const MAX_IMPORT_QUESTIONS = 200;

export class ImportQuestionsDto {
  @ApiProperty({ type: [ImportQuestionDto] })
  @IsArray()
  @ArrayNotEmpty({ message: 'Danh sách câu hỏi không được để trống' })
  @ArrayMaxSize(MAX_IMPORT_QUESTIONS, {
    message: `Mỗi lần nhập tối đa ${MAX_IMPORT_QUESTIONS} câu hỏi`,
  })
  @ValidateNested({ each: true })
  @Type(() => ImportQuestionDto)
  questions: ImportQuestionDto[];
}
