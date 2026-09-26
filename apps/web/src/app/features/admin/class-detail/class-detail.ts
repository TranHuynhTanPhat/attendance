import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideClipboardCheck,
  LucideLockOpen,
  LucideLock,
  LucideTrash2,
} from '@lucide/angular';
import { ClassesService } from '../../../core/services/classes.service';
import { LessonsAdminService } from '../../../core/services/lessons-admin.service';
import { SchedulesService } from '../../../core/services/schedules.service';
import { PointsService } from '../../../core/services/points.service';
import { Class } from '../../../core/models/class.model';
import { ClassLessonRow } from '../../../core/models/lesson-import.model';
import { Schedule } from '../../../core/models/schedule.model';
import { Point } from '../../../core/models/point.model';
import { User } from '../../../core/models/user.model';
import { HskBadge } from '../../../shared/ui/hsk-badge/hsk-badge';
import { Badge } from '../../../shared/ui/badge/badge';
import { Card } from '../../../shared/ui/card/card';
import { Pagination } from '../../../shared/ui/pagination/pagination';
import { Segmented, SegmentedOption } from '../../../shared/ui/segmented/segmented';
import { StateBlock } from '../../../shared/ui/state-block/state-block';
import { UserPicker } from '../../../shared/ui/user-picker/user-picker';
import { ConfirmService } from '../../../shared/ui/confirm-dialog/confirm.service';
import { apiErrorMessage } from '../../../core/utils/http-error.util';
import { pagedList } from '../../../core/utils/paged-list';

type Tab = 'students' | 'schedules' | 'points' | 'lessons';

const STUDENT_PAGE_SIZE = 10;
/** Chỉ hiện ô lọc khi lớp đủ đông để cần tới nó. */
const STUDENT_SEARCH_MIN = 8;

/**
 * Trang chi tiết một lớp (thay modal "Quản lý học sinh" cũ): 4 tab Học sinh · Lịch học · Điểm · Bài học.
 * Lịch học, Điểm và Bài học gọi API có lọc `classId`, chỉ tải khi tab được mở lần đầu.
 */
@Component({
  selector: 'app-class-detail',
  imports: [
    DatePipe,
    RouterLink,
    Badge,
    Card,
    HskBadge,
    Pagination,
    Segmented,
    StateBlock,
    UserPicker,
    LucideArrowLeft,
    LucideClipboardCheck,
    LucideLock,
    LucideLockOpen,
    LucideTrash2,
  ],
  templateUrl: './class-detail.html',
})
export class ClassDetail {
  private readonly route = inject(ActivatedRoute);
  private readonly classesService = inject(ClassesService);
  private readonly schedulesService = inject(SchedulesService);
  private readonly pointsService = inject(PointsService);
  private readonly lessonsAdminService = inject(LessonsAdminService);
  private readonly confirm = inject(ConfirmService);

  private readonly classId = this.route.snapshot.paramMap.get('id') ?? '';

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly cls = signal<Class | null>(null);

  protected readonly STUDENT_SEARCH_MIN = STUDENT_SEARCH_MIN;

  readonly tab = signal<Tab>('students');
  readonly tabOptions: SegmentedOption<Tab>[] = [
    { value: 'students', label: 'Học sinh' },
    { value: 'schedules', label: 'Lịch học' },
    { value: 'points', label: 'Điểm' },
    { value: 'lessons', label: 'Bài học' },
  ];

  // ─── Tab Học sinh (danh sách lớp trả đủ students[], phân trang ở client) ───
  readonly studentKeyword = signal('');
  readonly studentPage = signal(1);
  readonly studentError = signal<string | null>(null);
  readonly addingStudent = signal(false);

