import 'dotenv/config';
import { DataSource } from 'typeorm';
import { buildPostgresOptions } from './config/postgres-options';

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
  ...buildPostgresOptions((key) => process.env[key]),
  entities: [__dirname + '/../dist/**/*.entity.js'],
  migrations: [__dirname + '/../dist/migrations/*.js'],
});
