import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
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
