import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import type {
  HskVersion,
  Lesson as LessonJson,
  Localized,
} from '@attendx/shared-types';
import { User } from '../users/user.entity';
import { LessonAsset } from './lesson-asset.entity';

export enum LessonStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
}

/**
 * Một bài học HSK. `content` là NGUYÊN `lesson.json` (đã điền `media` sau khi upload) — các cột phẳng chỉ để
 * truy vấn/lập mục lục. Học sinh chỉ thấy bài `published`.
 */
@Entity('lessons')
@Check('CHK_lessons_version', `"version" IN ('3.0', '2.0')`)
@Unique('UQ_lessons_version_band_order', ['version', 'band', 'order'])
export class Lesson {
  @PrimaryColumn({ type: 'varchar' })
  id: string;

  /** Phiên bản chuẩn HSK (`3.0` | `2.0`); (version, band, order) là duy nhất. */
  @Column({ type: 'varchar', length: 8, default: '3.0' })
  version: HskVersion;

  @Column({ type: 'int' })
  band: number;

  @Column({ name: 'order', type: 'int' })
  order: number;

  @Column({ type: 'jsonb' })
  title: Localized;

  @Column({ type: 'jsonb' })
  summary: Localized;

  @Column({ type: 'jsonb' })
  content: LessonJson;

  @Column({ name: 'schema_version', type: 'int', default: 1 })
  schemaVersion: number;

  @Column({ type: 'enum', enum: LessonStatus, default: LessonStatus.DRAFT })
  status: LessonStatus;

  @Column({ name: 'word_count', type: 'int', default: 0 })
  wordCount: number;

  @Column({
    name: 'block_types',
    type: 'text',
    array: true,
    default: () => "'{}'",
  })
  blockTypes: string[];

  @Column({ name: 'est_minutes', type: 'int', default: 0 })
  estMinutes: number;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'created_by' })
  createdBy: User | null;

  @OneToMany(() => LessonAsset, (asset) => asset.lesson)
  assets: LessonAsset[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
