import { Topic } from './topic.model';
import { User } from './user.model';

export interface Point {
  id: string;
  user: User;
  topic: Topic;
  /** Cột decimal của Postgres được driver trả về dạng chuỗi — luôn ép Number() trước khi tính. */
  score: number | string;
  note?: string | null;
  createdAt: string;
}

/** Kết quả của GET /points — backend đã gom nhóm sẵn theo topic. */
export interface TopicPointGroup {
  topic: Topic;
  scores: number[];
  average: number;
}
