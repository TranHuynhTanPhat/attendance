import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { User } from 'src/users/user.entity';
import { Topic } from 'src/points/topic.entity';
import { Class } from '../classes/class.entity';

export enum ScheduleMode {
  ONLINE = 'online',
  OFFLINE = 'offline',
}

@Entity('schedules')
export class Schedule {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ example: 'Buổi 1: Giới thiệu JavaScript' })
  @Column()
  title: string;

  @ApiProperty({ example: 'Học về biến, kiểu dữ liệu, hàm', nullable: true })
  @Column({ nullable: true })
  description: string;

  @ApiProperty({ example: '2024-01-15' })
  @Column({ name: 'session_date', type: 'date' })
  sessionDate: string;

  @ApiProperty({ example: '08:00' })
  @Column({ name: 'start_time', type: 'time' })
  startTime: string;

  @ApiProperty({ example: '10:00' })
  @Column({ name: 'end_time', type: 'time' })
  endTime: string;

  @ApiProperty({ example: 'Phòng A101', nullable: true })
  @Column({ nullable: true })
  location: string;

  @ApiProperty({ type: () => User })
  @ManyToOne(() => User, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'instructor_id' })
  instructor: User;

  @ApiProperty({ type: () => Topic })
  @ManyToOne(() => Topic, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'topic_id' })
  topic: Topic;

  @ApiProperty({ type: () => Class })
  @ManyToOne(() => Class, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'class_id' })
  class: Class;

  @ApiProperty({ enum: ScheduleMode, example: ScheduleMode.OFFLINE })
  @Column({ type: 'enum', enum: ScheduleMode })
  mode: ScheduleMode;

  @ApiProperty({
    example: 'https://meet.google.com/abc-defg-hij',
    nullable: true,
  })
  @Column({ name: 'meeting_link', type: 'varchar', nullable: true })
  meetingLink: string | null;

  @ApiProperty({
    nullable: true,
    description: 'Thời điểm cron quét vắng mặt đã xử lý buổi học này',
  })
  @Column({ name: 'absent_swept_at', type: 'timestamptz', nullable: true })
  absentSweptAt: Date | null;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
