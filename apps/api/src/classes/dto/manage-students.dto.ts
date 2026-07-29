import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsString } from 'class-validator';

export class ManageStudentsDto {
  @ApiProperty({
    type: [String],
    example: ['b33e468e-9c7a-449e-9d29-573e34b17169'],
  })
  @IsArray()
  @ArrayNotEmpty({ message: 'Danh sách học sinh không được để trống' })
  @IsString({ each: true })
  userIds: string[];
}
