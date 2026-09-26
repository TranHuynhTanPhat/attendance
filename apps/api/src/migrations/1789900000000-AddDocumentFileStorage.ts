import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tài liệu tải lên Cloudinary: lưu mã băm SHA-256 (chống trùng), public_id và loại tài nguyên (để xoá asset).
 * Cả ba cột nullable — tài liệu cũ chỉ là liên kết ngoài nên không có file.
 */
export class AddDocumentFileStorage1789900000000 implements MigrationInterface {
  name = 'AddDocumentFileStorage1789900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "documents" ADD "file_hash" character varying(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" ADD "public_id" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" ADD "resource_type" character varying(10)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_file_hash" ON "documents" ("file_hash")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_documents_file_hash"`);
    await queryRunner.query(
      `ALTER TABLE "documents" DROP COLUMN "resource_type"`,
    );
    await queryRunner.query(`ALTER TABLE "documents" DROP COLUMN "public_id"`);
    await queryRunner.query(`ALTER TABLE "documents" DROP COLUMN "file_hash"`);
  }
}
