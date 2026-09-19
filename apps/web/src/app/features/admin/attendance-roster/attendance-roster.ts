import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideSave } from '@lucide/angular';
import { SchedulesService, RosterEntry } from '../../../core/services/schedules.service';
import { AttendanceService } from '../../../core/services/attendance.service';
import { Schedule } from '../../../core/models/schedule.model';
import { AttendanceStatus, ATTENDANCE_STATUS_LABEL } from '../../../core/models/attendance.model';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { toHhMm } from '../../../core/utils/date.util';

interface RosterRow extends RosterEntry {
  draftStatus: AttendanceStatus;
  draftNote: string;
  saving: boolean;
  rowError: string | null;
}

@Component({
  selector: 'app-attendance-roster',
  imports: [StateBlock, RouterLink, LucideArrowLeft, LucideSave],
  templateUrl: './attendance-roster.html',
  styleUrl: './attendance-roster.css',
})
export class AttendanceRoster {
  private readonly route = inject(ActivatedRoute);
  private readonly schedulesService = inject(SchedulesService);
  private readonly attendanceService = inject(AttendanceService);

  readonly toHhMm = toHhMm;
  readonly statusLabel = ATTENDANCE_STATUS_LABEL;
  readonly statusOptions: AttendanceStatus[] = ['present', 'late', 'absent'];

  private readonly scheduleId = this.route.snapshot.paramMap.get('scheduleId') ?? '';

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly schedule = signal<Schedule | null>(null);
  readonly rows = signal<RosterRow[]>([]);

  constructor() {
    this.load();
  }

  load(): void {
    if (!this.scheduleId) {
      this.error.set('Thiếu mã buổi học.');
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    this.schedulesService.detail(this.scheduleId).subscribe({
      next: (schedule) => this.schedule.set(schedule),
      error: (err) => this.error.set(apiErrorMessage(err, 'Không tải được thông tin buổi học.')),
    });

    this.schedulesService.getRoster(this.scheduleId).subscribe({
      next: (entries) => {
        this.rows.set(
          entries.map((entry) => ({
            ...entry,
            draftStatus: entry.attendance?.status ?? 'present',
            draftNote: entry.attendance?.note ?? '',
            saving: false,
            rowError: null,
          })),
        );
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, 'Không tải được danh sách điểm danh.'));
        this.loading.set(false);
      },
    });
  }

  onStatusChange(userId: string, event: Event): void {
    const value = (event.target as HTMLSelectElement).value as AttendanceStatus;
    this.rows.update((rows) =>
      rows.map((r) => (r.student.id === userId ? { ...r, draftStatus: value } : r)),
    );
  }

  onNoteInput(userId: string, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.rows.update((rows) =>
      rows.map((r) => (r.student.id === userId ? { ...r, draftNote: value } : r)),
    );
  }

  save(row: RosterRow): void {
    this.rows.update((rows) =>
      rows.map((r) =>
        r.student.id === row.student.id ? { ...r, saving: true, rowError: null } : r,
      ),
    );

    const note = row.draftNote.trim() || undefined;
    const request = row.attendance
      ? this.attendanceService.update(row.attendance.id, { status: row.draftStatus, note })
      : this.attendanceService.manualCheckIn({
          userId: row.student.id,
          scheduleId: this.scheduleId,
          status: row.draftStatus,
          note,
        });

    request.subscribe({
      next: (attendance) => {
        this.rows.update((rows) =>
          rows.map((r) =>
            r.student.id === row.student.id ? { ...r, attendance, saving: false } : r,
          ),
        );
      },
      error: (err) => {
        const message = apiErrorMessage(err, 'Lưu điểm danh thất bại.');
        this.rows.update((rows) =>
          rows.map((r) =>
            r.student.id === row.student.id ? { ...r, saving: false, rowError: message } : r,
          ),
        );
      },
    });
  }
}
