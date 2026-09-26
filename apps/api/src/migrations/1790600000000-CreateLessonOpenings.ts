import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bảng `lesson_openings`: một dòng = một LỚP đã được mở một BÀI HỌC cụ thể (tính năng "mở bài học
 * cho lớp" — admin thực hiện, xem `LessonsService.openForClass`/`closeForClass`). Học sinh chỉ thấy
 * bài đã đăng NẾU nó được mở cho (một trong) các lớp mình thuộc; admin không bị lọc.
 *
 * DDL đối chiếu từ `synchronize: true` chạy thử trên Postgres tạm (không sửa migration đã chạy —
 * bảng này CHƯA tồn tại ở bất kỳ môi trường nào, kể cả Neon, nên an toàn tạo mới).
 */
export class CreateLessonOpenings1790600000000 implements MigrationInterface {
  name = 'CreateLessonOpenings1790600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "lesson_openings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "opened_at" TIMESTAMP NOT NULL DEFAULT now(), "lesson_id" character varying, "class_id" uuid, "opened_by" uuid, CONSTRAINT "UQ_lesson_openings_lesson_class" UNIQUE ("lesson_id", "class_id"), CONSTRAINT "PK_8713f2aae48a0830d8df912c084" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "lesson_openings" ADD CONSTRAINT "FK_d996e07f300a2bdf2999b6bd36f" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lesson_openings" ADD CONSTRAINT "FK_d19d177e44745b87cc91e86fe5e" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lesson_openings" ADD CONSTRAINT "FK_ab8f9d50a49a7f7fa59a499edab" FOREIGN KEY ("opened_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "lesson_openings" DROP CONSTRAINT "FK_ab8f9d50a49a7f7fa59a499edab"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lesson_openings" DROP CONSTRAINT "FK_d19d177e44745b87cc91e86fe5e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lesson_openings" DROP CONSTRAINT "FK_d996e07f300a2bdf2999b6bd36f"`,
    );
    await queryRunner.query(`DROP TABLE "lesson_openings"`);
  }
}
