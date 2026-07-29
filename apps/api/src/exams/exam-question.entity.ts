import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { Exam } from './exam.entity';

export enum ExamQuestionType {
  MULTIPLE_CHOICE = 'multiple_choice',
  ESSAY = 'essay',
}

@Entity('exam_questions')
export class ExamQuestion {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ type: () => Exam })
  @ManyToOne(() => Exam, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'exam_id' })
  exam: Exam;

  @ApiProperty({
    enum: ExamQuestionType,
    example: ExamQuestionType.MULTIPLE_CHOICE,
  })
  @Column({ type: 'enum', enum: ExamQuestionType })
  type: ExamQuestionType;

  @ApiProperty({ example: 'JavaScript là ngôn ngữ lập trình gì?' })
  @Column()
  content: string;

  @ApiProperty({ example: 10 })
  @Column({ type: 'decimal', precision: 5, scale: 2 })
  points: number;

  @ApiProperty({ example: 1 })
  @Column()
  order: number;
}
