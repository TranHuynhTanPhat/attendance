import { GrammarPoint } from '../models/learning/content.model';
import { MultipleChoiceExercise } from '../models/learning/exercise.model';
import {
  Tone,
  numberedToMarked,
  stripTones,
  syllablesOf,
  toneOf,
  tokenizePinyin,
} from '../utils/pinyin.util';

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Dịch thanh 1→2→3→4→1 (`delta` bước); thanh nhẹ coi như đang ở "vị trí 0" trước khi dịch. */
function shiftTone(tone: Tone, delta: number): Tone {
  const base = tone === 5 ? 0 : tone - 1;
  return (((((base + delta) % 4) + 4) % 4) + 1) as Tone;
}

/**
 * Đổi thanh của MỘT âm tiết (âm tiết có thanh 1–4 ĐẦU TIÊN; toàn thanh nhẹ thì lấy âm tiết đầu) để tạo
 * một cách đọc SAI nhưng gần đúng — kiểu nhiễu quen thuộc khi luyện nghe/đọc thanh điệu.
 */
function retonedVariant(pinyin: string, delta: number): string {
  const syllables = syllablesOf(pinyin);
  if (syllables.length === 0) return pinyin;
  let target = syllables.findIndex((s) => toneOf(s) !== 5);
  if (target < 0) target = 0;

  let index = -1;
  return tokenizePinyin(pinyin)
    .map((token) => {
      if (!token.syllable) return token.text;
      index++;
      if (index !== target) return token.text;
      const newTone = shiftTone(toneOf(token.text), delta);
      return numberedToMarked(`${stripTones(token.text)}${newTone}`);
    })
    .join('');
}

/** Đến 2 lựa chọn nhiễu khác đáp án đúng và khác nhau; ít hơn nếu pinyin quá ngắn để tạo đủ biến thể. */
function distractorPinyins(correct: string, count: number): string[] {
  const seen = new Set([correct]);
  const out: string[] = [];
  for (let delta = 1; delta <= 3 && out.length < count; delta++) {
    const variant = retonedVariant(correct, delta);
    if (!seen.has(variant)) {
      seen.add(variant);
      out.push(variant);
    }
  }
  return out;
}

/**
 * Dựng bộ câu hỏi "Luyện tập" cho khối Ngữ pháp: mỗi điểm ngữ pháp một câu trắc nghiệm, lấy ví dụ DỄ
 * NHẤT của điểm đó, hỏi cách đọc đúng — lựa chọn nhiễu là pinyin bị đổi thanh ở một âm tiết.
 * Điểm không có ví dụ nào thì bỏ qua (không tạo được câu hỏi).
 */
export function buildGrammarPracticeQuestions(
  points: readonly GrammarPoint[],
  random: () => number = Math.random,
): MultipleChoiceExercise[] {
  const questions: MultipleChoiceExercise[] = [];
  for (const point of points) {
    const example = [...point.examples].sort((a, b) => a.level - b.level)[0];
    if (!example) continue;

    const correct = example.pinyin;
    const distractors = distractorPinyins(correct, 2);
    const options = shuffled(
      [correct, ...distractors].map((text, i) => ({ id: `${point.id}-${i}`, text })),
      random,
    );
    const answerId = options.find((o) => o.text === correct)?.id ?? options[0].id;

    questions.push({
      id: `${point.id}-quiz`,
      type: 'mc',
      skill: 'grammar',
      points: 1,
      stem: `"${example.hanzi}" được đọc như thế nào?`,
      options,
      answerId,
      explanation: {
        vi: `Đọc đúng: ${correct} — ${example.meaning.vi}`,
        en: `Correct reading: ${correct}${example.meaning.en ? ` — ${example.meaning.en}` : ''}`,
      },
    });
  }
  return questions;
}
