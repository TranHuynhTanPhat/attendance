import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Schedule } from './schedule.entity';
import { CreateScheduleDto } from './dto/create-schedule.dto';
import { Topic } from 'src/points/topic.entity';

@Injectable()
export class SchedulesService {
  constructor(
    @InjectRepository(Schedule)
    private readonly scheduleRepository: Repository<Schedule>,
    @InjectRepository(Topic)
    private readonly topicRepository: Repository<Topic>,
  ) { }

  async findTopicById(id: string): Promise<Topic> {
    const topic = await this.topicRepository.findOne({ where: { id } });
    if (!topic) throw new NotFoundException('Không tìm thấy topic');
    return topic;
  }

  async create(dto: CreateScheduleDto): Promise<Schedule> {
    const { instructorID, topicId, ...rest } = dto;
    await this.findTopicById(topicId);

    const schedule = this.scheduleRepository.create({
      ...rest,
      instructor: { id: instructorID } as any,
      topic: { id: topicId } as any,
    });
    return this.scheduleRepository.save(schedule);
  }

  async findAll(): Promise<Schedule[]> {
    return this.scheduleRepository.find({
      order: { sessionDate: 'ASC', startTime: 'ASC' },
    });
  }

  async findOne(id: string): Promise<Schedule> {
    const schedule = await this.scheduleRepository.findOne({ where: { id } });
    if (!schedule) throw new NotFoundException('Không tìm thấy lịch học');
    return schedule;
  }

  async update(id: string, dto: Partial<CreateScheduleDto>): Promise<Schedule> {
    const { instructorID, topicId, ...rest } = dto;
    const schedule = await this.findOne(id);

    Object.assign(schedule, rest);
    if (instructorID) schedule.instructor = { id: instructorID } as any;
    if (topicId) schedule.topic = { id: topicId } as any;

    return this.scheduleRepository.save(schedule);
  }

  async remove(id: string): Promise<{ message: string }> {
    const schedule = await this.findOne(id);
    await this.scheduleRepository.remove(schedule);
    return { message: 'Xóa lịch học thành công' };
  }
}
