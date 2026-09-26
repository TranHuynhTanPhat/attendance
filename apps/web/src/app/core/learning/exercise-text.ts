import { Exercise } from '../models/learning/exercise.model';

/** Mô tả ngắn của một đề (dùng ở màn xem lại câu sai). */
export function exercisePrompt(exercise: Exercise): string {
  switch (exercise.type) {
    case 'mc':
      return exercise.stem;
    case 'fill-in':
      return exercise.sentence;
    case 'order':
      return exercise.tokens.join(' / ');
    case 'listen':
      return exercise.audio.tts?.text ?? '🔊';
    case 'matching':
      return exercise.pairs.map((p) => p.left).join(' / ');
    case 'true-false':
      return exercise.statement;
  }
}

export const hasHan = (text: string): boolean => /\p{Script=Han}/u.test(text);
