import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsObject, Min } from 'class-validator';

export class PutLearningStateDto {
  @ApiProperty({
    example: 3,
    description:
      'Phiên bản máy khách đã đọc lần cuối (0 = chưa có gì trên máy chủ). Lệch với phiên bản hiện tại → 409',
  })
  @IsInt()
  @Min(0)
  baseVersion: number;

  @ApiProperty({
    description:
      'Tệp sao lưu tiến độ ({ format: "attendx-learning-backup", version, data: { settings, progress, srs } })',
  })
  @IsObject()
  data: Record<string, unknown>;
}