  readonly students = computed(() => this.cls()?.students ?? []);
  readonly studentIds = computed(() => this.students().map((s) => s.id));
  readonly filteredStudents = computed(() => {
    const keyword = this.studentKeyword().trim().toLowerCase();
    const all = this.students();
    if (!keyword) return all;
    return all.filter(
      (s) => s.fullName.toLowerCase().includes(keyword) || s.email.toLowerCase().includes(keyword),
    );
  });
  readonly studentTotalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredStudents().length / STUDENT_PAGE_SIZE)),
  );
  readonly studentRows = computed(() => {
    // Lọc làm ngắn danh sách → kẹp trang hiện tại thay vì hiện trang trống.
    const page = Math.min(this.studentPage(), this.studentTotalPages());
    const start = (page - 1) * STUDENT_PAGE_SIZE;
    return this.filteredStudents().slice(start, start + STUDENT_PAGE_SIZE);
  });

  // ─── Tab Lịch học / Điểm (lọc theo lớp ở server) ───
  readonly schedules = pagedList<Schedule>({
    fetch: (params) => this.schedulesService.list({ ...params, classId: this.classId }),
    errorText: 'Không tải được lịch học của lớp.',
  });
  readonly points = pagedList<Point>({
    fetch: (params) => this.pointsService.findAll({ ...params, classId: this.classId }),
    errorText: 'Không tải được điểm của lớp.',
  });

  // ─── Tab Bài học (mở/đóng bài HSK cho lớp — không phân trang, danh sách bài đăng chưa nhiều) ───
  readonly lessonsLoading = signal(false);
  readonly lessonsError = signal<string | null>(null);
  readonly lessonRows = signal<ClassLessonRow[]>([]);
  /** id bài đang gọi API mở/đóng — khoá riêng dòng đó, không khoá cả bảng. */
  readonly togglingLessonId = signal<string | null>(null);

  private readonly loadedTabs = new Set<Tab>(['students']);

  constructor() {
    this.load();
  }

  load(): void {
    if (!this.classId) {
      this.error.set('Thiếu mã lớp học.');
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.classesService.detail(this.classId).subscribe({
      next: (cls) => {
        this.cls.set(cls);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, 'Không tải được thông tin lớp học.'));
        this.loading.set(false);
      },
    });
  }

  setTab(tab: Tab): void {
    this.tab.set(tab);
    if (this.loadedTabs.has(tab)) return;
    this.loadedTabs.add(tab);
    if (tab === 'schedules') this.schedules.load(1);
    if (tab === 'points') this.points.load(1);
    if (tab === 'lessons') this.loadLessons();
  }

  // ─── Bài học ────────────────────────────────────────────────────────────

  loadLessons(): void {
    this.lessonsLoading.set(true);
    this.lessonsError.set(null);
    this.lessonsAdminService.classLessons(this.classId).subscribe({
      next: (rows) => {
        this.lessonRows.set(rows);
        this.lessonsLoading.set(false);
      },
      error: (err) => {
        this.lessonsError.set(apiErrorMessage(err, 'Không tải được danh sách bài học.'));
        this.lessonsLoading.set(false);
      },
    });
  }

  /** Mở nếu đang đóng, đóng nếu đang mở — chỉ khoá đúng dòng đang xử lý. */
  toggleLesson(row: ClassLessonRow): void {
    this.togglingLessonId.set(row.lessonId);
    this.lessonsError.set(null);
    if (row.opened) {
      this.lessonsAdminService.closeForClass(row.lessonId, this.classId).subscribe({
        next: () => this.patchLessonRow(row.lessonId, { opened: false, openedAt: null }),
        error: (err) => this.onToggleLessonError(err, 'Đóng bài học thất bại.'),
      });
    } else {
      this.lessonsAdminService.openForClass(row.lessonId, this.classId).subscribe({
        next: (opening) =>
          this.patchLessonRow(row.lessonId, { opened: true, openedAt: opening.openedAt }),
        error: (err) => this.onToggleLessonError(err, 'Mở bài học thất bại.'),
      });
    }
  }

  private patchLessonRow(lessonId: string, patch: Partial<ClassLessonRow>): void {
    this.lessonRows.update((rows) =>
      rows.map((r) => (r.lessonId === lessonId ? { ...r, ...patch } : r)),
    );
    this.togglingLessonId.set(null);
  }

  private onToggleLessonError(err: unknown, fallback: string): void {
    this.lessonsError.set(apiErrorMessage(err, fallback));
    this.togglingLessonId.set(null);
  }

  // ─── Học sinh ───────────────────────────────────────────────────────────

  onStudentSearch(event: Event): void {
    this.studentKeyword.set((event.target as HTMLInputElement).value);
    this.studentPage.set(1);
  }

  addStudent(user: User): void {
    this.studentError.set(null);
    this.addingStudent.set(true);
    this.classesService.addStudents(this.classId, { userIds: [user.id] }).subscribe({
      next: (updated) => {
        this.cls.set(updated);
        this.addingStudent.set(false);
      },
      error: (err) => {
        this.addingStudent.set(false);
        this.studentError.set(apiErrorMessage(err, 'Thêm học sinh thất bại.'));
      },
    });
  }

  async removeStudent(student: User): Promise<void> {
    const accepted = await this.confirm.ask({
      title: 'Gỡ học sinh khỏi lớp?',
      message: `"${student.fullName}" sẽ không còn thấy lịch học và đề kiểm tra của lớp này. Bản ghi điểm danh và điểm cũ vẫn được giữ.`,
      confirmLabel: 'Gỡ khỏi lớp',
      tone: 'danger',
    });
    if (!accepted) return;

    this.studentError.set(null);
    this.classesService.removeStudent(this.classId, student.id).subscribe({
      next: (updated) => this.cls.set(updated),
      error: (err) => this.studentError.set(apiErrorMessage(err, 'Gỡ học sinh thất bại.')),
    });
  }

  // ─── Hiển thị ───────────────────────────────────────────────────────────

  timeRange(schedule: Schedule): string {
    return `${schedule.startTime.slice(0, 5)}–${schedule.endTime.slice(0, 5)}`;
  }
}
