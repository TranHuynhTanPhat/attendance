import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * CATCH-UP MIGRATION — bắt buộc đọc kỹ trước khi chạy trên Neon prod.
 *
 * Local dev DB đã có sẵn 2 thay đổi này từ trước (qua `synchronize: true`), nhưng Neon prod
 * (https://attendance-api-mauve.vercel.app) thì chưa — xem nợ kỹ thuật #4/#5 trong
 * apps/api/.claude/CLAUDE.md. Migration này đưa Neon bắt kịp local, làm baseline đúng cho mọi
 * migration tính năng mới phía sau. Toàn bộ bước đều tự kiểm tra qua `information_schema` trước
 * khi ALTER nên chạy trên local (đã đúng trạng thái đích) sẽ là no-op an toàn.
 *
 * ⚠️ TRƯỚC KHI CHẠY TRÊN NEON: backup DB, và tự kiểm tra tay 2 việc mà script này không thể tự
 * xác nhận từ xa:
 *   1. `attendances.schedule_id` (nếu tồn tại dưới dạng cột string tự do) — phải chứa giá trị là
 *      uuid hợp lệ của `schedules.id` hoặc rỗng/null. Script sẽ NULL hoá mọi giá trị không parse
 *      được thành uuid hoặc không khớp `schedules.id` nào (coi là orphan) trước khi thêm FK.
 *   2. `documents.id` (int) — xác nhận không có bảng nào khác trong DB thật (ngoài các entity đã
 *      biết trong repo này) tham chiếu tới nó bằng FK trước khi đổi sang uuid, vì thao tác này
 *      loại bỏ hoàn toàn id số cũ (không có ánh xạ ngược int → uuid).
 */
export class CatchUpAttendanceScheduleFkAndDocumentUuid1785339168718 implements MigrationInterface {
  name = 'CatchUpAttendanceScheduleFkAndDocumentUuid1785339168718';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    // ── 1. attendances.schedule_id → uuid FK tới schedules(id), ON DELETE SET NULL ──
    const scheduleIdColumn = (await queryRunner.query(
      `SELECT column_name, data_type FROM information_schema.columns
       WHERE table_name = 'attendances' AND column_name IN ('schedule_id', 'scheduleId')`,
    )) as { column_name: string; data_type: string }[];

    for (const col of scheduleIdColumn) {
      if (col.data_type !== 'uuid') {
        // Dọn giá trị rác không phải uuid hợp lệ trước khi đổi kiểu cột.
        await queryRunner.query(`
          UPDATE attendances SET "${col.column_name}" = NULL
          WHERE "${col.column_name}" IS NOT NULL
            AND "${col.column_name}" !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        `);
        await queryRunner.query(`
          ALTER TABLE attendances
          ALTER COLUMN "${col.column_name}" TYPE uuid USING "${col.column_name}"::uuid
        `);
      }
      if (col.column_name !== 'schedule_id') {
        await queryRunner.query(
          `ALTER TABLE attendances RENAME COLUMN "${col.column_name}" TO schedule_id`,
        );
      }
    }

    // Dọn orphan: schedule_id không khớp schedules.id nào còn tồn tại.
    await queryRunner.query(`
      UPDATE attendances SET schedule_id = NULL
      WHERE schedule_id IS NOT NULL AND schedule_id NOT IN (SELECT id FROM schedules)
    `);

    const fkExists = (await queryRunner.query(`
      SELECT 1 FROM information_schema.table_constraints
      WHERE table_name = 'attendances' AND constraint_type = 'FOREIGN KEY'
        AND constraint_name IN (
          SELECT constraint_name FROM information_schema.key_column_usage
          WHERE table_name = 'attendances' AND column_name = 'schedule_id'
        )
    `)) as unknown[];
    if (fkExists.length === 0) {
      await queryRunner.query(`
        ALTER TABLE attendances
        ADD CONSTRAINT "FK_attendances_schedule_id" FOREIGN KEY (schedule_id)
        REFERENCES schedules(id) ON DELETE SET NULL
      `);
    }

    // ── 2. documents.id: int → uuid PK ──
    const documentIdColumn = (await queryRunner.query(`
      SELECT data_type FROM information_schema.columns
      WHERE table_name = 'documents' AND column_name = 'id'
    `)) as { data_type: string }[];

    if (documentIdColumn[0]?.data_type !== 'uuid') {
      await queryRunner.query(
        `ALTER TABLE documents ADD COLUMN new_id uuid NOT NULL DEFAULT uuid_generate_v4()`,
      );
      await queryRunner.query(
        `ALTER TABLE documents DROP CONSTRAINT IF EXISTS documents_pkey`,
      );
      await queryRunner.query(`ALTER TABLE documents DROP COLUMN id`);
      await queryRunner.query(
        `ALTER TABLE documents RENAME COLUMN new_id TO id`,
      );
      await queryRunner.query(`ALTER TABLE documents ADD PRIMARY KEY (id)`);
    }
  }

  public down(): Promise<void> {
    return Promise.reject(
      new Error(
        'CatchUpAttendanceScheduleFkAndDocumentUuid không hỗ trợ revert tự động — đổi kiểu cột documents.id không thể khôi phục id số cũ. Khôi phục từ backup nếu cần rollback.',
      ),
    );
  }
}
