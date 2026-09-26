import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { Exclude } from 'class-transformer';
import { User } from '../users/user.entity';

export enum DocumentType {
  SLIDE = 'slide',
  VIDEO = 'video',
  PDF = 'pdf',
  LINK = 'link',
  OTHER = 'other',
}

@Entity('documents')
export class Document {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ example: 'Slide Buổi 1 - JavaScript Cơ Bản' })
  @Column()
  title: string;

  @ApiProperty({
    example: 'Tài liệu slide tổng hợp buổi học đầu tiên',
    nullable: true,
  })
  @Column({ nullable: true })
  description: string;

  @ApiProperty({ example: 'https://drive.google.com/...' })
  @Column()
  url: string;

  @ApiProperty({ enum: DocumentType, example: DocumentType.SLIDE })
  @Column({ type: 'enum', enum: DocumentType, default: DocumentType.OTHER })
  type: DocumentType;

  @ApiProperty({ example: 'JavaScript', nullable: true })
  @Column({ nullable: true })
  topic: string;

  /** SHA-256 nội dung file (chỉ có với tài liệu tải lên) — dùng chống trùng. */
  @Exclude()
  @Index()
  @Column({ name: 'file_hash', type: 'varchar', length: 64, nullable: true })
  fileHash: string | null;

  @Exclude()
  @Column({ name: 'public_id', type: 'varchar', nullable: true })
  publicId: string | null;

  @Exclude()
  @Column({
    name: 'resource_type',
    type: 'varchar',
    length: 10,
    nullable: true,
  })
  resourceType: 'image' | 'video' | 'raw' | null;

  @ApiProperty({ type: () => User })
  @ManyToOne(() => User, { eager: true, onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
