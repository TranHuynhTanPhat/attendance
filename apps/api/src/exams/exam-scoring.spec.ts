import { BadRequestException } from '@nestjs/common';
import { ExamQuestion, ExamQuestionType } from './exam-question.entity';
import { ExamQuestionOption } from './exam-question-option.entity';
import { scoreAnswers } from './exam-scoring';

const question = (
  id: string,
  type: ExamQuestionType,
  points: number | string,
): ExamQuestion => ({ id, type, points }) as unknown as ExamQuestion;

const option = (
  id: string,
  questionId: string,
  isCorrect: boolean,
): ExamQuestionOption =>
  ({ id, isCorrect, question: { id: questionId } }) as ExamQuestionOption;

describe('scoreAnswers', () => {
  const q1 = question('q1', ExamQuestionType.MULTIPLE_CHOICE, '4.00'); // pg trả decimal dạng chuỗi
  const q2 = question('q2', ExamQuestionType.MULTIPLE_CHOICE, 6);
  const qe = question('qe', ExamQuestionType.ESSAY, 10);
  const options = [
    option('q1-right', 'q1', true),
    option('q1-wrong', 'q1', false),
    option('q2-right', 'q2', true),
    option('q2-wrong', 'q2', false),
  ];

  it('chấm đúng/sai và cộng điểm trắc nghiệm (điểm decimal dạng chuỗi vẫn cộng được)', () => {
    const result = scoreAnswers([q1, q2, qe], options, [
      { questionId: 'q1', selectedOptionId: 'q1-right' },
      { questionId: 'q2', selectedOptionId: 'q2-wrong' },
      { questionId: 'qe', essayText: 'bài làm' },
    ]);
    expect(result.autoScore).toBe(4);
    expect(result.answers.map((a) => [a.isCorrect, a.score])).toEqual([
      [true, 4],
      [false, 0],
      [null, null],
    ]);
    expect(result.answers[2].essayText).toBe('bài làm');
  });

  it('câu trắc nghiệm bỏ trống tính 0 điểm, không lỗi', () => {
    const result = scoreAnswers([q1], options, [{ questionId: 'q1' }]);
    expect(result.autoScore).toBe(0);
    expect(result.answers[0]).toMatchObject({
      selectedOption: null,
      isCorrect: false,
      score: 0,
    });
  });

  it('từ chối câu trả lời không thuộc đề', () => {
    expect(() => scoreAnswers([q1], options, [{ questionId: 'nope' }])).toThrow(
      BadRequestException,
    );
  });

  it('từ chối id đáp án đúng của câu KHÁC (không được dùng lại cho mọi câu)', () => {
    expect(() =>
      scoreAnswers([q1, q2], options, [
        { questionId: 'q1', selectedOptionId: 'q2-right' },
      ]),
    ).toThrow('Đáp án được chọn không thuộc câu hỏi');
  });

  it('từ chối id đáp án không tồn tại', () => {
    expect(() =>
      scoreAnswers([q1], options, [
        { questionId: 'q1', selectedOptionId: 'ghost' },
      ]),
    ).toThrow(BadRequestException);
  });

  it('từ chối trả lời cùng một câu nhiều lần (không cộng điểm lặp)', () => {
    expect(() =>
      scoreAnswers([q1], options, [
        { questionId: 'q1', selectedOptionId: 'q1-right' },
        { questionId: 'q1', selectedOptionId: 'q1-right' },
      ]),
    ).toThrow('bị trả lời nhiều lần');
  });

  it('làm tròn tổng điểm 2 chữ số (tránh 0.1 + 0.2 = 0.30000000000000004)', () => {
    const a = question('a', ExamQuestionType.MULTIPLE_CHOICE, 0.1);
    const b = question('b', ExamQuestionType.MULTIPLE_CHOICE, 0.2);
    const result = scoreAnswers(
      [a, b],
      [option('ao', 'a', true), option('bo', 'b', true)],
      [
        { questionId: 'a', selectedOptionId: 'ao' },
        { questionId: 'b', selectedOptionId: 'bo' },
      ],
    );
    expect(result.autoScore).toBe(0.3);
  });
});
