import { I18nKey } from '../i18n/dict.vi';
import { Exercise, GradeResult, Skill } from '../models/learning/exercise.model';
import { Localized } from '../models/learning/hsk.model';
import { MockTest, SkillScore } from '../models/learning/mock-test.model';

export const SKILLS: readonly Skill[] = ['listening', 'reading', 'writing'];

export const SKILL_LABEL: Record<Skill, I18nKey> = {
  listening: 'mock.skill.listening',
  reading: 'mock.skill.reading',
  writing: 'mock.skill.writing',
};

/** Thời gian còn lại (ms) tính từ mốc kết thúc CỐ ĐỊNH — không cộng dồn từng tick nên không bị trôi. */
export function remainingMs(endsAt: number, now: number): number {
  return Math.max(0, endsAt - now);
}

/** Đồng hồ đếm ngược: 'm:ss' (dưới 1 giờ) hoặc 'h:mm:ss'. Làm tròn LÊN để không hiện 0:00 khi còn vài trăm ms. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Trải phẳng đề thành danh sách câu theo thứ tự các phần, kèm tên phần của TỪNG câu. */
export function flattenTest(test: MockTest): { exercises: Exercise[]; sections: Localized[] } {
  const exercises: Exercise[] = [];
  const sections: Localized[] = [];
  for (const section of test.sections) {
    for (const question of section.questions) {
      exercises.push(question);
      sections.push(section.title);
    }
  }
  return { exercises, sections };
}

export interface AttemptScore {
  earned: number;
  max: number;
  percent: number;
  bySkill: SkillScore[];
}

/**
 * Tính điểm bài thi thử: tổng điểm và phân tích THEO KỸ NĂNG (nghe/đọc/viết), không chỉ điểm tổng.
 * Câu đúng được `points`; câu bỏ trống hay sai được 0. Chỉ liệt kê kỹ năng có xuất hiện trong đề.
 */
export function scoreAttempt(
  exercises: readonly Exercise[],
  results: readonly GradeResult[],
): AttemptScore {
  const bySkill = new Map<Skill, { earned: number; max: number }>();
  let earned = 0;
  let max = 0;

  exercises.forEach((exercise, i) => {
    const got = results[i]?.correct ? exercise.points : 0;
    earned += got;
    max += exercise.points;
    // Phần thi thử chỉ có Nghe – Đọc – Viết; kỹ năng khác (nói/ngữ pháp) chỉ có ở bài học, không tính vào đây.
    const skill = exercise.skill as Skill;
    if (!SKILLS.includes(skill)) return;
    const cell = bySkill.get(skill) ?? { earned: 0, max: 0 };
    cell.earned += got;
    cell.max += exercise.points;
    bySkill.set(skill, cell);
  });

  const percentOf = (e: number, m: number) => (m === 0 ? 0 : Math.round((e / m) * 100));
  return {
    earned,
    max,
    percent: percentOf(earned, max),
    bySkill: SKILLS.filter((s) => bySkill.has(s)).map((skill) => {
      const cell = bySkill.get(skill) as { earned: number; max: number };
      return {
        skill,
        earned: cell.earned,
        max: cell.max,
        percent: percentOf(cell.earned, cell.max),
      };
    }),
  };
}
