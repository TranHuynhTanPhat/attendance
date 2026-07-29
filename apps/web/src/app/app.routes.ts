import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { adminGuard } from './core/auth/admin.guard';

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

  // Các Route bọc trong Layout chính (Cần đăng nhập mới thấy)
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./core/layout/main-layout/main-layout').then((c) => c.MainLayout),
    children: [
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
          import('./features/points/point-dashboard/point-dashboard').then((c) => c.PointDashboard),
      },
      {
        path: 'schedules',
        title: 'Lịch học',
        loadComponent: () =>
          import('./features/schedules/schedule-list/schedule-list').then((c) => c.ScheduleList),
      },
      {
        path: 'documents',
        title: 'Tài liệu',
        loadComponent: () =>
          import('./features/documents/document-list/document-list').then((c) => c.DocumentList),
      },
      {
        path: 'account/change-password',
        title: 'Đổi mật khẩu',
        loadComponent: () =>
          import('./features/auth/change-password/change-password').then((c) => c.ChangePassword),
      },
      {
        path: 'admin/schedules',
        title: 'Quản lý lịch học',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/schedules-admin/schedules-admin').then((c) => c.SchedulesAdmin),
      },
      {
        path: 'admin/documents',
        title: 'Quản lý tài liệu',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/documents-admin/documents-admin').then((c) => c.DocumentsAdmin),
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
        path: 'admin/classes',
        title: 'Quản lý lớp học',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/classes-admin/classes-admin').then((c) => c.ClassesAdmin),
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
        path: 'exams',
        title: 'Đề kiểm tra',
        loadComponent: () =>
          import('./features/exams/exam-list/exam-list').then((c) => c.ExamList),
      },
      {
        path: 'exams/:id',
        title: 'Làm bài kiểm tra',
        loadComponent: () => import('./features/exams/exam-take/exam-take').then((c) => c.ExamTake),
      },

      // Auto-redirect tới trang kiểm tra điểm danh nếu user vô link gốc localhost:4200/
      { path: '', redirectTo: 'attendance/check-in', pathMatch: 'full' },
    ],
  },

  // Bắt lỗi các Link 404 tào lao ném ngược về trang chủ
  { path: '**', redirectTo: '' },
];
