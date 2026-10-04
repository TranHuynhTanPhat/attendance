import { Localized } from './hsk.model';
import type { AudioRef } from './content.model';

/** Kỹ năng của một phần thi thử (Nghe – Đọc – Viết). */
export type Skill = 'listening' | 'reading' | 'writing';

/** Kỹ năng gắn với một bài tập trong bài học (schema HSK mở rộng thêm nói và ngữ pháp). */
export type ExerciseSkill = Skill | 'speaking' | 'grammar';

/** Trường chung của mọi dạng bài tập. */
interface ExerciseBase {
  id: string;
  skill: ExerciseSkill;
  explanation: Localized;
  points: number;
  /** Ảnh đề bài của riêng câu này — `parseLesson` điền từ `image` (khoá trong `media.images`) khi ảnh đã có URL. */
  imageUrl?: string;
  imageAlt?: string;
}

export interface ExerciseOption {
  id: string;
  text?: string;
  /** Đáp án dạng ảnh (chọn hình A–F) — `parseLesson` điền từ `image` (khoá ảnh). */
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
  /** `fileUrl` (schema) được `parseLesson` chuyển thành `audio.url`; `tts` luôn là đường lùi. */
  audio: AudioRef & { fileUrl?: string | null };
  options: ExerciseOption[];
  answerId: string;
}

/** Nối cặp: cột trái cố định, cột phải do trình render xáo (dữ liệu không lưu sẵn xáo). */
export interface MatchingExercise extends ExerciseBase {
  type: 'matching';
  pairs: { left: string; right: string }[];
}

/** Đúng/sai: một mệnh đề, chọn Đúng hoặc Sai. */
export interface TrueFalseExercise extends ExerciseBase {
  type: 'true-false';
  statement: string;
  answer: boolean;
}

export type Exercise =
  | MultipleChoiceExercise
  | FillInExercise
  | SentenceOrderExercise
  | ListeningChoiceExercise
  | MatchingExercise
  | TrueFalseExercise;

export type ExerciseType = Exercise['type'];

/** Câu trả lời của người học, theo dạng bài. */
export type Answer =
  | { k: 'choice'; id: string }
  | { k: 'text'; v: string }
  | { k: 'order'; tokens: string[] }
  /** Nối cặp: `pairs[i]` là mục cột phải đã nối với mục cột trái thứ i (đúng thứ tự `exercise.pairs`). */
  | { k: 'pairs'; pairs: string[] }
  | { k: 'bool'; v: boolean };

export interface GradeResult {
  correct: boolean;
  /** Đáp án đúng ở dạng chuỗi để hiển thị khi trả lời sai. */
  expected: string;
}
