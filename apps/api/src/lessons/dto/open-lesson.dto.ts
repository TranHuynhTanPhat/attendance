import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class OpenLessonDto {
  @ApiProperty({ example: 'b33e468e-9c7a-449e-9d29-573e34b17169' })
  @IsUUID()
  classId: string;
}
