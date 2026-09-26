import {
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { Class } from '../classes/class.entity';
import { User } from '../users/user.entity';
import { Lesson } from './lesson.entity';

/**
 * Một bài học đã được MỞ cho một lớp: học sinh của lớp đó mới thấy bài trong mục lục/`GET
 * .../lessons/:id` (xem `LessonsService.index`/`getLesson`). Admin không bị lọc — luôn thấy mọi bài
 * `published`. Xoá bài hoặc xoá lớp thì dòng mở tương ứng biến mất theo (`CASCADE`).
 */
@Entity('lesson_openings')
@Unique('UQ_lesson_openings_lesson_class', ['lesson', 'class'])
export class LessonOpening {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Lesson, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'lesson_id' })
  lesson: Lesson;

  @ApiProperty({ type: () => Class })
  @ManyToOne(() => Class, { eager: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'class_id' })
  class: Class;

  /** Admin đã mở bài này cho lớp; null nếu tài khoản đó đã bị xoá. */
  @ApiProperty({ type: () => User, nullable: true })
  @ManyToOne(() => User, { eager: true, onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'opened_by' })
  openedBy: User | null;

  @ApiProperty()
  @CreateDateColumn({ name: 'opened_at' })
  openedAt: Date;
}
