import {
  type LucideIcon,
  LucideAward,
  LucideBookOpen,
  LucideBookOpenText,
  LucideCalendar,
  LucideChartLine,
  LucideClipboardCheck,
  LucideFileQuestionMark,
  LucideGraduationCap,
  LucideHistory,
  LucideHouse,
  LucideLayers,
  LucideListChecks,
  LucideRoute,
  LucideTimer,
  LucideUserPlus,
  LucideUsers,
} from '@lucide/angular';
import { I18nKey } from '../i18n/dict.vi';

export interface NavItem {
  path: string;
  label: I18nKey;
  icon: LucideIcon;
}

export interface NavGroup {
  id: 'learn' | 'classroom' | 'admin';
  title: I18nKey;
  items: NavItem[];
  adminOnly?: boolean;
}

/** Nav dạng dữ liệu: sidebar (desktop) và drawer (mobile) cùng dựng từ đây. */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'learn',
    title: 'nav.group.learn',
    items: [
      { path: '/home', label: 'nav.home', icon: LucideHouse },
      { path: '/learn', label: 'nav.learn', icon: LucideRoute },
      { path: '/practice', label: 'nav.practice', icon: LucideListChecks },
      { path: '/review', label: 'nav.review', icon: LucideLayers },
      { path: '/mock-tests', label: 'nav.mock', icon: LucideTimer },
      { path: '/stats', label: 'nav.stats', icon: LucideChartLine },
    ],
  },
  {
    id: 'classroom',
    title: 'nav.group.classroom',
    items: [
      { path: '/attendance/check-in', label: 'nav.checkIn', icon: LucideClipboardCheck },
      { path: '/attendance/history', label: 'nav.attendanceHistory', icon: LucideHistory },
      { path: '/points', label: 'nav.points', icon: LucideAward },
      { path: '/schedules', label: 'nav.schedules', icon: LucideCalendar },
      { path: '/documents', label: 'nav.documents', icon: LucideBookOpen },
      { path: '/exams', label: 'nav.exams', icon: LucideFileQuestionMark },
    ],
  },
  {
    id: 'admin',
    title: 'nav.group.admin',
    adminOnly: true,
    items: [
      { path: '/admin/schedules', label: 'nav.admin.schedules', icon: LucideCalendar },
      { path: '/admin/lessons', label: 'nav.admin.lessons', icon: LucideBookOpenText },
      { path: '/admin/documents', label: 'nav.admin.documents', icon: LucideBookOpen },
      { path: '/admin/topics', label: 'nav.admin.topics', icon: LucideGraduationCap },
      { path: '/admin/grading', label: 'nav.admin.grading', icon: LucideAward },
      { path: '/admin/users', label: 'nav.admin.users', icon: LucideUserPlus },
      { path: '/admin/classes', label: 'nav.admin.classes', icon: LucideUsers },
      { path: '/admin/exams', label: 'nav.admin.exams', icon: LucideFileQuestionMark },
    ],
  },
];

/** 4 tab học ở thanh dưới trên mobile; ô thứ 5 là "Menu" mở drawer. */
export const BOTTOM_TABS: NavItem[] = [
  { path: '/home', label: 'nav.home', icon: LucideHouse },
  { path: '/learn', label: 'nav.learn', icon: LucideRoute },
  { path: '/review', label: 'nav.review', icon: LucideLayers },
  { path: '/mock-tests', label: 'nav.mockShort', icon: LucideTimer },
];
