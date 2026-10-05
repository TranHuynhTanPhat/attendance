import {
  LucideBookText,
  LucideHeadphones,
  LucideLightbulb,
  LucideMic,
  LucidePenLine,
  type LucideIcon,
} from '@lucide/angular';
import { I18nKey } from '../../core/i18n/dict.vi';
import { ExerciseSkill } from '../../core/models/learning/exercise.model';

export const SKILL_ICON: Record<ExerciseSkill, LucideIcon> = {
  reading: LucideBookText,
  listening: LucideHeadphones,
  writing: LucidePenLine,
  speaking: LucideMic,
  grammar: LucideLightbulb,
};

export const SKILL_LABEL: Record<ExerciseSkill, I18nKey> = {
  reading: 'ex.skill.reading',
  listening: 'ex.skill.listening',
  writing: 'ex.skill.writing',
  speaking: 'ex.skill.speaking',
  grammar: 'ex.skill.grammar',
};
