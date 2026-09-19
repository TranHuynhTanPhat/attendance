import {
  BadRequestException,
  ConflictException,
  Injectable,
  PayloadTooLargeException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LearningState } from './learning-state.entity';

/** Định dạng tệp sao lưu của frontend (`LearnerBackupService`) — server chỉ kiểm tra "hình" tối thiểu. */
export const LEARNING_FORMAT = 'attendx-learning-backup';
/** Trần kích thước một bản tiến độ (byte). Bộ thẻ vài nghìn từ vẫn còn xa mức này. */
export const MAX_STATE_BYTES = 1_000_000;

export interface LearningStateView {
  /** null nếu người dùng chưa từng đồng bộ. */
  data: Record<string, unknown> | null;
  /** 0 khi chưa có gì; tăng 1 mỗi lần ghi thành công. */
  version: number;
  updatedAt: Date | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

@Injectable()
export class LearningService {
  constructor(
    @InjectRepository(LearningState)
    private readonly repository: Repository<LearningState>,
  ) {}

  async get(userId: string): Promise<LearningStateView> {
    const row = await this.repository.findOne({ where: { userId } });
    return row
      ? { data: row.data, version: row.version, updatedAt: row.updatedAt }
      : { data: null, version: 0, updatedAt: null };
  }

  /**
   * Ghi tiến độ theo kiểu compare-and-swap: chỉ thành công nếu `baseVersion` đúng bằng phiên bản đang lưu, ngược lại
   * 409 kèm bản hiện tại (`current`) để máy khách gộp rồi thử lại NGAY, không cần gọi thêm GET. Hai máy ghi cùng lúc
   * thì đúng một máy thắng — máy kia thấy 409 và gộp, nên không ai ghi đè mất dữ liệu của máy kia.
   */
  async put(
    userId: string,
    baseVersion: number,
    data: Record<string, unknown>,
  ): Promise<{ version: number; updatedAt: Date }> {
    this.assertValid(data);
    const json = JSON.stringify(data);

    const rows: { version: number; updated_at: Date }[] =
      baseVersion === 0
        ? await this.repository.query(
            `INSERT INTO "learning_states" ("user_id", "data", "version")
             VALUES ($1, $2::jsonb, 1)
             ON CONFLICT ("user_id") DO NOTHING
             RETURNING "version", "updated_at"`,
            [userId, json],
          )
        : await this.repository.query(
            `UPDATE "learning_states"
             SET "data" = $2::jsonb, "version" = "version" + 1, "updated_at" = now()
             WHERE "user_id" = $1 AND "version" = $3
             RETURNING "version", "updated_at"`,
            [userId, json, baseVersion],
          );

    const result = this.firstRow(rows);
    if (!result) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        message:
          'Tiến độ trên máy chủ đã thay đổi từ một thiết bị khác — hãy gộp rồi đồng bộ lại',
        current: await this.get(userId),
      });
    }
    return { version: result.version, updatedAt: result.updated_at };
  }

  /** TypeORM trả UPDATE ... RETURNING dạng `[rows, affected]`, còn INSERT ... RETURNING dạng `rows`. */
  private firstRow(
    raw: unknown,
  ): { version: number; updated_at: Date } | undefined {
    type Row = { version: number; updated_at: Date };
    if (Array.isArray(raw) && Array.isArray(raw[0])) {
      return (raw[0] as Row[])[0];
    }
    return (raw as Row[])[0];
  }

  private assertValid(data: Record<string, unknown>): void {
    if (data['format'] !== LEARNING_FORMAT) {
      throw new BadRequestException(
        'Không phải dữ liệu tiến độ học của ứng dụng',
      );
    }
    if (typeof data['version'] !== 'number') {
      throw new BadRequestException('Thiếu phiên bản định dạng dữ liệu');
    }
    const inner = data['data'];
    if (
      !isRecord(inner) ||
      !isRecord(inner['settings']) ||
      !isRecord(inner['progress']) ||
      !isRecord(inner['srs'])
    ) {
      throw new BadRequestException(
        'Thiếu một trong các phần settings / progress / srs',
      );
    }
    if (Buffer.byteLength(JSON.stringify(data)) > MAX_STATE_BYTES) {
      throw new PayloadTooLargeException(
        'Dữ liệu tiến độ quá lớn (tối đa 1 MB)',
      );
    }
  }
}
