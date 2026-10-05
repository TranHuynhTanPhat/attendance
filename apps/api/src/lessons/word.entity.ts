import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { HskVersion, Localized, WordExample } from '@attendx/shared-types';

/** Từ vựng HSK (theo `hsk-word.schema.json`). `id` là khoá nghiệp vụ `w-…` do người soạn đặt, ổn định giữa các bài. */
@Entity('words')
@Check('CHK_words_version', `"version" IN ('3.0', '2.0')`)
export class Word {
  @PrimaryColumn({ type: 'varchar' })
  id: string;

  @Column({ type: 'varchar' })
  hanzi: string;

  @Column({ type: 'varchar' })
  pinyin: string;

  /** Phiên bản chuẩn HSK mà `band` thuộc về. Id từ là khoá toàn cục nên một id chỉ thuộc một phiên bản. */
  @Column({ type: 'varchar', length: 8, default: '3.0' })
  version: HskVersion;

  /** Band từ vựng được giới thiệu lần đầu. */
  @Index()
  @Column({ type: 'int' })
  band: number;

  @Column({ name: 'part_of_speech', type: 'varchar', nullable: true })
  partOfSpeech: string | null;

  @Column({ type: 'jsonb' })
  meaning: Localized;

  @Column({ type: 'jsonb', nullable: true })
  example: WordExample | null;

  /** Bộ thủ (mảng chuỗi) — trường ngoài schema HSK nhưng có trong bản soạn thật. */
  @Column({ type: 'jsonb', nullable: true })
  radicals: string[] | null;

  @Column({ name: 'audio_url', type: 'text', nullable: true })
  audioUrl: string | null;

  /** Để xoá được asset trên Cloudinary; null khi `audio_url` là link ngoài. */
  @Column({ name: 'audio_public_id', type: 'varchar', nullable: true })
  audioPublicId: string | null;

  @Column({
    name: 'audio_resource_type',
    type: 'varchar',
    length: 10,
    nullable: true,
  })
  audioResourceType: 'image' | 'video' | 'raw' | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
