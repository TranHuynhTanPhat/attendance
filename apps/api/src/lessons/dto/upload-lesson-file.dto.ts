import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, Matches } from 'class-validator';

export class UploadLessonFileDto {
  @ApiProperty({ example: 'hsk1-l01' })
  @IsString()
  @Matches(/^hsk\d+(-v2)?-l\d+$/, {
    message: 'lessonId phải dạng hsk1-l01 (3.0) hoặc hsk1-v2-l01 (2.0)',
  })
  lessonId: string;

  @ApiProperty({ enum: ['pptx', 'image', 'audio'] })
  @IsIn(['pptx', 'image', 'audio'])
  kind: 'pptx' | 'image' | 'audio';

  @ApiProperty({
    example: 'hsk-lessons/hsk1-l01/audio',
    description: 'Thư mục đích trên Cloudinary (do bước plan trả về)',
  })
  @IsString()
  @Matches(/^hsk-lessons\/[A-Za-z0-9_\-./]*$/, {
    message: 'folder phải nằm dưới hsk-lessons/',
  })
  folder: string;

  @ApiProperty({
    example: '01-1',
    description: 'Tên (public_id) không gồm thư mục',
  })
  @IsString()
  @Matches(/^[A-Za-z0-9_\-.]+$/, { message: 'name chỉ gồm chữ, số, - _ .' })
  name: string;
}
