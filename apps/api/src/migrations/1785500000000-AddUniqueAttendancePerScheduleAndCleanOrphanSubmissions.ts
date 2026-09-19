import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Hai việc dọn dẹp toàn vẹn dữ liệu (Phase A):
 *
 * 1. `attendances(user_id, schedule_id)` chưa có UNIQUE: chống trùng chỉ ở service nên `checkIn` đồng thời (hoặc
 *    trùng với cron quét vắng mặt) có thể ghi hai bản ghi. Dọn bản trùng (GIỮ dòng sớm nhất theo
 *    `created_at, id`) rồi thêm ràng buộc. `schedule_id` NULL (buổi học đã bị xoá) không bị coi là trùng.
 *
 * 2. `ExamsService.submit()` cũ ghi bản nộp TRƯỚC khi kiểm tra câu trả lời và không có transaction: bài làm sai
 *    ném 400 nhưng để lại một `exam_submissions` ở trạng thái `submitted` KHÔNG có câu trả lời nào, khiến học
 *    sinh bị 409 "đã nộp" mãi mãi. Bản nộp hợp lệ luôn có ≥ 1 câu trả lời và chuyển sang `grading`/`graded` ngay
 *    trong cùng request, nên `submitted` + không có câu trả lời chính là bản mồ côi — xoá an toàn.
 *
 * ⚠️ Migration tự chạy khi API khởi động (`migrationsRun: true`). Trước khi deploy lên Neon nên chạy thử các câu
 * SELECT bên dưới để biết sẽ xoá bao nhiêu dòng:
 *   SELECT user_id, schedule_id, count(*) FROM attendances WHERE schedule_id IS NOT NULL
 *     GROUP BY 1, 2 HAVING count(*) > 1;
 *   SELECT count(*) FROM exam_submissions s WHERE s.status = 'submitted'
 *     AND NOT EXISTS (SELECT 1 FROM exam_answers a WHERE a.submission_id = s.id);
 *
 * `down` chỉ gỡ ràng buộc — dòng đã xoá không khôi phục được.
 */
export class AddUniqueAttendancePerScheduleAndCleanOrphanSubmissions1785500000000 implements MigrationInterface {
  name = 'AddUniqueAttendancePerScheduleAndCleanOrphanSubmissions1785500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const dupGroups = (await queryRunner.query(
      `SELECT count(*)::int AS n FROM (
         SELECT 1 FROM "attendances" WHERE "schedule_id" IS NOT NULL
         GROUP BY "user_id", "schedule_id" HAVING count(*) > 1
       ) t`,
    )) as { n: number }[];
    if (dupGroups[0].n > 0) {
      console.log(
        `[migration] Dọn ${dupGroups[0].n} nhóm điểm danh trùng (giữ bản sớm nhất)`,
      );
    }
    await queryRunner.query(
      `DELETE FROM "attendances" a USING "attendances" b
       WHERE a."schedule_id" IS NOT NULL
         AND a."user_id" = b."user_id" AND a."schedule_id" = b."schedule_id"
         AND (a."created_at", a."id") > (b."created_at", b."id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendances"
         ADD CONSTRAINT "UQ_attendances_user_schedule" UNIQUE ("user_id", "schedule_id")`,
    );

    await queryRunner.query(
      `DELETE FROM "exam_submissions" s
       WHERE s."status" = 'submitted'
         AND NOT EXISTS (SELECT 1 FROM "exam_answers" a WHERE a."submission_id" = s."id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "attendances" DROP CONSTRAINT "UQ_attendances_user_schedule"`,
    );
  }
}
