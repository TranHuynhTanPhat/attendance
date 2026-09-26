import { Answer, Exercise, GradeResult } from '../models/learning/exercise.model';
import { normalizeAnswer, numberedToMarked, stripTones } from '../utils/pinyin.util';

/** Chuỗi pinyin (chữ Latin có dấu, số thanh) — khác với chữ Hán. */
const isLatin = (s: string) => /^[\p{Script=Latin}\d:'\s̀-ͯ]+$/u.test(s);

/**
 * Chấm một câu trả lời. Hàm thuần dùng chung cho luyện tập và thi thử.
 * - Trắc nghiệm / nghe-chọn: đúng khi chọn đúng `answerId`.
 * - Điền từ: so sau khi chuẩn hoá (bỏ khoảng trắng/dấu câu cuối, ni3→nǐ). Với `toneless`, đáp án pinyin
 *   được chấp nhận dù thiếu/sai dấu thanh; đáp án chữ Hán luôn phải khớp chính xác.
 * - Sắp xếp câu: đúng khi thứ tự token khớp `answer`.
 * - Nối cặp: đúng khi MỌI cặp nối đúng (không có điểm từng phần); đúng/sai: khớp `answer`.
 * Câu trả lời sai dạng (vd trả lời text cho câu trắc nghiệm) luôn bị tính sai, không ném lỗi.
 */
export function gradeExercise(exercise: Exercise, answer: Answer): GradeResult {
  switch (exercise.type) {
    case 'mc':
    case 'listen': {
      const right = exercise.options.find((o) => o.id === exercise.answerId);
      return {
        correct: answer.k === 'choice' && answer.id === exercise.answerId,
        expected: right?.text ?? '',
      };
    }
    case 'fill-in': {
      const expected = exercise.accepted[0] ?? '';
      if (answer.k !== 'text') return { correct: false, expected };
      const typed = normalizeAnswer(numberedToMarked(answer.v));
      if (!typed) return { correct: false, expected };

      const correct = exercise.accepted.some((candidate) => {
        const target = normalizeAnswer(candidate);
        if (typed === target) return true;
        return (
          !!exercise.toneless && isLatin(candidate) && stripTones(typed) === stripTones(candidate)
        );
      });
      return { correct, expected };
    }
    case 'order': {
      const expected = exercise.answer.join('');
      const correct =
        answer.k === 'order' &&
        answer.tokens.length === exercise.answer.length &&
        answer.tokens.every((token, i) => token === exercise.answer[i]);
      return { correct, expected };
    }
    case 'matching': {
      const expected = exercise.pairs.map((p) => `${p.left} — ${p.right}`).join('；');
      const correct =
        answer.k === 'pairs' &&
        answer.pairs.length === exercise.pairs.length &&
        answer.pairs.every((right, i) => right === exercise.pairs[i].right);
      return { correct, expected };
    }
    case 'true-false':
      return {
        correct: answer.k === 'bool' && answer.v === exercise.answer,
        expected: exercise.answer ? '✓' : '✗',
      };
  }
}
