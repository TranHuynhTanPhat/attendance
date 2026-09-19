import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Attendance, AttendanceStatus } from './attendance.entity';
import { Schedule } from '../schedules/schedule.entity';
import { ClassesService } from '../classes/classes.service';
import { combineDateTime } from './attendance-time.util';

@Injectable()
export class AttendanceSweepService {
  private readonly logger = new Logger(AttendanceSweepService.name);

  constructor(
    @InjectRepository(Attendance)
    private readonly attendanceRepository: Repository<Attendance>,
    @InjectRepository(Schedule)
    private readonly scheduleRepository: Repository<Schedule>,
    private readonly classesService: ClassesService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async sweepAbsences(): Promise<void> {
    // Lọc "đã kết thúc chưa" bằng JS (combineDateTime) thay vì so sánh bằng SQL thô, vì DB server
    // có thể chạy timezone khác app (v.d. Postgres container ở UTC, app ở giờ Việt Nam) — so sánh
    // SQL trực tiếp `(session_date + end_time) < NOW()` sẽ lệch giờ so với logic checkIn() phía Node.
    const notYetSwept = await this.scheduleRepository.find({
      where: { absentSweptAt: IsNull() },
    });

    const now = new Date();
    const endedSchedules = notYetSwept.filter(
      (schedule) =>
        combineDateTime(schedule.sessionDate, schedule.endTime) < now,
    );

    for (const schedule of endedSchedules) {
      if (!schedule.class) {
        // Buổi học tạo trước khi có tính năng lớp học — không gắn lớp nên không có roster để tính vắng mặt.
        await this.scheduleRepository.update(schedule.id, {
          absentSweptAt: new Date(),
        });
        continue;
      }
      await this.sweepSchedule(schedule);
    }
  }

  private async sweepSchedule(schedule: Schedule): Promise<void> {
    const studentIds = await this.classesService.findStudentIds(
      schedule.class.id,
    );

    const attended = await this.attendanceRepository.find({
      where: { schedule: { id: schedule.id } },
    });
    const attendedIds = new Set(attended.map((a) => a.user.id));

    const missingIds = studentIds.filter((id) => !attendedIds.has(id));

    if (missingIds.length > 0) {
      // `orIgnore()` = ON CONFLICT DO NOTHING: nếu học sinh vừa tự điểm danh xen giữa lúc quét thì giữ bản ghi
      // của họ thay vì làm cả đợt quét thất bại vì vi phạm UNIQUE (user, schedule).
      await this.attendanceRepository
        .createQueryBuilder()
        .insert()
        .values(
          missingIds.map((userId) => ({
            user: { id: userId },
            schedule: { id: schedule.id },
            status: AttendanceStatus.ABSENT,
          })),
        )
        .orIgnore()
        .execute();
    }

    await this.scheduleRepository.update(schedule.id, {
      absentSweptAt: new Date(),
    });
    this.logger.log(
      `Đã quét vắng mặt buổi "${schedule.title}" — tạo ${missingIds.length} bản ghi vắng mặt`,
    );
  }
}
