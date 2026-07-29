export interface SubmitExamAnswerRequest {
  questionId: string;
  selectedOptionId?: string;
  essayText?: string;
}

/** Khớp với SubmitExamDto của attendance-api. */
export interface SubmitExamRequest {
  answers: SubmitExamAnswerRequest[];
}
