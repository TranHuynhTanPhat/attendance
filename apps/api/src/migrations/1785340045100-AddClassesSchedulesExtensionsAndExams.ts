import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * ⚠️ TRƯỚC KHI CHẠY TRÊN NEON PROD: `ALTER TABLE "schedules" ADD "mode" ... NOT NULL` (dòng dưới)
 * sẽ FAIL nếu bảng `schedules` trên Neon đã có sẵn dữ liệu, vì cột mới không có DEFAULT. Cần chạy
 * tay `ALTER TABLE schedules ADD COLUMN mode schedules_mode_enum` (nullable trước), backfill giá
 * trị cho từng buổi học hiện có (v.d. mặc định 'offline'), rồi mới `ALTER COLUMN mode SET NOT NULL`
 * — hoặc sửa file migration này thêm bước backfill trước khi chạy trên Neon. Local dev DB hiện
 * đang rỗng bảng `schedules` nên chạy thẳng không gặp vấn đề này.
 */
export class AddClassesSchedulesExtensionsAndExams1785340045100 implements MigrationInterface {
  name = 'AddClassesSchedulesExtensionsAndExams1785340045100';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "classes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying NOT NULL, "description" character varying, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_1f3940af28a76098f31004f03ca" UNIQUE ("name"), CONSTRAINT "PK_e207aa15404e9b2ce35910f9f7f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "exams" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "title" character varying NOT NULL, "description" character varying, "open_at" TIMESTAMP WITH TIME ZONE, "close_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "class_id" uuid, "created_by" uuid, CONSTRAINT "PK_b43159ee3efa440952794b4f53e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."exam_submissions_status_enum" AS ENUM('submitted', 'grading', 'graded')`,
    );
    await queryRunner.query(
      `CREATE TABLE "exam_submissions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "submitted_at" TIMESTAMP NOT NULL DEFAULT now(), "status" "public"."exam_submissions_status_enum" NOT NULL DEFAULT 'submitted', "auto_score" numeric(5,2) NOT NULL DEFAULT '0', "manual_score" numeric(5,2), "total_score" numeric(5,2), "graded_at" TIMESTAMP WITH TIME ZONE, "exam_id" uuid, "student_id" uuid, "graded_by" uuid, CONSTRAINT "PK_82ff55b68d50bfd2d0f993365dd" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."exam_questions_type_enum" AS ENUM('multiple_choice', 'essay')`,
    );
    await queryRunner.query(
      `CREATE TABLE "exam_questions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "type" "public"."exam_questions_type_enum" NOT NULL, "content" character varying NOT NULL, "points" numeric(5,2) NOT NULL, "order" integer NOT NULL, "exam_id" uuid, CONSTRAINT "PK_a214d47c7964cb6356f413dc73c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "exam_question_options" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "content" character varying NOT NULL, "is_correct" boolean NOT NULL DEFAULT false, "question_id" uuid, CONSTRAINT "PK_75487e72a759ce4d60da6afc3d5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "exam_answers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "essay_text" text, "is_correct" boolean, "score" numeric(5,2), "submission_id" uuid, "question_id" uuid, "selected_option_id" uuid, CONSTRAINT "PK_2ca06e23a36696bfff1c960beca" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "class_students" ("class_id" uuid NOT NULL, "user_id" uuid NOT NULL, CONSTRAINT "PK_ab30ce211bdd0a8648434d309d1" PRIMARY KEY ("class_id", "user_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_43e081daadb906f3dc41bb267d" ON "class_students" ("class_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3d581eb8ba14c6f493a2214d68" ON "class_students" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "exam_topics" ("exam_id" uuid NOT NULL, "topic_id" uuid NOT NULL, CONSTRAINT "PK_020b80760c0f956f801d4c28404" PRIMARY KEY ("exam_id", "topic_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_fd3d964b19bfceec3cf22fef60" ON "exam_topics" ("exam_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0542c5ccc081248b8b03be2dde" ON "exam_topics" ("topic_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."schedules_mode_enum" AS ENUM('online', 'offline')`,
    );
    await queryRunner.query(
      `ALTER TABLE "schedules" ADD "mode" "public"."schedules_mode_enum" NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "schedules" ADD "meeting_link" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "schedules" ADD "absent_swept_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(`ALTER TABLE "schedules" ADD "class_id" uuid`);
    await queryRunner.query(
      `ALTER TABLE "schedules" ADD CONSTRAINT "FK_96d9e884d615df87013aefbdf21" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "exams" ADD CONSTRAINT "FK_7fe60823f5f2c03867eafba8fa9" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "exams" ADD CONSTRAINT "FK_092c1188aefcf72f818482268e0" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_submissions" ADD CONSTRAINT "FK_293938ca834cf72d91473e4a5f4" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_submissions" ADD CONSTRAINT "FK_b52f57d3e67fddcdfe67ba9ec19" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_submissions" ADD CONSTRAINT "FK_a2fd3ad77358c4652f1aa653a41" FOREIGN KEY ("graded_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_questions" ADD CONSTRAINT "FK_7fa69d03d8ac4eb3f0e3ecf626e" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_question_options" ADD CONSTRAINT "FK_2c1ff8b12317be728933a4ad3b0" FOREIGN KEY ("question_id") REFERENCES "exam_questions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_answers" ADD CONSTRAINT "FK_725e7c818fb402332b00f057e0e" FOREIGN KEY ("submission_id") REFERENCES "exam_submissions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_answers" ADD CONSTRAINT "FK_9bbedfbcffb152304fd28c2b41a" FOREIGN KEY ("question_id") REFERENCES "exam_questions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_answers" ADD CONSTRAINT "FK_5c4f793984d203ca9029c84b3d4" FOREIGN KEY ("selected_option_id") REFERENCES "exam_question_options"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "class_students" ADD CONSTRAINT "FK_43e081daadb906f3dc41bb267dd" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "class_students" ADD CONSTRAINT "FK_3d581eb8ba14c6f493a2214d688" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_topics" ADD CONSTRAINT "FK_fd3d964b19bfceec3cf22fef603" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_topics" ADD CONSTRAINT "FK_0542c5ccc081248b8b03be2dde3" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "exam_topics" DROP CONSTRAINT "FK_0542c5ccc081248b8b03be2dde3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_topics" DROP CONSTRAINT "FK_fd3d964b19bfceec3cf22fef603"`,
    );
    await queryRunner.query(
      `ALTER TABLE "class_students" DROP CONSTRAINT "FK_3d581eb8ba14c6f493a2214d688"`,
    );
    await queryRunner.query(
      `ALTER TABLE "class_students" DROP CONSTRAINT "FK_43e081daadb906f3dc41bb267dd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_answers" DROP CONSTRAINT "FK_5c4f793984d203ca9029c84b3d4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_answers" DROP CONSTRAINT "FK_9bbedfbcffb152304fd28c2b41a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_answers" DROP CONSTRAINT "FK_725e7c818fb402332b00f057e0e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_question_options" DROP CONSTRAINT "FK_2c1ff8b12317be728933a4ad3b0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_questions" DROP CONSTRAINT "FK_7fa69d03d8ac4eb3f0e3ecf626e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_submissions" DROP CONSTRAINT "FK_a2fd3ad77358c4652f1aa653a41"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_submissions" DROP CONSTRAINT "FK_b52f57d3e67fddcdfe67ba9ec19"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exam_submissions" DROP CONSTRAINT "FK_293938ca834cf72d91473e4a5f4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exams" DROP CONSTRAINT "FK_092c1188aefcf72f818482268e0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "exams" DROP CONSTRAINT "FK_7fe60823f5f2c03867eafba8fa9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "schedules" DROP CONSTRAINT "FK_96d9e884d615df87013aefbdf21"`,
    );
    await queryRunner.query(`ALTER TABLE "schedules" DROP COLUMN "class_id"`);
    await queryRunner.query(
      `ALTER TABLE "schedules" DROP COLUMN "absent_swept_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "schedules" DROP COLUMN "meeting_link"`,
    );
    await queryRunner.query(`ALTER TABLE "schedules" DROP COLUMN "mode"`);
    await queryRunner.query(`DROP TYPE "public"."schedules_mode_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_0542c5ccc081248b8b03be2dde"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_fd3d964b19bfceec3cf22fef60"`,
    );
    await queryRunner.query(`DROP TABLE "exam_topics"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_3d581eb8ba14c6f493a2214d68"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_43e081daadb906f3dc41bb267d"`,
    );
    await queryRunner.query(`DROP TABLE "class_students"`);
    await queryRunner.query(`DROP TABLE "exam_answers"`);
    await queryRunner.query(`DROP TABLE "exam_question_options"`);
    await queryRunner.query(`DROP TABLE "exam_questions"`);
    await queryRunner.query(`DROP TYPE "public"."exam_questions_type_enum"`);
    await queryRunner.query(`DROP TABLE "exam_submissions"`);
    await queryRunner.query(
      `DROP TYPE "public"."exam_submissions_status_enum"`,
    );
    await queryRunner.query(`DROP TABLE "exams"`);
    await queryRunner.query(`DROP TABLE "classes"`);
  }
}
