export interface GradeExamAnswerRequest {
  answerId: string;
  score: number;
}

/** Khớp với GradeExamDto của attendance-api. */
export interface GradeExamRequest {
  scores: GradeExamAnswerRequest[];
}
