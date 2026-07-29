import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { User } from '../users/user.entity';
import { Schedule } from '../schedules/schedule.entity';

export enum AttendanceStatus {
  PRESENT = 'present',
  ABSENT = 'absent',
  LATE = 'late',
}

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
