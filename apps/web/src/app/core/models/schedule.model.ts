import { Topic } from './topic.model';
import { User } from './user.model';
import { Class } from './class.model';

export type ScheduleMode = 'online' | 'offline';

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
  class: Class;
  mode: ScheduleMode;
  meetingLink?: string | null;
  absentSweptAt?: string | null;
  createdAt: string;
  updatedAt: string;
}
