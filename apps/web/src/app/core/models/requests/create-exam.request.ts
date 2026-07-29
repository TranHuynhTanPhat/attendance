/** Khớp với CreateExamDto của attendance-api. */
export interface CreateExamRequest {
  title: string;
  description?: string;
  classId: string;
  topicIds: string[];
  openAt?: string;
  closeAt?: string;
}
