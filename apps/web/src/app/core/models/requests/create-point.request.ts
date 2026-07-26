/** Khớp với CreatePointDto của attendance-api. */
export interface CreatePointRequest {
  userId: string;
  topicId: string;
  score: number;
  note?: string;
}
