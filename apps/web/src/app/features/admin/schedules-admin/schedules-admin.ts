import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  LucideCalendarCheck,
  LucidePencil,
  LucidePlus,
  LucideSearch,
  LucideTrash2,
} from '@lucide/angular';
import { SchedulesService } from '../../../core/services/schedules.service';
import { PointsService } from '../../../core/services/points.service';
import { UsersService } from '../../../core/services/users.service';
import { ClassesService } from '../../../core/services/classes.service';
import { Schedule, ScheduleMode } from '../../../core/models/schedule.model';
import { Topic } from '../../../core/models/topic.model';
import { User } from '../../../core/models/user.model';
import { Class } from '../../../core/models/class.model';
import { CreateScheduleRequest } from '../../../core/models/requests/create-schedule.request';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { Modal } from '../../../shared/ui/modal/modal';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { toHhMm } from '../../../core/utils/date.util';

const PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 350;

const EMPTY_FORM: CreateScheduleRequest = {
  title: '',
  description: '',
  sessionDate: '',
  startTime: '',
  endTime: '',
  location: '',
  instructorID: '',
  topicId: '',
  classId: '',
  mode: 'offline',
  meetingLink: '',
};

@Component({
  selector: 'app-schedules-admin',
  imports: [
    StateBlock,
    Pagination,
    Modal,
    LucidePlus,
    LucidePencil,
    LucideTrash2,
    LucideSearch,
    LucideCalendarCheck,
  ],
  templateUrl: './schedules-admin.html',
  styleUrl: './schedules-admin.css',
})
export class SchedulesAdmin {
  private readonly schedulesService = inject(SchedulesService);
  private readonly pointsService = inject(PointsService);
  private readonly usersService = inject(UsersService);
  private readonly classesService = inject(ClassesService);
  private readonly router = inject(Router);
  private searchTimer?: ReturnType<typeof setTimeout>;

  readonly toHhMm = toHhMm;
  readonly modeOptions: { value: ScheduleMode; label: string }[] = [
    { value: 'offline', label: 'Offline' },
    { value: 'online', label: 'Online' },
  ];

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly items = signal<Schedule[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly keyword = signal('');

  readonly topics = signal<Topic[]>([]);
  readonly users = signal<User[]>([]);
  readonly classes = signal<Class[]>([]);

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));

  readonly modalOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly form = signal<CreateScheduleRequest>({ ...EMPTY_FORM });
  readonly formError = signal<string | null>(null);
  readonly submitting = signal(false);

  constructor() {
    this.pointsService.allTopics().subscribe((topics) => this.topics.set(topics));
    // Người hướng dẫn là giáo viên (admin) — không cần tải cả danh sách học sinh vào ô chọn.
    this.usersService.listAll('admin').subscribe((users) => this.users.set(users));
    this.classesService.listAll().subscribe((classes) => this.classes.set(classes));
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
          this.error.set(apiErrorMessage(err, 'Không tải được danh sách lịch học.'));
          this.loading.set(false);
        },
      });
  }

  onKeywordInput(event: Event): void {
    this.keyword.set((event.target as HTMLInputElement).value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(1), SEARCH_DEBOUNCE_MS);
  }

  openCreate(): void {
    this.editingId.set(null);
    this.form.set({
      ...EMPTY_FORM,
      topicId: this.topics()[0]?.id ?? '',
      instructorID: this.users()[0]?.id ?? '',
      classId: this.classes()[0]?.id ?? '',
    });
    this.formError.set(null);
    this.modalOpen.set(true);
  }

  openEdit(schedule: Schedule): void {
    this.editingId.set(schedule.id);
    this.form.set({
      title: schedule.title,
      description: schedule.description ?? '',
      sessionDate: schedule.sessionDate,
      startTime: toHhMm(schedule.startTime),
      endTime: toHhMm(schedule.endTime),
      location: schedule.location ?? '',
      instructorID: schedule.instructor.id,
      topicId: schedule.topic.id,
      classId: schedule.class.id,
      mode: schedule.mode,
      meetingLink: schedule.meetingLink ?? '',
    });
    this.formError.set(null);
    this.modalOpen.set(true);
  }

  closeModal(): void {
    this.modalOpen.set(false);
  }

  onFieldInput(field: keyof CreateScheduleRequest, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.form.update((f) => ({ ...f, [field]: value }));
  }

  submit(): void {
    const dto = this.form();
    if (
      !dto.title.trim() ||
      !dto.sessionDate ||
      !dto.startTime ||
      !dto.endTime ||
      !dto.instructorID ||
      !dto.topicId ||
      !dto.classId ||
      (dto.mode === 'online' && !dto.meetingLink?.trim())
    ) {
      this.formError.set('Vui lòng điền đầy đủ các trường bắt buộc.');
      return;
    }

    this.submitting.set(true);
    this.formError.set(null);

    const payload: CreateScheduleRequest = {
      ...dto,
      description: dto.description?.trim() || undefined,
      location: dto.location?.trim() || undefined,
      meetingLink: dto.mode === 'online' ? dto.meetingLink?.trim() : undefined,
    };

    const editingId = this.editingId();
    const request = editingId
      ? this.schedulesService.update(editingId, payload)
      : this.schedulesService.create(payload);

    request.subscribe({
      next: () => {
        this.submitting.set(false);
        this.modalOpen.set(false);
        this.load(this.page());
      },
      error: (err) => {
        this.submitting.set(false);
        this.formError.set(apiErrorMessage(err, 'Lưu lịch học thất bại. Vui lòng thử lại.'));
      },
    });
  }

  remove(schedule: Schedule): void {
    if (!confirm(`Xóa lịch học "${schedule.title}"?`)) return;

    this.schedulesService.remove(schedule.id).subscribe({
      next: () => {
        const nextPage =
          this.items().length === 1 && this.page() > 1 ? this.page() - 1 : this.page();
        this.load(nextPage);
      },
      error: (err) => this.error.set(apiErrorMessage(err, 'Xóa lịch học thất bại.')),
    });
  }

  viewRoster(schedule: Schedule): void {
    void this.router.navigate(['/admin/attendance-roster', schedule.id]);
  }
}
