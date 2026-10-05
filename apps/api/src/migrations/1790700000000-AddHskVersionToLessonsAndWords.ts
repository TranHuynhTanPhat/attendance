import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phiên bản chuẩn HSK (`3.0` | `2.0`) cho bài và từ vựng. Toàn bộ dữ liệu hiện có là HSK 3.0 nên cột mới có
 * DEFAULT '3.0' và tự backfill (không cần UPDATE). `lessons.content` (jsonb) không bị sửa: bài cũ không có
 * `version` ở JSON vẫn được hiểu là 3.0.
 *
 * Ràng buộc duy nhất của bài đổi từ (band, order) sang (version, band, order) để HSK 2.0 và 3.0 cùng có "band 1,
 * bài 1". Id bài 3.0 giữ nguyên (`hsk1-l01`) nên tiến độ/SRS/mở bài cho lớp đã có không bị ảnh hưởng.
 * Có CHECK giữ giá trị `version` hợp lệ (cột là varchar thay vì enum để thêm phiên bản sau không cần ALTER TYPE).
 * `down` xoá mọi bài không phải 3.0 (kéo theo `lesson_assets`/`lesson_openings` của chúng qua CASCADE) vì
 * (band, order) có thể trùng giữa hai phiên bản — không thể dựng lại ràng buộc cũ nếu giữ lại; từ vựng 2.0 còn lại
 * nhưng mất nhãn phiên bản.
 */
export class AddHskVersionToLessonsAndWords1790700000000 implements MigrationInterface {
  name = 'AddHskVersionToLessonsAndWords1790700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "lessons" ADD "version" character varying(8) NOT NULL DEFAULT '3.0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "lessons" ADD CONSTRAINT "CHK_lessons_version" CHECK ("version" IN ('3.0', '2.0'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "lessons" DROP CONSTRAINT "UQ_lessons_band_order"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lessons" ADD CONSTRAINT "UQ_lessons_version_band_order" UNIQUE ("version", "band", "order")`,
    );
    await queryRunner.query(
      `ALTER TABLE "words" ADD "version" character varying(8) NOT NULL DEFAULT '3.0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "words" ADD CONSTRAINT "CHK_words_version" CHECK ("version" IN ('3.0', '2.0'))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "words" DROP CONSTRAINT "CHK_words_version"`,
    );
    await queryRunner.query(`ALTER TABLE "words" DROP COLUMN "version"`);
    await queryRunner.query(`DELETE FROM "lessons" WHERE "version" <> '3.0'`);
    await queryRunner.query(
      `ALTER TABLE "lessons" DROP CONSTRAINT "UQ_lessons_version_band_order"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lessons" ADD CONSTRAINT "UQ_lessons_band_order" UNIQUE ("band", "order")`,
    );
    await queryRunner.query(
      `ALTER TABLE "lessons" DROP CONSTRAINT "CHK_lessons_version"`,
    );
    await queryRunner.query(`ALTER TABLE "lessons" DROP COLUMN "version"`);
  }
}
