import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateHskContentTables1790410779435 implements MigrationInterface {
  name = 'CreateHskContentTables1790410779435';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "words" ("id" character varying NOT NULL, "hanzi" character varying NOT NULL, "pinyin" character varying NOT NULL, "band" integer NOT NULL, "part_of_speech" character varying, "meaning" jsonb NOT NULL, "example" jsonb, "audio_url" text, "audio_public_id" character varying, "audio_resource_type" character varying(10), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_feaf97accb69a7f355fa6f58a3d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1c04c0b3849d27b6c410b041c7" ON "words" ("band") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."lesson_assets_kind_enum" AS ENUM('pptx', 'image', 'audio')`,
    );
    await queryRunner.query(
      `CREATE TABLE "lesson_assets" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "lesson_id" character varying NOT NULL, "kind" "public"."lesson_assets_kind_enum" NOT NULL, "ref" character varying, "url" text NOT NULL, "public_id" character varying, "resource_type" character varying(10), "file_hash" character varying(64), "bytes" integer NOT NULL DEFAULT '0', "mime" character varying, "alt" character varying, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_lesson_assets_lesson_kind_ref" UNIQUE ("lesson_id", "kind", "ref"), CONSTRAINT "PK_94242781f92aed08c1d690f380a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_aa86b23f8380a272840d9cda12" ON "lesson_assets" ("public_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."lessons_status_enum" AS ENUM('draft', 'published')`,
    );
    await queryRunner.query(
      `CREATE TABLE "lessons" ("id" character varying NOT NULL, "band" integer NOT NULL, "order" integer NOT NULL, "title" jsonb NOT NULL, "summary" jsonb NOT NULL, "content" jsonb NOT NULL, "schema_version" integer NOT NULL DEFAULT '1', "status" "public"."lessons_status_enum" NOT NULL DEFAULT 'draft', "word_count" integer NOT NULL DEFAULT '0', "block_types" text array NOT NULL DEFAULT '{}', "est_minutes" integer NOT NULL DEFAULT '0', "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "created_by" uuid, CONSTRAINT "UQ_lessons_band_order" UNIQUE ("band", "order"), CONSTRAINT "PK_9b9a8d455cac672d262d7275730" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "lesson_assets" ADD CONSTRAINT "FK_4d984af4e60f307a216b710f7c2" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "lessons" ADD CONSTRAINT "FK_b96adc7c3e06624edae3e0a01ae" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "lessons" DROP CONSTRAINT "FK_b96adc7c3e06624edae3e0a01ae"`,
    );
    await queryRunner.query(
      `ALTER TABLE "lesson_assets" DROP CONSTRAINT "FK_4d984af4e60f307a216b710f7c2"`,
    );
    await queryRunner.query(`DROP TABLE "lessons"`);
    await queryRunner.query(`DROP TYPE "public"."lessons_status_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_aa86b23f8380a272840d9cda12"`,
    );
    await queryRunner.query(`DROP TABLE "lesson_assets"`);
    await queryRunner.query(`DROP TYPE "public"."lesson_assets_kind_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_1c04c0b3849d27b6c410b041c7"`,
    );
    await queryRunner.query(`DROP TABLE "words"`);
  }
}
