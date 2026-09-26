import { Word } from '../models/learning/content.model';
import { Localized } from '../models/learning/hsk.model';

/** Một câu "nhận diện chữ": cho pinyin + nghĩa, chọn đúng chữ Hán trong các lựa chọn. */
export interface IdentifyQuestion {
  char: string;
  pinyin: string;
  meaning: Localized;
  options: string[];
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Dựng câu hỏi chế độ `identify` của khối luyện viết: chỉ những chữ trùng đúng một TỪ MỘT CHỮ trong từ vựng mới có
 * pinyin + nghĩa để hỏi (chữ nằm trong từ nhiều chữ thì pinyin/nghĩa của cả từ không trả lời cho riêng chữ đó).
 * Lựa chọn nhiễu lấy từ các chữ khác của bài và các từ một chữ khác; cần tối thiểu 2 lựa chọn.
 */
export function buildIdentifyQuestions(
  chars: readonly string[],
  words: readonly Word[],
  random: () => number = Math.random,
): IdentifyQuestion[] {
  const single = new Map<string, Word>();
  for (const word of words) if ([...word.hanzi].length === 1) single.set(word.hanzi, word);

  const pool = [...new Set([...chars, ...single.keys()])];
  const questions: IdentifyQuestion[] = [];
  for (const char of chars) {
    const word = single.get(char);
    if (!word) continue;
    const distractors = shuffled(
      pool.filter((c) => c !== char),
      random,
    ).slice(0, 3);
    if (distractors.length === 0) continue;
    questions.push({
      char,
      pinyin: word.pinyin,
      meaning: word.meaning,
      options: shuffled([char, ...distractors], random),
    });
  }
  return questions;
}
