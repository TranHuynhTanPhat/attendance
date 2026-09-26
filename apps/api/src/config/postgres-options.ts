import type { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';

type EnvReader = (key: string) => string | undefined;

/**
 * Tuỳ chọn kết nối Postgres dùng chung cho `AppModule` và `data-source.ts` (CLI migration).
 *
 * - Có `DATABASE_URL` (Neon) → dùng chuỗi kết nối, bỏ qua các biến `DB_*`.
 * - Không có → rơi về `DB_HOST/DB_PORT/...` (Postgres local trong Docker).
 * - SSL bật khi production, hoặc khi URL yêu cầu (`sslmode=require`) — nhờ vậy `bun run dev`
 *   với Neon không còn lỗi "connection is insecure".
 */
export function buildPostgresOptions(
  env: EnvReader,
): Pick<
  PostgresConnectionOptions,
  | 'type'
  | 'url'
  | 'host'
  | 'port'
  | 'username'
  | 'password'
  | 'database'
  | 'ssl'
> {
  const url = env('DATABASE_URL');
  const needsSsl =
    env('NODE_ENV') === 'production' ||
    (url !== undefined && /sslmode=(require|verify-ca|verify-full)/.test(url));
  const ssl = needsSsl ? { rejectUnauthorized: false } : false;

  if (url) return { type: 'postgres', url, ssl };

  return {
    type: 'postgres',
    host: env('DB_HOST') ?? 'localhost',
    port: env('DB_PORT') ? Number(env('DB_PORT')) : 5432,
    username: env('DB_USERNAME') ?? 'postgres',
    password: env('DB_PASSWORD') ?? 'postgres',
    database: env('DB_DATABASE') ?? 'attendance_db',
    ssl,
  };
}
