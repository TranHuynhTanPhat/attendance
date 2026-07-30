import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * users.role trên Neon prod thiếu DEFAULT (dù entity khai báo default: STUDENT) —
 * INSERT không truyền role (VD /auth/register) gửi literal SQL DEFAULT, Postgres
 * không có gì để dùng nên báo NOT NULL violation (23502). Local trước đây dùng
 * synchronize: true nên có DEFAULT sẵn, Neon thì không rõ vì sao lệch — vá lại
 * cho khớp entity, không cần backfill vì NOT NULL đã luôn được thoả (không có
 * đường nào từng insert được role NULL).
 */
export class FixUsersRoleDefault1785340900000 implements MigrationInterface {
  name = 'FixUsersRoleDefault1785340900000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'student'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT`,
    );
  }
}
