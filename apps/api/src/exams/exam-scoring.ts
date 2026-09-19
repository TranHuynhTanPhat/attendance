import { BadRequestException } from '@nestjs/common';
import { ExamQuestion, ExamQuestionType } from './exam-question.entity';
import { ExamQuestionOption } from './exam-question-option.entity';
import { SubmitExamAnswerDto } from './dto/submit-exam.dto';

/** Một câu trả lời đã kiểm tra và chấm xong, sẵn sàng ghi vào `exam_answers`. */
export interface ScoredAnswer {
  question: ExamQuestion;
  selectedOption: ExamQuestionOption | null;
  essayText: string | null;
  isCorrect: boolean | null;
  score: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Kiểm tra TOÀN BỘ bài làm rồi tự chấm phần trắc nghiệm. Hàm thuần: ném `BadRequestException` khi
 * bài làm sai, KHÔNG ghi gì — nhờ vậy `submit()` chỉ chạm DB sau khi mọi thứ đã hợp lệ.
 *
 * `options` phải nạp kèm `question` để biết đáp án thuộc câu nào (chặn dùng lại id đáp án đúng của câu khác).
 */
export function scoreAnswers(
  questions: readonly ExamQuestion[],
  options: readonly ExamQuestionOption[],
  answers: readonly SubmitExamAnswerDto[],
): { answers: ScoredAnswer[]; autoScore: number } {
  const questionById = new Map(questions.map((q) => [q.id, q]));
  const optionById = new Map(options.map((o) => [o.id, o]));
  const seen = new Set<string>();

  let autoScore = 0;
  const scored: ScoredAnswer[] = [];
  for (const answer of answers) {
    const question = questionById.get(answer.questionId);
    if (!question) {
      throw new BadRequestException(
        'Có câu trả lời không thuộc đề kiểm tra này',
      );
    }
    if (seen.has(question.id)) {
      throw new BadRequestException('Có câu hỏi bị trả lời nhiều lần');
    }
    seen.add(question.id);

    if (question.type === ExamQuestionType.MULTIPLE_CHOICE) {
      let selectedOption: ExamQuestionOption | null = null;
      if (answer.selectedOptionId) {
        selectedOption = optionById.get(answer.selectedOptionId) ?? null;
        if (!selectedOption || selectedOption.question.id !== question.id) {
          throw new BadRequestException(
            'Đáp án được chọn không thuộc câu hỏi tương ứng',
          );
        }
      }
      const isCorrect = !!selectedOption?.isCorrect;
      const score = isCorrect ? Number(question.points) : 0;
      autoScore += score;
      scored.push({
        question,
        selectedOption,
        essayText: null,
        isCorrect,
        score,
      });
    } else {
      scored.push({
        question,
        selectedOption: null,
        essayText: answer.essayText ?? '',
        isCorrect: null,
        score: null,
      });
    }
  }
  return { answers: scored, autoScore: round2(autoScore) };
}
