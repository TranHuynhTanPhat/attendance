import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { Exam } from './exam.entity';
import { User } from '../users/user.entity';

export enum ExamSubmissionStatus {
  SUBMITTED = 'submitted',
  GRADING = 'grading',
  GRADED = 'graded',
}

@Entity('exam_submissions')
export class ExamSubmission {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ type: () => Exam })
  @ManyToOne(() => Exam, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'exam_id' })
  exam: Exam;

  @ApiProperty({ type: () => User })
  @ManyToOne(() => User, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student: User;

  @ApiProperty()
  @CreateDateColumn({ name: 'submitted_at' })
  submittedAt: Date;

  @ApiProperty({
    enum: ExamSubmissionStatus,
    example: ExamSubmissionStatus.GRADING,
  })
  @Column({
    type: 'enum',
    enum: ExamSubmissionStatus,
    default: ExamSubmissionStatus.SUBMITTED,
  })
  status: ExamSubmissionStatus;

  @ApiProperty({ example: 6 })
  @Column({
    name: 'auto_score',
    type: 'decimal',
    precision: 5,
    scale: 2,
    default: 0,
  })
  autoScore: number;

  @ApiProperty({ nullable: true, example: 3 })
  @Column({
    name: 'manual_score',
    type: 'decimal',
    precision: 5,
    scale: 2,
    nullable: true,
  })
  manualScore: number | null;

  @ApiProperty({ nullable: true, example: 9 })
  @Column({
    name: 'total_score',
    type: 'decimal',
    precision: 5,
    scale: 2,
    nullable: true,
  })
  totalScore: number | null;

  @ApiProperty({ type: () => User, nullable: true })
  @ManyToOne(() => User, { eager: true, onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'graded_by' })
  gradedBy: User | null;

  @ApiProperty({ nullable: true })
  @Column({ name: 'graded_at', type: 'timestamptz', nullable: true })
  gradedAt: Date | null;
}
