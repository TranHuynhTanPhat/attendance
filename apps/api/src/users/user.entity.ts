import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Exclude } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export enum UserRole {
  ADMIN = 'admin',
  STUDENT = 'student',
}

@Entity('users')
export class User {
  @ApiProperty({ example: 1 })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ example: 'Nguyen Van A' })
  @Column({ name: 'full_name' })
  fullName: string;

  @ApiProperty({ example: 'student@example.com' })
  @Column({ unique: true })
  email: string;

  @ApiProperty({ example: '0123456789' })
  @Column({ type: 'varchar', unique: true, nullable: true })
  phone: string | null;

  @Exclude()
  @Column()
  password: string;

  @ApiProperty({ enum: UserRole, example: UserRole.STUDENT })
  @Column({ type: 'enum', enum: UserRole, default: UserRole.STUDENT })
  role: UserRole;

  @Exclude()
  @Column({
    name: 'reset_password_token_hash',
    type: 'varchar',
    nullable: true,
  })
  resetPasswordTokenHash: string | null;

  @Exclude()
  @Column({
    name: 'reset_password_expires_at',
    type: 'timestamptz',
    nullable: true,
  })
  resetPasswordExpiresAt: Date | null;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
