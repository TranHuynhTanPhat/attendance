import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class GradeExamAnswerDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  answerId: string;

  @ApiProperty({ example: 4.5 })
  @IsNumber()
  @Min(0)
  score: number;
}

export class GradeExamDto {
  @ApiProperty({ type: [GradeExamAnswerDto] })
  @IsArray()
  @ArrayNotEmpty({ message: 'Phải chấm ít nhất 1 câu tự luận' })
  @ValidateNested({ each: true })
  @Type(() => GradeExamAnswerDto)
  scores: GradeExamAnswerDto[];
}
