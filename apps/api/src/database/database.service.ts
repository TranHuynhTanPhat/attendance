import { neon } from '@neondatabase/serverless';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Truy vấn SQL thô qua driver HTTP của Neon (không qua TypeORM): `await db.sql\`SELECT ...\``.
 * Chỉ dùng khi cần; nghiệp vụ chính vẫn đi qua TypeORM + migration.
 *
 * Khởi tạo lười: máy dev dùng Postgres local (không có `DATABASE_URL`) vẫn khởi động bình thường,
 * chỉ báo lỗi khi thật sự có code gọi `sql`.
 */
@Injectable()
export class DatabaseService {
  private client?: ReturnType<typeof neon>;

  constructor(private readonly configService: ConfigService) {}

  get sql(): ReturnType<typeof neon> {
    if (!this.client) {
      const databaseUrl = this.configService.get<string>('DATABASE_URL');
      if (!databaseUrl) {
        throw new Error('Thiếu biến môi trường DATABASE_URL');
      }
      this.client = neon(databaseUrl);
    }
    return this.client;
  }
}
