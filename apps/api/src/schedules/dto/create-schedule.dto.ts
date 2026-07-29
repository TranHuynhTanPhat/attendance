import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  ValidateIf,
} from 'class-validator';
import { ScheduleMode } from '../schedule.entity';

export class CreateScheduleDto {
  @ApiProperty({ example: 'Buổi 1: Giới thiệu JavaScript' })
  @IsString()
  @IsNotEmpty({ message: 'Tiêu đề không được để trống' })
  title: string;

  @ApiPropertyOptional({ example: 'Học về biến, kiểu dữ liệu, hàm' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: '2024-01-15', description: 'Ngày học (YYYY-MM-DD)' })
  @IsString()
  @IsNotEmpty({ message: 'Ngày học không được để trống' })
  sessionDate: string;

  @ApiProperty({ example: '08:00', description: 'Giờ bắt đầu (HH:MM)' })
  @IsString()
  @IsNotEmpty({ message: 'Giờ bắt đầu không được để trống' })
  startTime: string;

  @ApiProperty({ example: '10:00', description: 'Giờ kết thúc (HH:MM)' })
  @IsString()
  @IsNotEmpty({ message: 'Giờ kết thúc không được để trống' })
  endTime: string;

  @ApiPropertyOptional({ example: 'Phòng A101' })
  @IsOptional()
  @IsString()
  location?: string;

  @ApiProperty({
    example: 'd290f1ee-6c54-4b01-90e6-d701748f0851',
    description: 'ID của user',
  })
  @IsString()
  @IsNotEmpty()
  instructorID: string;

  @ApiProperty({
    example: 'b33e468e-9c7a-449e-9d29-573e34b17169',
    description: 'ID của topic',
  })
  @IsString()
  @IsNotEmpty()
  topicId: string;

  @ApiProperty({
    example: 'c44f579f-ad8b-450f-ae3a-684f45c28270',
    description: 'ID của lớp học',
  })
  @IsString()
  @IsNotEmpty({ message: 'Lớp học không được để trống' })
  classId: string;

  @ApiProperty({ enum: ScheduleMode, example: ScheduleMode.OFFLINE })
  @IsEnum(ScheduleMode, { message: 'Hình thức phải là online hoặc offline' })
  mode: ScheduleMode;

  @ApiPropertyOptional({ example: 'https://meet.google.com/abc-defg-hij' })
  @ValidateIf((o: CreateScheduleDto) => o.mode === ScheduleMode.ONLINE)
  @IsUrl({}, { message: 'Link tham gia phải là URL hợp lệ' })
  @IsNotEmpty({ message: 'Buổi học online phải có link tham gia' })
  meetingLink?: string;
}
