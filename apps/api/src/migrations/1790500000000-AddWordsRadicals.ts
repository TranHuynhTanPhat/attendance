import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bộ thủ của từ (`radicals`, mảng chuỗi — có trong bản soạn thật, ngoài schema HSK).
 * Tách thành migration riêng vì `CreateHskContentTables` đã chạy trên Neon trước khi có cột này.
 * `IF NOT EXISTS`: an toàn cả với DB đã lỡ chạy bản `CreateHskContentTables` từng bị sửa tại chỗ (có sẵn cột).
 */
export class AddWordsRadicals1790500000000 implements MigrationInterface {
  name = 'AddWordsRadicals1790500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "words" ADD COLUMN IF NOT EXISTS "radicals" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "words" DROP COLUMN IF EXISTS "radicals"`,
    );
  }
}
