import { Exercise } from '../models/learning/exercise.model';
import { gradeExercise } from './grading';

const base = { id: 'e', skill: 'reading' as const, explanation: { vi: 'x' }, points: 1 };

const mc: Exercise = {
  ...base,
  type: 'mc',
  stem: 'q',
  options: [
    { id: 'a', text: 'Sai' },
    { id: 'b', text: 'Đúng' },
  ],
  answerId: 'b',
};

const fill = (over: Partial<Extract<Exercise, { type: 'fill-in' }>> = {}): Exercise => ({
  ...base,
  type: 'fill-in',
  sentence: '我___好。',
  accepted: ['很', 'hěn', 'hen'],
  toneless: true,
  ...over,
});

const order: Exercise = {
  ...base,
  type: 'order',
  tokens: ['也', '好', '我', '很'],
  answer: ['我', '也', '很', '好'],
};

describe('gradeExercise', () => {
  describe('trắc nghiệm / nghe-chọn', () => {
    it('đúng khi chọn đúng đáp án, trả về nội dung đáp án để hiện khi sai', () => {
      expect(gradeExercise(mc, { k: 'choice', id: 'b' })).toEqual({
        correct: true,
        expected: 'Đúng',
      });
      expect(gradeExercise(mc, { k: 'choice', id: 'a' })).toEqual({
        correct: false,
        expected: 'Đúng',
      });
    });

    it('trả lời sai dạng thì tính sai, không ném lỗi', () => {
      expect(gradeExercise(mc, { k: 'text', v: 'b' }).correct).toBe(false);
      expect(gradeExercise(mc, { k: 'order', tokens: ['b'] }).correct).toBe(false);
    });

    it('nghe-chọn chấm giống trắc nghiệm', () => {
      const listen: Exercise = {
        ...base,
        type: 'listen',
        audio: { tts: { text: '谢谢', lang: 'zh-CN' } },
        options: mc.type === 'mc' ? mc.options : [],
        answerId: 'a',
      };
      expect(gradeExercise(listen, { k: 'choice', id: 'a' }).correct).toBe(true);
    });
  });

  describe('điền từ', () => {
    it('chấp nhận chữ Hán, pinyin có dấu, và pinyin không dấu khi toneless', () => {
      for (const v of ['很', 'hěn', 'hen', ' 很 ', '很。', 'HEN']) {
        expect(gradeExercise(fill(), { k: 'text', v }).correct, v).toBe(true);
      }
    });

    it('gõ pinyin kiểu số thanh: hen3 được đổi thành hěn (thanh 3) và khớp đáp án', () => {
      expect(gradeExercise(fill(), { k: 'text', v: 'hen3' }).correct).toBe(true);
      const strict = fill({ accepted: ['hěn'], toneless: false });
      expect(gradeExercise(strict, { k: 'text', v: 'hen3' }).correct).toBe(true);
      expect(gradeExercise(strict, { k: 'text', v: 'hen2' }).correct).toBe(false); // sai thanh
    });

    it('sai khi khác đáp án hoặc để trống', () => {
      expect(gradeExercise(fill(), { k: 'text', v: '也' }).correct).toBe(false);
      expect(gradeExercise(fill(), { k: 'text', v: '' }).correct).toBe(false);
      expect(gradeExercise(fill(), { k: 'text', v: '   ' }).correct).toBe(false);
    });

    it('không toneless thì pinyin phải đúng dấu thanh', () => {
      const strict = fill({ accepted: ['hěn'], toneless: false });
      expect(gradeExercise(strict, { k: 'text', v: 'hěn' }).correct).toBe(true);
      expect(gradeExercise(strict, { k: 'text', v: 'hen' }).correct).toBe(false);
      expect(gradeExercise(strict, { k: 'text', v: 'hèn' }).correct).toBe(false);
    });

    it('toneless KHÔNG nới lỏng đáp án chữ Hán', () => {
      const hanOnly = fill({ accepted: ['很'], toneless: true });
      expect(gradeExercise(hanOnly, { k: 'text', v: '狠' }).correct).toBe(false);
    });

    it('expected là đáp án đầu tiên', () => {
      expect(gradeExercise(fill(), { k: 'text', v: 'x' }).expected).toBe('很');
    });
  });

  describe('sắp xếp câu', () => {
    it('đúng khi thứ tự token khớp', () => {
      expect(gradeExercise(order, { k: 'order', tokens: ['我', '也', '很', '好'] })).toEqual({
        correct: true,
        expected: '我也很好',
      });
    });

    it('sai khi sai thứ tự, thiếu token, hoặc thừa token', () => {
      expect(gradeExercise(order, { k: 'order', tokens: ['也', '我', '很', '好'] }).correct).toBe(
        false,
      );
      expect(gradeExercise(order, { k: 'order', tokens: ['我', '也', '很'] }).correct).toBe(false);
      expect(
        gradeExercise(order, { k: 'order', tokens: ['我', '也', '很', '好', '好'] }).correct,
      ).toBe(false);
    });
  });
});

describe('gradeExercise — nối cặp và đúng/sai', () => {
  const matching: Exercise = {
    ...base,
    type: 'matching',
    pairs: [
      { left: '你', right: 'bạn' },
      { left: '我', right: 'tôi' },
    ],
  };
  const trueFalse: Exercise = {
    ...base,
    type: 'true-false',
    statement: '你 nghĩa là "bạn"',
    answer: true,
  };

  it('nối cặp: đúng chỉ khi MỌI cặp đúng, không có điểm từng phần', () => {
    expect(gradeExercise(matching, { k: 'pairs', pairs: ['bạn', 'tôi'] }).correct).toBe(true);
    expect(gradeExercise(matching, { k: 'pairs', pairs: ['tôi', 'bạn'] }).correct).toBe(false);
    expect(gradeExercise(matching, { k: 'pairs', pairs: ['bạn'] }).correct).toBe(false);
    expect(gradeExercise(matching, { k: 'pairs', pairs: ['bạn', 'tôi'] }).expected).toBe(
      '你 — bạn；我 — tôi',
    );
  });

  it('đúng/sai: khớp answer; sai dạng câu trả lời thì sai', () => {
    expect(gradeExercise(trueFalse, { k: 'bool', v: true }).correct).toBe(true);
    expect(gradeExercise(trueFalse, { k: 'bool', v: false }).correct).toBe(false);
    expect(gradeExercise(trueFalse, { k: 'choice', id: 'a' }).correct).toBe(false);
  });
});
