import { CreateExamQuestionRequest } from './create-exam-question.request';

/** Câu hỏi khi nhập hàng loạt: `order` tuỳ chọn — bỏ trống thì server nối tiếp sau câu cuối của đề. */
export type ImportQuestionRequest = Omit<CreateExamQuestionRequest, 'order'> & { order?: number };

/** Khớp với ImportQuestionsDto của attendance-api (tối đa 200 câu mỗi lần). */
export interface ImportQuestionsRequest {
  questions: ImportQuestionRequest[];
}

export const MAX_IMPORT_QUESTIONS = 200;

export interface ImportQuestionsResult {
  created: number;
  questionIds: string[];
}

/** Một lỗi của lần nhập: `index` đếm từ 1 theo thứ tự câu hỏi đã gửi. */
export interface ImportQuestionError {
  index: number;
  message: string;
}
