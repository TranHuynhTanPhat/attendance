import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Đợt 2 — nhiều lượt làm bài kiểm tra:
 *  - `exams.max_attempts` (mặc định 1 = hành vi cũ) và `exam_submissions.attempt_number`;
 *  - `exam_attempt_grants`: lượt admin cấp thêm cho từng học sinh ("mở lại" đề);
 *  - `points.exam_id`: điểm sinh ra từ đề nào, để chính sách "lượt cao nhất" cập nhật ĐÚNG dòng điểm thay vì
 *    ghi thêm dòng mới mỗi lượt. `ON DELETE SET NULL` — xoá đề không được xoá điểm đã ghi.
 *
 * Bản nộp cũ KHÔNG bị xoá: nếu một (đề, học sinh) đã có nhiều bản nộp (do cuộc đua trước khi có khoá) thì đánh số
 * lại 1, 2, 3… theo `submitted_at` trước khi thêm UNIQUE (đề, học sinh, lượt).
 *
 * Backfill `points.exam_id` là "cố gắng hết sức": khớp user + topic của đề + ghi chú "Điểm bài kiểm tra: <tiêu đề>"
 * + thời điểm tạo cách lúc nộp/chấm ≤ 60 giây. Dòng không khớp giữ NULL (chỉ khiến một lượt làm lại sau này thêm
 * dòng điểm mới thay vì cập nhật dòng cũ).
 *
 * Phần còn lại do `migration:generate` sinh — tên ràng buộc khớp đúng những gì TypeORM mong đợi.
 */
export class AddExamAttemptsAndPointExam1789818500515 implements MigrationInterface {
  name = 'AddExamAttemptsAndPointExam1789818500515';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "exam_attempt_grants" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "extra_attempts" integer NOT NULL DEFAULT '0', "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "exam_id" uuid, "student_id" uuid, CONSTRAINT "UQ_exam_attempt_grants_exam_student" UNIQUE ("exam_id", "student_id"), CONSTRAINT "PK_e299742f2cdb2c5c510fa8681ef" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "exams" ADD "max_attempts" integer NOT NULL DEFAULT '1'`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_submissions" ADD "attempt_number" integer NOT NULL DEFAULT '1'`,
    );
    await queryRunner.query(`ALTER TABLE "points" ADD "exam_id" uuid`);

    // Đánh số lại các bản nộp trùng (đề, học sinh) TRƯỚC khi thêm UNIQUE.
    await queryRunner.query(
      `UPDATE "exam_submissions" s SET "attempt_number" = r.rn
       FROM (
         SELECT "id", row_number() OVER (
           PARTITION BY "exam_id", "student_id" ORDER BY "submitted_at", "id"
         ) AS rn
         FROM "exam_submissions"
       ) r
       WHERE r."id" = s."id"`,
    );

    await queryRunner.query(
      `ALTER TABLE "exam_submissions" ADD CONSTRAINT "UQ_exam_submissions_exam_student_attempt" UNIQUE ("exam_id", "student_id", "attempt_number")`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_attempt_grants" ADD CONSTRAINT "FK_e51584cc331b2acdc9f63095521" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_attempt_grants" ADD CONSTRAINT "FK_6840f1a3b69c51259055af4ddba" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "points" ADD CONSTRAINT "FK_39b31f92e1d7ef59ef0c22248b8" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );

    // Backfill best-effort cho các dòng điểm đã sinh từ bài kiểm tra.
    await queryRunner.query(
      `UPDATE "points" p SET "exam_id" = m."exam_id"
       FROM (
         SELECT DISTINCT ON (p2."id") p2."id" AS point_id, e."id" AS exam_id
         FROM "points" p2
         JOIN "exam_topics" et ON et."topic_id" = p2."topic_id"
         JOIN "exams" e ON e."id" = et."exam_id"
         JOIN "exam_submissions" s ON s."exam_id" = e."id" AND s."student_id" = p2."user_id"
         WHERE p2."exam_id" IS NULL
           AND p2."note" = 'Điểm bài kiểm tra: ' || e."title"
           AND abs(extract(epoch FROM (
                 p2."created_at" - COALESCE(s."graded_at"::timestamp, s."submitted_at")
               ))) <= 60
         ORDER BY p2."id", abs(extract(epoch FROM (
                 p2."created_at" - COALESCE(s."graded_at"::timestamp, s."submitted_at")
               )))
       ) m
       WHERE p."id" = m.point_id`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "points" DROP CONSTRAINT "FK_39b31f92e1d7ef59ef0c22248b8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_attempt_grants" DROP CONSTRAINT "FK_6840f1a3b69c51259055af4ddba"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_attempt_grants" DROP CONSTRAINT "FK_e51584cc331b2acdc9f63095521"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_submissions" DROP CONSTRAINT "UQ_exam_submissions_exam_student_attempt"`,
    );
    await queryRunner.query(`ALTER TABLE "points" DROP COLUMN "exam_id"`);
    await queryRunner.query(
      `ALTER TABLE "exam_submissions" DROP COLUMN "attempt_number"`,
    );
    await queryRunner.query(`ALTER TABLE "exams" DROP COLUMN "max_attempts"`);
    await queryRunner.query(`DROP TABLE "exam_attempt_grants"`);
  }
}
