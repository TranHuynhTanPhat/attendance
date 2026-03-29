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

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
