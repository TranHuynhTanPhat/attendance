import 'dotenv/config';
import { DataSource } from 'typeorm';

/**
 * DataSource dùng riêng cho TypeORM CLI (migration:generate/run/revert).
 *
 * Trỏ vào `dist/` (đã build) thay vì `src/*.ts` vì một số entity dùng import tuyệt đối kiểu
 * `src/users/user.entity` (quy ước cũ, xem apps/api/.claude/CLAUDE.md § quy ước code) — `tsc`
 * (dùng bởi `nest build`) tự viết lại thành require tương đối khi emit ra `dist/`, nhưng
 * `ts-node` (chạy trực tiếp CLI trên `.ts`) thì không, vì tsconfig.json không khai báo `paths`.
 * Vì vậy: luôn `bun run build` trước khi chạy bất kỳ lệnh `migration:*` nào.
 */
export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: process.env.DB_DATABASE ?? 'attendance_db',
  entities: [__dirname + '/../dist/**/*.entity.js'],
  migrations: [__dirname + '/../dist/migrations/*.js'],
  ssl:
    process.env.NODE_ENV === 'production'
      ? { rejectUnauthorized: false }
      : false,
});
