import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { forkJoin } from 'rxjs';
import {
  LucideCalendarDays,
  LucideCircleCheckBig,
  LucideClock,
  LucideLoaderCircle,
  LucideMapPin,
  LucideUser,
} from '@lucide/angular';
import { AttendanceService } from '../../../core/services/attendance.service';
import { SchedulesService } from '../../../core/services/schedules.service';
import {
  ATTENDANCE_STATUS_LABEL,
  Attendance,
  AttendanceStatus,
} from '../../../core/models/attendance.model';
import { Schedule } from '../../../core/models/schedule.model';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { toHhMm, todayIso } from '../../../core/utils/date.util';

@Component({
  selector: 'app-check-in',
  imports: [
    DatePipe,
    StateBlock,
    LucideCalendarDays,
    LucideCircleCheckBig,
    LucideClock,
    LucideMapPin,
    LucideUser,
    LucideLoaderCircle,
  ],
  templateUrl: './check-in.html',
  styleUrl: './check-in.css',
})
export class CheckIn {
  private readonly schedulesService = inject(SchedulesService);
  private readonly attendanceService = inject(AttendanceService);

  readonly statusOptions: AttendanceStatus[] = ['present', 'late', 'absent'];
  readonly statusLabel = ATTENDANCE_STATUS_LABEL;
  readonly toHhMm = toHhMm;
  readonly today = todayIso();

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly schedules = signal<Schedule[]>([]);
  readonly attendances = signal<Attendance[]>([]);

  readonly selectedId = signal<string | null>(null);
  readonly status = signal<AttendanceStatus>('present');
  readonly note = signal('');
  readonly submitting = signal(false);
  readonly formError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  /** Các buổi đã điểm danh, tra theo schedule.id. */
  readonly checkedInIds = computed(
    () =>
      new Set(
        this.attendances()
          .map((item) => item.schedule?.id)
          .filter((id): id is string => id != null),
      ),
  );

  readonly selected = computed(
    () => this.schedules().find((item) => item.id === this.selectedId()) ?? null,
  );

  readonly selectedDone = computed(() => {
    const id = this.selectedId();
    return id !== null && this.checkedInIds().has(id);
  });

  readonly todaySchedules = computed(() =>
    this.schedules().filter((item) => item.sessionDate === this.today),
  );

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    forkJoin({
      // limit lớn vì màn này cần toàn bộ lịch học để lọc "buổi hôm nay", không phải chỉ 1 trang.
      schedules: this.schedulesService.list({ limit: 100 }),
      attendances: this.attendanceService.myHistory(),
    }).subscribe({
      next: ({ schedules, attendances }) => {
        this.schedules.set(schedules.items);
        this.attendances.set(attendances);
        this.selectedId.update(
          (current) => current ?? this.pickDefault(schedules.items, attendances),
        );
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, 'Không tải được danh sách buổi học.'));
        this.loading.set(false);
      },
    });
  }

  select(schedule: Schedule): void {
    this.selectedId.set(schedule.id);
    this.status.set('present');
    this.note.set('');
    this.formError.set(null);
    this.successMessage.set(null);
  }

  onNoteInput(event: Event): void {
    this.note.set((event.target as HTMLTextAreaElement).value);
  }

  submit(): void {
    const scheduleId = this.selectedId();
    if (!scheduleId || this.submitting() || this.selectedDone()) {
      return;
    }

    this.submitting.set(true);
    this.formError.set(null);
    this.successMessage.set(null);

    const note = this.note().trim();

    this.attendanceService
      .checkIn({ scheduleId, status: this.status(), ...(note ? { note } : {}) })
      .subscribe({
        next: (created) => {
          this.attendances.update((list) => [created, ...list]);
          this.note.set('');
          this.successMessage.set('Điểm danh thành công!');
          this.submitting.set(false);
        },
        error: (err) => {
          this.formError.set(apiErrorMessage(err, 'Điểm danh thất bại. Vui lòng thử lại.'));
          this.submitting.set(false);
        },
      });
  }

  /** Ưu tiên buổi hôm nay chưa điểm danh, sau đó tới buổi chưa điểm danh gần nhất. */
  private pickDefault(schedules: Schedule[], attendances: Attendance[]): string | null {
    const done = new Set(
      attendances.map((item) => item.schedule?.id).filter((id): id is string => id != null),
    );
    const today = this.today;

    return (
      schedules.find((item) => item.sessionDate === today && !done.has(item.id))?.id ??
      schedules.find((item) => !done.has(item.id))?.id ??
      schedules[0]?.id ??
      null
    );
  }
}
