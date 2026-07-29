import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { AttendanceStatus } from '../attendance.entity';

export class ManualAttendanceDto {
  @ApiProperty({ description: 'ID học sinh' })
  @IsString()
  @IsNotEmpty({ message: 'Học sinh không được để trống' })
  userId: string;

  @ApiProperty({ description: 'ID lịch học' })
  @IsString()
  @IsNotEmpty({ message: 'Lịch học không được để trống' })
  scheduleId: string;

  @ApiProperty({ enum: AttendanceStatus, example: AttendanceStatus.PRESENT })
  @IsEnum(AttendanceStatus)
  status: AttendanceStatus;

  @ApiPropertyOptional({ example: 'Điểm danh bù' })
  @IsOptional()
  @IsString()
  note?: string;
}
