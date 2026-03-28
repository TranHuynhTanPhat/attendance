import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';

@Entity('schedules')
export class Schedule {
  @ApiProperty()
  @PrimaryGeneratedColumn()
  id: number;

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

  @ApiProperty({ example: 'Nguyễn Văn B', nullable: true })
  @Column({ nullable: true })
  instructor: string;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
