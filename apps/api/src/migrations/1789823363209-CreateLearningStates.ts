import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Đồng bộ tiến độ học tiếng Trung giữa các thiết bị: mỗi người dùng một dòng JSONB có `version` (compare-and-swap).
 * Xoá người dùng thì xoá luôn tiến độ (ON DELETE CASCADE). Bảng mới nên mọi cột đã có DEFAULT tường minh.
 */

export class CreateLearningStates1789823363209 implements MigrationInterface {
  name = 'CreateLearningStates1789823363209';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "learning_states" ("user_id" uuid NOT NULL, "data" jsonb NOT NULL, "version" integer NOT NULL DEFAULT '1', "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_5b905aa5ab865360825206c1abc" PRIMARY KEY ("user_id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "learning_states" ADD CONSTRAINT "FK_5b905aa5ab865360825206c1abc" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "learning_states" DROP CONSTRAINT "FK_5b905aa5ab865360825206c1abc"`,
    );
    await queryRunner.query(`DROP TABLE "learning_states"`);
  }
}
