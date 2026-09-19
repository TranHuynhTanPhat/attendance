import { I18nKey } from '../i18n/dict.vi';

/** Số liệu đầu vào để xét huy hiệu (suy ra từ tiến độ, không lưu riêng). */
export interface BadgeContext {
  /** Streak dài nhất từng đạt (huy hiệu không mất khi chuỗi đứt). */
  streakBest: number;
  wordsLearned: number;
  reviews: number;
  blocksDone: number;
  lessonsDone: number;
  mockAttempts: number;
  mockPassed: number;
}

export type BadgeIcon =
  'footprints' | 'flame' | 'book' | 'repeat' | 'graduation' | 'timer' | 'trophy';

export interface BadgeDef {
  id: string;
  icon: BadgeIcon;
  title: I18nKey;
  description: I18nKey;
  /** Giá trị cần đạt. Mọi điều kiện đều dạng "đếm tới ngưỡng" nên tiến độ = value/target. */
  target: number;
  value(ctx: BadgeContext): number;
}

export interface BadgeState {
  def: BadgeDef;
  value: number;
  earned: boolean;
  /** 0–100, để hiện tiến độ tới huy hiệu chưa đạt. */
  percent: number;
}

export const BADGES: readonly BadgeDef[] = [
  {
    id: 'first-step',
    icon: 'footprints',
    title: 'badge.firstStep.title',
    description: 'badge.firstStep.desc',
    target: 1,
    value: (c) => c.blocksDone,
  },
  {
    id: 'streak-3',
    icon: 'flame',
    title: 'badge.streak3.title',
    description: 'badge.streak3.desc',
    target: 3,
    value: (c) => c.streakBest,
  },
  {
    id: 'streak-7',
    icon: 'flame',
    title: 'badge.streak7.title',
    description: 'badge.streak7.desc',
    target: 7,
    value: (c) => c.streakBest,
  },
  {
    id: 'streak-30',
    icon: 'flame',
    title: 'badge.streak30.title',
    description: 'badge.streak30.desc',
    target: 30,
    value: (c) => c.streakBest,
  },
  {
    id: 'words-10',
    icon: 'book',
    title: 'badge.words10.title',
    description: 'badge.words10.desc',
    target: 10,
    value: (c) => c.wordsLearned,
  },
  {
    id: 'words-50',
    icon: 'book',
    title: 'badge.words50.title',
    description: 'badge.words50.desc',
    target: 50,
    value: (c) => c.wordsLearned,
  },
  {
    id: 'words-100',
    icon: 'book',
    title: 'badge.words100.title',
    description: 'badge.words100.desc',
    target: 100,
    value: (c) => c.wordsLearned,
  },
  {
    id: 'reviews-100',
    icon: 'repeat',
    title: 'badge.reviews100.title',
    description: 'badge.reviews100.desc',
    target: 100,
    value: (c) => c.reviews,
  },
  {
    id: 'lesson-done',
    icon: 'graduation',
    title: 'badge.lessonDone.title',
    description: 'badge.lessonDone.desc',
    target: 1,
    value: (c) => c.lessonsDone,
  },
  {
    id: 'mock-first',
    icon: 'timer',
    title: 'badge.mockFirst.title',
    description: 'badge.mockFirst.desc',
    target: 1,
    value: (c) => c.mockAttempts,
  },
  {
    id: 'mock-pass',
    icon: 'trophy',
    title: 'badge.mockPass.title',
    description: 'badge.mockPass.desc',
    target: 1,
    value: (c) => c.mockPassed,
  },
];

export function evaluateBadges(ctx: BadgeContext): BadgeState[] {
  return BADGES.map((def) => {
    const value = def.value(ctx);
    return {
      def,
      value,
      earned: value >= def.target,
      percent: Math.min(100, Math.round((value / def.target) * 100)),
    };
  });
}
