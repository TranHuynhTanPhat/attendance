import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bảng "users" trên Neon prod thiếu DEFAULT cho nhiều cột dù entity đã khai báo
 * (role: default STUDENT, created_at/updated_at: @CreateDateColumn/@UpdateDateColumn
 * lẽ ra phải có DEFAULT now()). INSERT không truyền các cột này (VD /auth/register)
 * gửi literal SQL DEFAULT, Postgres không có gì để dùng nên báo NOT NULL violation
 * (23502) — gặp lần lượt với "role" rồi "created_at" khi test đăng ký trên prod.
 * Local trước đây dùng synchronize: true nên có DEFAULT sẵn, Neon thì không rõ vì
 * sao lệch — vá lại cho khớp entity, không cần backfill vì NOT NULL đã luôn được
 * thoả (không có đường nào từng insert được các cột này NULL).
 */
export class FixUsersRoleDefault1785340900000 implements MigrationInterface {
  name = 'FixUsersRoleDefault1785340900000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'student'`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "created_at" SET DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "updated_at" SET DEFAULT now()`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "updated_at" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "created_at" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT`,
    );
  }
}
