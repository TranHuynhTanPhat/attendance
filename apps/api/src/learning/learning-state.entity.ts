import {
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../users/user.entity';

/**
 * Tiến độ học tiếng Trung của MỘT học sinh, lưu nguyên khối JSON (cài đặt học + tiến độ + bộ thẻ ôn tập) để dùng trên
 * nhiều thiết bị. Server chỉ là kho có phiên bản: mọi logic gộp dữ liệu nằm ở frontend. `version` tăng 1 mỗi lần ghi
 * và là khoá của cơ chế compare-and-swap ở `LearningService.put`.
 */
@Entity('learning_states')
export class LearningState {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'jsonb' })
  data: Record<string, unknown>;

  @Column({ type: 'int', default: 1 })
  version: number;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
