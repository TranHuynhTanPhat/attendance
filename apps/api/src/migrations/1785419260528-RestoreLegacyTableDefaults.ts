import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Các bảng "đời đầu" (users, attendances, topics, points, schedules, documents — tạo bằng
 * `synchronize: true` trước khi có migration) trên Neon prod bị **mất DEFAULT** ở nhiều cột dù
 * entity có khai báo. Insert không truyền các cột này (VD `/auth/register`) sẽ gửi literal SQL
 * `DEFAULT`, Postgres không có gì để thay nên báo NOT NULL violation (23502).
 *
 * Đã gặp lần lượt `users.role` rồi `users.created_at` — sửa từng cột một là kiểu chữa cháy, nên
 * migration này quét **toàn bộ** default mà entity khai báo trên các bảng đời đầu, vá một lần.
 * (`users.role` đã được vá ở migration 1785340900000, không lặp lại ở đây.)
 *
 * Bảng sinh ra từ migration 1785340045100 (classes/exams/...) không nằm trong danh sách vì
 * `CREATE TABLE` của chúng đã ghi DEFAULT tường minh.
 *
 * `ALTER COLUMN ... SET DEFAULT` là idempotent và không viết lại dữ liệu (chỉ đổi catalog), nên
 * an toàn cả khi cột đã có sẵn DEFAULT đúng (trường hợp Postgres local).
 */
export class RestoreLegacyTableDefaults1785419260528 implements MigrationInterface {
  name = 'RestoreLegacyTableDefaults1785419260528';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // @CreateDateColumn / @UpdateDateColumn → DEFAULT now()
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "created_at" SET DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "updated_at" SET DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendances" ALTER COLUMN "created_at" SET DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "topics" ALTER COLUMN "created_at" SET DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "topics" ALTER COLUMN "updated_at" SET DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "points" ALTER COLUMN "created_at" SET DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "schedules" ALTER COLUMN "created_at" SET DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "schedules" ALTER COLUMN "updated_at" SET DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" ALTER COLUMN "created_at" SET DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" ALTER COLUMN "updated_at" SET DEFAULT now()`,
    );

    // @Column({ enum, default }) → DEFAULT giá trị enum
    await queryRunner.query(
      `ALTER TABLE "attendances" ALTER COLUMN "status" SET DEFAULT 'present'`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" ALTER COLUMN "type" SET DEFAULT 'other'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "documents" ALTER COLUMN "type" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendances" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" ALTER COLUMN "updated_at" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" ALTER COLUMN "created_at" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "schedules" ALTER COLUMN "updated_at" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "schedules" ALTER COLUMN "created_at" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "points" ALTER COLUMN "created_at" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "topics" ALTER COLUMN "updated_at" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "topics" ALTER COLUMN "created_at" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendances" ALTER COLUMN "created_at" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "updated_at" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "created_at" DROP DEFAULT`,
    );
  }
}
