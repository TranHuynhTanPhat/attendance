/** Khớp với CreateScheduleDto của attendance-api. */
export interface CreateScheduleRequest {
  title: string;
  description?: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  location?: string;
  instructorID: string;
  topicId: string;
}
