import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Lesson } from './lesson.entity';

export enum LessonAssetKind {
  PPTX = 'pptx',
  IMAGE = 'image',
  AUDIO = 'audio',
}

/**
 * File của bài trên Cloudinary. `ref` là vị trí ghi trong `lesson.json` (`blocks[dialogue].passages[0].audioUrl`,
 * `media.audio[0].url`… — xem `audio-target.ts`) với audio; null với pptx/ảnh.
 * Audio được ghép vào bài lúc đọc; media thì đã nằm sẵn trong `lessons.content`.
 */
@Entity('lesson_assets')
@Unique('UQ_lesson_assets_lesson_kind_ref', ['lessonId', 'kind', 'ref'])
export class LessonAsset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'lesson_id', type: 'varchar' })
  lessonId: string;

  @ManyToOne(() => Lesson, (lesson) => lesson.assets, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'lesson_id' })
  lesson: Lesson;

  @Column({ type: 'enum', enum: LessonAssetKind })
  kind: LessonAssetKind;

  @Column({ type: 'varchar', nullable: true })
  ref: string | null;

  @Column({ type: 'text' })
  url: string;

  @Index()
  @Column({ name: 'public_id', type: 'varchar', nullable: true })
  publicId: string | null;

  @Column({
    name: 'resource_type',
    type: 'varchar',
    length: 10,
    nullable: true,
  })
  resourceType: 'image' | 'video' | 'raw' | null;

  @Column({ name: 'file_hash', type: 'varchar', length: 64, nullable: true })
  fileHash: string | null;

  @Column({ type: 'int', default: 0 })
  bytes: number;

  @Column({ type: 'varchar', nullable: true })
  mime: string | null;

  @Column({ type: 'varchar', nullable: true })
  alt: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
