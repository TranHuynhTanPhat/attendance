import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { LessonStatus } from '../lesson.entity';

export class SetLessonStatusDto {
  @ApiProperty({ enum: LessonStatus })
  @IsEnum(LessonStatus)
  status: LessonStatus;
}
