import { Localized } from '../models/learning/hsk.model';
import { Word } from '../models/learning/content.model';

export interface VocabRecallOption {
  id: string;
  meaning: Localized;
}

/** Một câu hỏi "nhớ lại": cho một từ đã học, chọn đúng nghĩa trong các lựa chọn. */
export interface VocabRecallQuestion {
  word: Word;
  /** Đã xáo, luôn chứa đúng một lựa chọn đúng (`id === word.id`). */
  options: VocabRecallOption[];
  correctId: string;
}

const MAX_OPTIONS = 3;

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Dựng bộ câu hỏi "Nghĩa là gì?" cho phần Nhớ lại (sau Học) của Từ vựng: mỗi từ một câu, nghĩa nhiễu lấy
 * từ CÁC TỪ KHÁC trong cùng bài (loại các nghĩa trùng chữ với đáp án đúng để tránh 2 lựa chọn giống hệt).
 * Bài chỉ có 1 từ thì câu hỏi đó không có lựa chọn nhiễu — hiển thị vẫn hợp lệ (chỉ có đáp án đúng).
 */
export function buildVocabRecallQuestions(
  words: readonly Word[],
  random: () => number = Math.random,
): VocabRecallQuestion[] {
  return words.map((word) => {
    const pool = words.filter((w) => w.id !== word.id && w.meaning.vi !== word.meaning.vi);
    const distractors = shuffled(pool, random).slice(0, MAX_OPTIONS - 1);
    const options = shuffled([word, ...distractors], random).map((w) => ({
      id: w.id,
      meaning: w.meaning,
    }));
    return { word, options, correctId: word.id };
  });
}
