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
import { Topic } from './topic.entity';
import { Exam } from '../exams/exam.entity';

@Entity('points')
export class Point {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ type: () => User })
  @ManyToOne(() => User, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ApiProperty({ type: () => Topic })
  @ManyToOne(() => Topic, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'topic_id' })
  topic: Topic;

  /**
   * Điểm sinh ra từ bài kiểm tra nào (null với điểm nhập tay và điểm cũ chưa liên kết được). SET NULL — xoá đề
   * KHÔNG được xoá điểm đã ghi. Không eager: không kéo cả đề (kèm lớp, topic) vào mọi truy vấn điểm.
   */
  @ManyToOne(() => Exam, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'exam_id' })
  exam: Exam | null;

  @ApiProperty({ example: 85.5 })
  @Column({ type: 'decimal', precision: 5, scale: 2 })
  score: number;

  @ApiProperty({ nullable: true })
  @Column({ nullable: true })
  note: string;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
