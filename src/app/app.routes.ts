import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
    // Tuyến đường (Route) Public cho trang Đăng Nhập
    {
        path: 'login',
        title: 'Đăng nhập',
        loadComponent: () =>
            import('./features/auth/login/login').then((c) => c.Login),
    },

    // Các Route bọc trong Layout chính (Cần đăng nhập mới thấy)
    {
        path: '',
        canActivate: [authGuard],
        loadComponent: () =>
            import('./core/layout/main-layout/main-layout').then((c) => c.MainLayout),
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
                    import('./features/attendance/attendance-history/attendance-history').then((c) => c.AttendanceHistory),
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

            // Auto-redirect tới trang kiểm tra điểm danh nếu user vô link gốc localhost:4200/
            { path: '', redirectTo: 'attendance/check-in', pathMatch: 'full' },
        ],
    },

    // Bắt lỗi các Link 404 tào lao ném ngược về trang chủ
    { path: '**', redirectTo: '' },
];
