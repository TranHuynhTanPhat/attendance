import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { adminGuard } from './core/auth/admin.guard';
import { onboardingGuard } from './core/auth/onboarding.guard';
import { pendingChangesGuard } from './core/auth/pending-changes.guard';

export const routes: Routes = [
  // Tuyến đường (Route) Public cho trang Đăng Nhập
  {
    path: 'login',
    title: 'Đăng nhập',
    loadComponent: () => import('./features/auth/login/login').then((c) => c.Login),
  },
  {
    path: 'register',
    title: 'Đăng ký',
    loadComponent: () => import('./features/auth/register/register').then((c) => c.Register),
  },
  {
    path: 'forgot-password',
    title: 'Quên mật khẩu',
    loadComponent: () =>
      import('./features/auth/forgot-password/forgot-password').then((c) => c.ForgotPassword),
  },
  {
    path: 'reset-password',
    title: 'Đặt lại mật khẩu',
    loadComponent: () =>
      import('./features/auth/reset-password/reset-password').then((c) => c.ResetPassword),
  },

  // Mọi route dưới đây cần đăng nhập. Hai nhóm anh em không path: `MainLayout` (sidebar + tab dưới)
  // và `FocusLayout` (khung tối giản cho phiên tập trung). Router tự backtrack từ nhóm này sang nhóm kia.
  {
    path: '',
    canActivate: [authGuard],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./core/layout/main-layout/main-layout').then((c) => c.MainLayout),
        children: [
          // --- Học tiếng Trung ---
          {
            path: 'home',
            title: 'Trang chủ',
            canActivate: [onboardingGuard],
            data: { panel: true },
            loadComponent: () => import('./features/home/home').then((c) => c.Home),
          },
          {
            path: 'stats',
            title: 'Thống kê',
            loadComponent: () => import('./features/stats/stats').then((c) => c.Stats),
          },
          {
            path: 'mock-tests',
            title: 'Kiểm tra thử',
            loadComponent: () =>
              import('./features/mock-test/mock-test-list').then((c) => c.MockTestList),
          },
          {
            path: 'settings',
            title: 'Cài đặt',
            loadComponent: () => import('./features/settings/settings').then((c) => c.Settings),
          },
          {
            path: 'learn',
            title: 'Lộ trình',
            loadComponent: () =>
              import('./features/learn/learning-path/learning-path').then((c) => c.LearningPath),
          },
          {
            path: 'learn/:lessonId',
            title: 'Bài học',
            loadComponent: () =>
              import('./features/learn/lesson-overview/lesson-overview').then(
                (c) => c.LessonOverview,
              ),
          },
          {
            path: 'learn/:lessonId/vocabulary',
            title: 'Từ vựng',
            loadComponent: () =>
              import('./features/learn/vocabulary/vocabulary').then((c) => c.Vocabulary),
          },
          {
            path: 'learn/:lessonId/grammar',
            title: 'Ngữ pháp',
            loadComponent: () => import('./features/learn/grammar/grammar').then((c) => c.Grammar),
          },
          {
            path: 'learn/:lessonId/dialogue',
            title: 'Hội thoại',
            loadComponent: () =>
              import('./features/learn/dialogue/dialogue').then((c) => c.Dialogue),
          },
          {
            path: 'practice',
            title: 'Bài tập',
            loadComponent: () =>
              import('./features/practice/practice-hub').then((c) => c.PracticeHub),
          },
          {
            path: 'review',
            title: 'Ôn tập',
            loadComponent: () => import('./features/review/review-hub').then((c) => c.ReviewHub),
          },

          // --- Lớp học của tôi (màn điểm danh / lớp học cũ, giữ nguyên URL) ---
          {
            path: 'attendance/check-in',
            title: 'Điểm danh',
            loadComponent: () =>
              import('./features/attendance/check-in/check-in').then((c) => c.CheckIn),
          },
          {
            path: 'attendance/history',
            title: 'Lịch sử',
            loadComponent: () =>
              import('./features/attendance/attendance-history/attendance-history').then(
                (c) => c.AttendanceHistory,
              ),
          },
          {
            path: 'points',
            title: 'Bảng điểm',
            loadComponent: () =>
              import('./features/points/point-dashboard/point-dashboard').then(
                (c) => c.PointDashboard,
              ),
          },
          {
            path: 'schedules',
            title: 'Lịch học',
            loadComponent: () =>
              import('./features/schedules/schedule-list/schedule-list').then(
                (c) => c.ScheduleList,
              ),
          },
          {
            path: 'documents',
            title: 'Tài liệu',
            loadComponent: () =>
              import('./features/documents/document-list/document-list').then(
                (c) => c.DocumentList,
              ),
          },
          {
            path: 'account/change-password',
            title: 'Đổi mật khẩu',
            loadComponent: () =>
              import('./features/auth/change-password/change-password').then(
                (c) => c.ChangePassword,
              ),
          },
          {
            path: 'exams',
            title: 'Đề kiểm tra',
            loadComponent: () =>
              import('./features/exams/exam-list/exam-list').then((c) => c.ExamList),
          },
          {
            path: 'exams/:id',
            title: 'Làm bài kiểm tra',
            loadComponent: () =>
              import('./features/exams/exam-take/exam-take').then((c) => c.ExamTake),
          },

          // --- Quản trị ---
          {
            path: 'admin/schedules',
            title: 'Quản lý lịch học',
            canActivate: [adminGuard],
            loadComponent: () =>
              import('./features/admin/schedules-admin/schedules-admin').then(
                (c) => c.SchedulesAdmin,
              ),
          },
          {
            path: 'admin/documents',
            title: 'Quản lý tài liệu',
            canActivate: [adminGuard],
            loadComponent: () =>
              import('./features/admin/documents-admin/documents-admin').then(
                (c) => c.DocumentsAdmin,
              ),
          },
          {
            path: 'admin/lessons',
            title: 'Quản lý bài học HSK',
            canActivate: [adminGuard],
            loadComponent: () =>
              import('./features/admin/lessons-admin/lessons-admin').then((c) => c.LessonsAdmin),
          },
          {
            path: 'admin/lessons/import',
            title: 'Nhập bài từ thư mục',
            canActivate: [adminGuard],
            loadComponent: () =>
              import('./features/admin/lessons-admin/lesson-import').then((c) => c.LessonImport),
          },
          {
            path: 'admin/topics',
            title: 'Quản lý topic',
            canActivate: [adminGuard],
            loadComponent: () =>
              import('./features/admin/topics-admin/topics-admin').then((c) => c.TopicsAdmin),
          },
          {
            path: 'admin/grading',
            title: 'Chấm điểm',
            canActivate: [adminGuard],
            loadComponent: () =>
              import('./features/admin/grading-admin/grading-admin').then((c) => c.GradingAdmin),
          },
          {
            path: 'admin/users',
            title: 'Quản lý người dùng',
            canActivate: [adminGuard],
            loadComponent: () =>
              import('./features/admin/users-admin/users-admin').then((c) => c.UsersAdmin),
          },
          {
            path: 'admin/classes',
            title: 'Quản lý lớp học',
            canActivate: [adminGuard],
            loadComponent: () =>
              import('./features/admin/classes-admin/classes-admin').then((c) => c.ClassesAdmin),
          },
          {
            path: 'admin/classes/:id',
            title: 'Chi tiết lớp học',
            canActivate: [adminGuard],
            loadComponent: () =>
              import('./features/admin/class-detail/class-detail').then((c) => c.ClassDetail),
          },
          {
            path: 'admin/attendance-roster/:scheduleId',
            title: 'Điểm danh theo buổi',
            canActivate: [adminGuard],
            loadComponent: () =>
              import('./features/admin/attendance-roster/attendance-roster').then(
                (c) => c.AttendanceRoster,
              ),
          },
          {
            path: 'admin/exams',
            title: 'Quản lý đề kiểm tra',
            canActivate: [adminGuard],
            loadComponent: () =>
              import('./features/admin/exams-admin/exams-admin').then((c) => c.ExamsAdmin),
          },
          {
            path: 'admin/exams/:id',
            title: 'Chi tiết đề kiểm tra',
            canActivate: [adminGuard],
            loadComponent: () =>
              import('./features/admin/exam-detail/exam-detail-admin').then(
                (c) => c.ExamDetailAdmin,
              ),
          },

          // Vào link gốc → trang chủ học tập
          { path: '', redirectTo: 'home', pathMatch: 'full' },
        ],
      },
      {
        path: '',
        loadComponent: () =>
          import('./core/layout/focus-layout/focus-layout').then((c) => c.FocusLayout),
        children: [
          {
            path: 'onboarding',
            title: 'Bắt đầu',
            loadComponent: () =>
              import('./features/onboarding/onboarding').then((c) => c.Onboarding),
          },
          {
            path: 'review/session',
            title: 'Phiên ôn tập',
            loadComponent: () => import('./features/review/srs-session').then((c) => c.SrsSession),
          },
          {
            path: 'mock-tests/:id/take',
            title: 'Làm bài thi thử',
            canDeactivate: [pendingChangesGuard],
            loadComponent: () => import('./features/mock-test/mock-take').then((c) => c.MockTake),
          },
          {
            path: 'mock-tests/:id/result',
            title: 'Kết quả thi thử',
            loadComponent: () =>
              import('./features/mock-test/mock-result').then((c) => c.MockResult),
          },
          {
            path: 'learn/:lessonId/practice',
            title: 'Bài tập',
            loadComponent: () =>
              import('./features/practice/practice-screen').then((c) => c.PracticeScreen),
          },
          {
            path: 'learn/:lessonId/writing',
            title: 'Luyện viết',
            loadComponent: () =>
              import('./features/writing/writing-screen').then((c) => c.WritingScreen),
          },
          {
            path: 'learn/:lessonId/pronounce',
            title: 'Luyện phát âm',
            loadComponent: () =>
              import('./features/pronunciation/pronounce-screen').then((c) => c.PronounceScreen),
          },
        ],
      },
    ],
  },

  // Bắt lỗi các Link 404 tào lao ném ngược về trang chủ
  { path: '**', redirectTo: '' },
];
