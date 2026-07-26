import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import {
  LucideBookOpen,
  LucideClock,
  LucideMapPin,
  LucideSearch,
  LucideUser,
} from '@lucide/angular';
import { SchedulesService } from '../../../core/services/schedules.service';
import { Schedule } from '../../../core/models/schedule.model';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { toHhMm, todayIso } from '../../../core/utils/date.util';

interface ScheduleGroup {
  date: string;
  items: Schedule[];
}

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 350;

@Component({
  selector: 'app-schedule-list',
  imports: [
    DatePipe,
    StateBlock,
    Pagination,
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
  private searchTimer?: ReturnType<typeof setTimeout>;

  readonly toHhMm = toHhMm;
  readonly today = todayIso();

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly items = signal<Schedule[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly keyword = signal('');
  readonly upcomingOnly = signal(false);

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));

  /** upcomingOnly chỉ lọc trong trang hiện tại — dữ liệu đã phân trang từ server. */
  private readonly filtered = computed(() => {
    if (!this.upcomingOnly()) return this.items();
    return this.items().filter((schedule) => schedule.sessionDate >= this.today);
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

  constructor() {
    this.load(1);
  }

  load(page: number = this.page()): void {
    this.page.set(page);
    this.loading.set(true);
    this.error.set(null);

    this.schedulesService
      .list({ page, limit: PAGE_SIZE, search: this.keyword().trim() || undefined })
      .subscribe({
        next: (result) => {
          this.items.set(result.items);
          this.total.set(result.total);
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
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(1), SEARCH_DEBOUNCE_MS);
  }

  toggleUpcoming(): void {
    this.upcomingOnly.update((value) => !value);
  }
}
