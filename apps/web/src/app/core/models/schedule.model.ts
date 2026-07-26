import { Topic } from './topic.model';
import { User } from './user.model';

export interface Schedule {
  id: string;
  title: string;
  description?: string | null;
  /** Cột `date` → 'YYYY-MM-DD' */
  sessionDate: string;
  /** Cột `time` → 'HH:mm:ss' */
  startTime: string;
  endTime: string;
  location?: string | null;
  instructor: User;
  topic: Topic;
  createdAt: string;
  updatedAt: string;
}
