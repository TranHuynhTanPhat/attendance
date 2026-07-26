import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { forkJoin } from 'rxjs';
import { LucideCircleCheckBig, LucideClock, LucideListChecks, LucideX } from '@lucide/angular';
import { AttendanceService } from '../../../core/services/attendance.service';
import { SchedulesService } from '../../../core/services/schedules.service';
import { AuthService } from '../../../core/auth/auth.service';
import {
  ATTENDANCE_STATUS_CLASS,
  ATTENDANCE_STATUS_LABEL,
  Attendance,
  AttendanceStats,
} from '../../../core/models/attendance.model';
import { Schedule } from '../../../core/models/schedule.model';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { toHhMm } from '../../../core/utils/date.util';

interface HistoryRow {
  attendance: Attendance;
  schedule: Schedule | null;
}

@Component({
  selector: 'app-attendance-history',
  imports: [DatePipe, StateBlock, LucideListChecks, LucideCircleCheckBig, LucideClock, LucideX],
  templateUrl: './attendance-history.html',
  styleUrl: './attendance-history.css',
})
export class AttendanceHistory {
  private readonly attendanceService = inject(AttendanceService);
  private readonly schedulesService = inject(SchedulesService);
  private readonly authService = inject(AuthService);

  readonly statusLabel = ATTENDANCE_STATUS_LABEL;
  readonly statusClass = ATTENDANCE_STATUS_CLASS;
  readonly toHhMm = toHhMm;
  readonly isAdmin = this.authService.isAdmin;

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly stats = signal<AttendanceStats | null>(null);
  readonly attendances = signal<Attendance[]>([]);
  readonly schedules = signal<Schedule[]>([]);
  /** Admin có thể xem điểm danh của toàn bộ học viên. */
  readonly showAll = signal(false);

  private readonly scheduleById = computed(
    () => new Map(this.schedules().map((item) => [item.id, item])),
  );

  readonly rows = computed<HistoryRow[]>(() =>
    [...this.attendances()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((attendance) => ({
        attendance,
        schedule: this.scheduleById().get(attendance.scheduleId) ?? null,
      })),
  );

  readonly presentRate = computed(() => {
    const current = this.stats();
    if (!current || current.total === 0) return 0;
    return Math.round((current.present / current.total) * 100);
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    forkJoin({
      stats: this.attendanceService.myStats(),
      attendances: this.showAll()
        ? this.attendanceService.findAll()
        : this.attendanceService.myHistory(),
      schedules: this.schedulesService.list(),
    }).subscribe({
      next: ({ stats, attendances, schedules }) => {
        this.stats.set(stats);
        this.attendances.set(attendances);
        this.schedules.set(schedules);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, 'Không tải được lịch sử điểm danh.'));
        this.loading.set(false);
      },
    });
  }

  setScope(all: boolean): void {
    if (this.showAll() === all) return;
    this.showAll.set(all);
    this.load();
  }
}
