import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { LucideBookOpen, LucideClock, LucideMapPin, LucideSearch, LucideUser } from '@lucide/angular';
import { SchedulesService } from '../../../core/services/schedules.service';
import { Schedule } from '../../../core/models/schedule.model';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { toHhMm, todayIso } from '../../../core/utils/date.util';

interface ScheduleGroup {
  date: string;
  items: Schedule[];
}

@Component({
  selector: 'app-schedule-list',
  imports: [
    DatePipe,
    StateBlock,
    LucideSearch,
    LucideClock,
    LucideMapPin,
    LucideUser,
    LucideBookOpen,
  ],
  templateUrl: './schedule-list.html',
  styleUrl: './schedule-list.css',
})
export class ScheduleList {
  private readonly schedulesService = inject(SchedulesService);

  readonly toHhMm = toHhMm;
  readonly today = todayIso();

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly schedules = signal<Schedule[]>([]);
  readonly keyword = signal('');
  readonly upcomingOnly = signal(false);

  private readonly filtered = computed(() => {
    const keyword = this.keyword().trim().toLowerCase();
    const upcomingOnly = this.upcomingOnly();

    return this.schedules().filter((schedule) => {
      if (upcomingOnly && schedule.sessionDate < this.today) {
        return false;
      }
      if (!keyword) {
        return true;
      }
      return [
        schedule.title,
        schedule.description ?? '',
        schedule.location ?? '',
        schedule.topic.name,
        schedule.instructor.fullName,
      ].some((field) => field.toLowerCase().includes(keyword));
    });
  });

  /** Gom các buổi học theo ngày, giữ nguyên thứ tự đã sắp xếp từ backend. */
  readonly groups = computed<ScheduleGroup[]>(() => {
    const groups: ScheduleGroup[] = [];

    for (const schedule of this.filtered()) {
      const last = groups[groups.length - 1];
      if (last && last.date === schedule.sessionDate) {
        last.items.push(schedule);
      } else {
        groups.push({ date: schedule.sessionDate, items: [schedule] });
      }
    }

    return groups;
  });

  readonly upcomingCount = computed(
    () => this.schedules().filter((schedule) => schedule.sessionDate >= this.today).length,
  );

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.schedulesService.list().subscribe({
      next: (schedules) => {
        this.schedules.set(schedules);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, 'Không tải được lịch học.'));
        this.loading.set(false);
      },
    });
  }

  onKeywordInput(event: Event): void {
    this.keyword.set((event.target as HTMLInputElement).value);
  }

  toggleUpcoming(): void {
    this.upcomingOnly.update((value) => !value);
  }
}
