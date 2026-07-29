import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { ExamSubmission } from './exam-submission.entity';
import { ExamQuestion } from './exam-question.entity';
import { ExamQuestionOption } from './exam-question-option.entity';

@Entity('exam_answers')
export class ExamAnswer {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ type: () => ExamSubmission })
  @ManyToOne(() => ExamSubmission, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'submission_id' })
  submission: ExamSubmission;

  @ApiProperty({ type: () => ExamQuestion })
  @ManyToOne(() => ExamQuestion, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'question_id' })
  question: ExamQuestion;

  @ApiProperty({ type: () => ExamQuestionOption, nullable: true })
  @ManyToOne(() => ExamQuestionOption, {
    eager: true,
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'selected_option_id' })
  selectedOption: ExamQuestionOption | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'essay_text', type: 'text', nullable: true })
  essayText: string | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'is_correct', type: 'boolean', nullable: true })
  isCorrect: boolean | null;

  @ApiProperty({ nullable: true, example: 5 })
  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  score: number | null;
}
