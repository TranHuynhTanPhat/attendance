import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  ManyToMany,
  JoinColumn,
  JoinTable,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { User } from '../users/user.entity';
import { Class } from '../classes/class.entity';
import { Topic } from '../points/topic.entity';

@Entity('exams')
export class Exam {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ example: 'Kiểm tra giữa kỳ - JavaScript' })
  @Column()
  title: string;

  @ApiProperty({ example: 'Bài kiểm tra 45 phút', nullable: true })
  @Column({ nullable: true })
  description: string;

  @ApiProperty({ type: () => Class })
  @ManyToOne(() => Class, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'class_id' })
  class: Class;

  @ApiProperty({ type: () => User })
  @ManyToOne(() => User, { eager: true, onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'created_by' })
  createdBy: User | null;

  @ApiProperty({ type: () => [Topic] })
  @ManyToMany(() => Topic, { eager: true })
  @JoinTable({
    name: 'exam_topics',
    joinColumn: { name: 'exam_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'topic_id', referencedColumnName: 'id' },
  })
  topics: Topic[];

  @ApiProperty({
    nullable: true,
    description: 'Thời điểm mở đề, để trống nếu không giới hạn',
  })
  @Column({ name: 'open_at', type: 'timestamptz', nullable: true })
  openAt: Date | null;

  @ApiProperty({
    nullable: true,
    description: 'Thời điểm đóng đề, để trống nếu không giới hạn',
  })
  @Column({ name: 'close_at', type: 'timestamptz', nullable: true })
  closeAt: Date | null;

  @ApiProperty({
    example: 1,
    description:
      'Số lượt làm bài tối đa mỗi học sinh (admin có thể mở thêm lượt cho từng học sinh)',
  })
  @Column({ name: 'max_attempts', type: 'int', default: 1 })
  maxAttempts: number;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
