import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { Exam } from './exam.entity';
import { User } from '../users/user.entity';

/**
 * Lượt làm bài admin cấp THÊM cho một học sinh ("mở lại" đề). Mỗi lần mở lại cộng 1 vào `extraAttempts`; lịch sử
 * bản nộp cũ giữ nguyên. Học sinh có bản ghi này (extraAttempts > 0) được bỏ qua giới hạn `openAt/closeAt`.
 */
@Unique('UQ_exam_attempt_grants_exam_student', ['exam', 'student'])
@Entity('exam_attempt_grants')
export class ExamAttemptGrant {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Exam, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'exam_id' })
  exam: Exam;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student: User;

  @ApiProperty({ example: 1 })
  @Column({ name: 'extra_attempts', type: 'int', default: 0 })
  extraAttempts: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
