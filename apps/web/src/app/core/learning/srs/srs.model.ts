export type Rating = 'again' | 'hard' | 'good' | 'easy';
export const RATINGS: readonly Rating[] = ['again', 'hard', 'good', 'easy'];

/** new: chưa học · learning: đang qua các bước ngắn · review: đã thuộc, lặp theo ngày · relearning: quên, học lại. */
export type SrsState = 'new' | 'learning' | 'review' | 'relearning';

export interface SrsCard {
  wordId: string;
  state: SrsState;
  /** Chỉ số bước hiện tại trong learning/relearning. */
  step: number;
  /** Hệ số giãn cách (mặc định 2.5). Chừa sẵn để chuyển sang FSRS về sau. */
  ease: number;
  intervalDays: number;
  /** Epoch ms đến hạn ôn. */
  due: number;
  reps: number;
  lapses: number;
  last?: number;
}

/** Tham số thuật toán, mô phỏng mặc định của Anki (SM-2 có bước học). */
export interface SrsConfig {
  learningStepsMin: number[];
  relearningStepsMin: number[];
  graduatingIntervalDays: number;
  easyIntervalDays: number;
  startingEase: number;
  minEase: number;
  easyBonus: number;
  hardFactor: number;
  intervalModifier: number;
  maxIntervalDays: number;
  /** Khoảng lặp mới sau khi quên = khoảng cũ × hệ số này (tối thiểu 1 ngày). */
  lapseIntervalFactor: number;
  /** Số lần quên để coi là "từ hay quên". */
  leechThreshold: number;
}

export const DEFAULT_SRS_CONFIG: SrsConfig = {
  learningStepsMin: [1, 10],
  relearningStepsMin: [10],
  graduatingIntervalDays: 1,
  easyIntervalDays: 4,
  startingEase: 2.5,
  minEase: 1.3,
  easyBonus: 1.3,
  hardFactor: 1.2,
  intervalModifier: 1,
  maxIntervalDays: 365,
  lapseIntervalFactor: 0,
  leechThreshold: 3,
};

export type SessionScope = 'due' | 'new' | 'leeches';
