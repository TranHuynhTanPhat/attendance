import { Exercise, Skill } from './exercise.model';
import { HskBand, Localized } from './hsk.model';

/** Một phần thi theo kỹ năng (nghe / đọc / viết) — mô phỏng cấu trúc đề thi thật. */
export interface MockSection {
  skill: Skill;
  title: Localized;
  questions: Exercise[];
}

export interface MockTest {
  schemaVersion: number;
  id: string;
  band: HskBand;
  title: Localized;
  description?: Localized;
  durationSec: number;
  /** Ngưỡng đạt (% tổng điểm). */
  passPercent: number;
  sections: MockSection[];
}

/** Dòng tóm tắt đề trong index.json. */
export interface MockTestSummary {
  id: string;
  band: HskBand;
  /** Đường dẫn tương đối dưới /content, vd "mock/hsk1-mini.json". */
  file: string;
  title: Localized;
  description?: Localized;
  durationSec: number;
  questionCount: number;
  skills: Skill[];
}

export interface SkillScore {
  skill: Skill;
  earned: number;
  max: number;
  percent: number;
}

/** Một lần làm bài thi thử đã nộp. */
export interface MockAttempt {
  id: string;
  testId: string;
  band: HskBand;
  submittedAt: number;
  /** Thời lượng cho phép và thời gian thực dùng (giây). */
  durationSec: number;
  usedSec: number;
  earned: number;
  max: number;
  percent: number;
  passed: boolean;
  bySkill: SkillScore[];
  /** Câu trả lời từng câu theo thứ tự đề (null = bỏ trống), để xem lại. */
  answers: (import('./exercise.model').Answer | null)[];
  /** true nếu hết giờ và hệ thống tự nộp. */
  auto: boolean;
}
