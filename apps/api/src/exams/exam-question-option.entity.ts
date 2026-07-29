import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { ExamQuestion } from './exam-question.entity';

@Entity('exam_question_options')
export class ExamQuestionOption {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ type: () => ExamQuestion })
  @ManyToOne(() => ExamQuestion, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'question_id' })
  question: ExamQuestion;

  @ApiProperty({ example: 'Ngôn ngữ thông dịch chạy trên trình duyệt' })
  @Column()
  content: string;

  @ApiProperty({ example: true })
  @Column({ name: 'is_correct', default: false })
  isCorrect: boolean;
}
