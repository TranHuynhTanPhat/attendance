import { Localized } from './hsk.model';
import type { AudioRef } from './content.model';

export type Skill = 'listening' | 'reading' | 'writing';

/** Trường chung của mọi dạng bài tập. */
interface ExerciseBase {
  id: string;
  skill: Skill;
  explanation: Localized;
  points: number;
}

export interface ExerciseOption {
  id: string;
  text?: string;
  /** Đáp án dạng ảnh (dùng cho nghe-chọn với từ vựng cụ thể). */
  imageUrl?: string;
}

/** Trắc nghiệm: nút lựa chọn to, xếp dọc trên mobile. */
export interface MultipleChoiceExercise extends ExerciseBase {
  type: 'mc';
  stem: string;
  options: ExerciseOption[];
  answerId: string;
}

/** Điền từ: có gợi ý pinyin; `accepted` là các đáp án chấp nhận được. */
export interface FillInExercise extends ExerciseBase {
  type: 'fill-in';
  /** Câu có chỗ trống đánh dấu bằng "___". */
  sentence: string;
  pinyinHint?: string;
  accepted: string[];
  /** true: bỏ qua dấu thanh khi so đáp án gõ bằng pinyin. */
  toneless?: boolean;
}

/** Sắp xếp câu: kéo-thả (hoặc chạm) các từ/cụm từ vào đúng thứ tự. */
export interface SentenceOrderExercise extends ExerciseBase {
  type: 'order';
  tokens: string[];
  answer: string[];
}

/** Nghe-chọn: nút phát to ở giữa, chọn đáp án. */
export interface ListeningChoiceExercise extends ExerciseBase {
  type: 'listen';
  audio: AudioRef;
  options: ExerciseOption[];
  answerId: string;
}

export type Exercise =
  MultipleChoiceExercise | FillInExercise | SentenceOrderExercise | ListeningChoiceExercise;

export type ExerciseType = Exercise['type'];

/** Câu trả lời của người học, theo dạng bài. */
export type Answer =
  { k: 'choice'; id: string } | { k: 'text'; v: string } | { k: 'order'; tokens: string[] };

export interface GradeResult {
  correct: boolean;
  /** Đáp án đúng ở dạng chuỗi để hiển thị khi trả lời sai. */
  expected: string;
}
