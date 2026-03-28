import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { AttendanceStatus } from '../attendance.entity';

export class CreateAttendanceDto {
  @ApiProperty({ example: '2024-01-15', description: 'Ngày buổi học (YYYY-MM-DD)' })
  @IsString()
  @IsNotEmpty({ message: 'Ngày buổi học không được để trống' })
  sessionDate: string;

  @ApiPropertyOptional({ enum: AttendanceStatus, default: AttendanceStatus.PRESENT })
  @IsOptional()
  @IsEnum(AttendanceStatus)
  status?: AttendanceStatus;

  @ApiPropertyOptional({ example: 'Đi trễ do kẹt xe' })
  @IsOptional()
  @IsString()
  note?: string;
}
