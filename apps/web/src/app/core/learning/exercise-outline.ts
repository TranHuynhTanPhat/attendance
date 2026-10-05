import { ExerciseSection } from '../models/learning/content.model';
import { Localized } from '../models/learning/hsk.model';
import { Exercise, ExerciseSkill, ExerciseType } from '../models/learning/exercise.model';
import { exercisePrompt } from './exercise-text';

export interface OutlineItem {
  id: string;
  type: ExerciseType;
  skill: ExerciseSkill;
  prompt: string;
}

/** Một nhóm câu trong danh sách bài tập: một phần của bài, hoặc "các câu còn lại" (không thuộc phần nào). */
export interface OutlineGroup {
  /** Id phần; null cho nhóm gộp các câu không thuộc phần nào (hoặc bài không chia phần). */
  sectionId: string | null;
  title?: Localized;
  instructions?: Localized;
  items: OutlineItem[];
}

/**
 * Danh sách bài tập của một bài, nhóm theo phần (giữ thứ tự câu trong phần). Câu không thuộc phần nào dồn vào một
 * nhóm cuối (`sectionId: null`); itemIds trỏ tới câu không tồn tại bị bỏ qua; phần rỗng bị bỏ.
 */
export function buildExerciseOutline(
  items: Exercise[],
  sections: ExerciseSection[] = [],
): OutlineGroup[] {
  const byId = new Map(items.map((e) => [e.id, e]));
  const used = new Set<string>();
  const toItem = (e: Exercise): OutlineItem => ({
    id: e.id,
    type: e.type,
    skill: e.skill,
    prompt: exercisePrompt(e),
  });

  const groups: OutlineGroup[] = [];
  for (const section of sections) {
    const members = section.itemIds
      .map((id) => byId.get(id))
      .filter((e): e is Exercise => !!e && !used.has(e.id));
    if (members.length === 0) continue;
    members.forEach((e) => used.add(e.id));
    groups.push({
      sectionId: section.id,
      title: section.title,
      instructions: section.instructions,
      items: members.map(toItem),
    });
  }

  const rest = items.filter((e) => !used.has(e.id));
  if (rest.length > 0) groups.push({ sectionId: null, items: rest.map(toItem) });
  return groups;
}
