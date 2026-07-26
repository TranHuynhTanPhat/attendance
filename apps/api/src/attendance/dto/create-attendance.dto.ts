import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { AttendanceStatus } from '../attendance.entity';

export class CreateAttendanceDto {
  @ApiProperty({ example: '1', description: 'ID lịch học' })
  @IsString()
  @IsNotEmpty({ message: 'Lịch học không được để trống' })
  scheduleId: string;

  @ApiPropertyOptional({
    enum: AttendanceStatus,
    default: AttendanceStatus.PRESENT,
  })
  @IsOptional()
  @IsEnum(AttendanceStatus)
  status?: AttendanceStatus;

  @ApiPropertyOptional({ example: 'Đi trễ do kẹt xe' })
  @IsOptional()
  @IsString()
  note?: string;
}
