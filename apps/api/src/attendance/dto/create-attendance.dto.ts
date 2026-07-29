import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateAttendanceDto {
  @ApiProperty({ example: '1', description: 'ID lịch học' })
  @IsString()
  @IsNotEmpty({ message: 'Lịch học không được để trống' })
  scheduleId: string;

  @ApiPropertyOptional({
    example: 'Đi trễ do kẹt xe',
    description:
      'Bắt buộc nếu điểm danh trễ (sau 5 phút kể từ giờ bắt đầu) — trạng thái present/late do server tự tính theo giờ, không nhận từ client',
  })
  @IsOptional()
  @IsString()
  note?: string;
}
