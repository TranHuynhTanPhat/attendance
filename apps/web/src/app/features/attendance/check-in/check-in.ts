import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { forkJoin } from 'rxjs';
import {
  LucideCalendarDays,
  LucideCircleCheckBig,
  LucideClock,
  LucideExternalLink,
  LucideLoaderCircle,
  LucideMapPin,
  LucideUser,
} from '@lucide/angular';
import { AttendanceService } from '../../../core/services/attendance.service';
import { SchedulesService } from '../../../core/services/schedules.service';
import { Attendance } from '../../../core/models/attendance.model';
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
    LucideExternalLink,
  ],
  templateUrl: './check-in.html',
  styleUrl: './check-in.css',
})
export class CheckIn {
  private readonly schedulesService = inject(SchedulesService);
  private readonly attendanceService = inject(AttendanceService);

  readonly toHhMm = toHhMm;
  readonly today = todayIso();

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly schedules = signal<Schedule[]>([]);
  readonly attendances = signal<Attendance[]>([]);

  readonly selectedId = signal<string | null>(null);
  readonly note = signal('');
  /** true khi lần gửi trước bị BE từ chối vì trễ giờ và yêu cầu nhập lý do. */
  readonly reasonRequired = signal(false);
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

  /** Chỉ buổi online mới có nút tự điểm danh — offline do admin điểm danh tay qua roster. */
  readonly onlineSchedules = computed(() =>
    this.schedules().filter((item) => item.mode === 'online'),
  );

  readonly todaySchedules = computed(() =>
    this.onlineSchedules().filter((item) => item.sessionDate === this.today),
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
    this.note.set('');
    this.reasonRequired.set(false);
    this.formError.set(null);
    this.successMessage.set(null);
  }

  onNoteInput(event: Event): void {
    this.note.set((event.target as HTMLTextAreaElement).value);
  }

  openMeetingLink(schedule: Schedule): void {
    if (schedule.meetingLink) window.open(schedule.meetingLink, '_blank', 'noopener');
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

    this.attendanceService.checkIn({ scheduleId, ...(note ? { note } : {}) }).subscribe({
      next: (created) => {
        this.attendances.update((list) => [created, ...list]);
        this.note.set('');
        this.reasonRequired.set(false);
        this.successMessage.set('Điểm danh thành công!');
        this.submitting.set(false);
      },
      error: (err) => {
        const message = apiErrorMessage(err, 'Điểm danh thất bại. Vui lòng thử lại.');
        // BE trả 400 kèm message yêu cầu nhập lý do khi điểm danh trễ — giữ nguyên form để nhập note rồi gửi lại.
        this.reasonRequired.set(err?.status === 400 && message.includes('lý do'));
        this.formError.set(message);
        this.submitting.set(false);
      },
    });
  }

  /** Ưu tiên buổi hôm nay chưa điểm danh, sau đó tới buổi chưa điểm danh gần nhất. */
  private pickDefault(schedules: Schedule[], attendances: Attendance[]): string | null {
    const online = schedules.filter((item) => item.mode === 'online');
    const done = new Set(
      attendances.map((item) => item.schedule?.id).filter((id): id is string => id != null),
    );
    const today = this.today;

    return (
      online.find((item) => item.sessionDate === today && !done.has(item.id))?.id ??
      online.find((item) => !done.has(item.id))?.id ??
      online[0]?.id ??
      null
    );
  }
}
