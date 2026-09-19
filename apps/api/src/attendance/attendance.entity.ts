import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { User } from '../users/user.entity';
import { Schedule } from '../schedules/schedule.entity';

export enum AttendanceStatus {
  PRESENT = 'present',
  ABSENT = 'absent',
  LATE = 'late',
}

/**
 * Một học sinh chỉ có một bản ghi cho một buổi học. Chống trùng ở DB (không chỉ ở service) vì `checkIn` và cron
 * quét vắng mặt có thể chạy đồng thời. `schedule_id` NULL (buổi học đã bị xoá) không bị coi là trùng nhau.
 */
@Unique('UQ_attendances_user_schedule', ['user', 'schedule'])
@Entity('attendances')
export class Attendance {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ type: () => User })
  @ManyToOne(() => User, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ApiProperty({ enum: AttendanceStatus })
  @Column({
    type: 'enum',
    enum: AttendanceStatus,
    default: AttendanceStatus.PRESENT,
  })
  status: AttendanceStatus;

  /**
   * onDelete: SET NULL (không CASCADE) — xoá một buổi học không được xoá luôn lịch sử điểm danh
   * đã ghi nhận; FE hiển thị "Buổi học không còn tồn tại" khi field này null.
   */
  @ApiProperty({ type: () => Schedule, nullable: true })
  @ManyToOne(() => Schedule, {
    eager: true,
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'schedule_id' })
  schedule: Schedule | null;

  @ApiProperty({ nullable: true })
  @Column({ nullable: true })
  note: string;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
