import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Schedule } from './schedule.entity';
import { CreateScheduleDto } from './dto/create-schedule.dto';
import { Topic } from 'src/points/topic.entity';
import { Class } from '../classes/class.entity';
import { User, UserRole } from '../users/user.entity';
import { Attendance } from '../attendance/attendance.entity';
import { ClassesService } from '../classes/classes.service';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { PaginatedResult } from '../common/dto/paginated-result';

@Injectable()
export class SchedulesService {
  constructor(
    @InjectRepository(Schedule)
    private readonly scheduleRepository: Repository<Schedule>,
    @InjectRepository(Topic)
    private readonly topicRepository: Repository<Topic>,
    @InjectRepository(Class)
    private readonly classRepository: Repository<Class>,
    @InjectRepository(Attendance)
    private readonly attendanceRepository: Repository<Attendance>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly classesService: ClassesService,
  ) {}

  async findTopicById(id: string): Promise<Topic> {
    const topic = await this.topicRepository.findOne({ where: { id } });
    if (!topic) throw new NotFoundException('Không tìm thấy topic');
    return topic;
  }

  async findClassById(id: string): Promise<Class> {
    const cls = await this.classRepository.findOne({ where: { id } });
    if (!cls) throw new NotFoundException('Không tìm thấy lớp học');
    return cls;
  }

  async create(dto: CreateScheduleDto): Promise<Schedule> {
    const { instructorID, topicId, classId, ...rest } = dto;
    await this.findTopicById(topicId);
    await this.findClassById(classId);

    const schedule = this.scheduleRepository.create({
      ...rest,
      instructor: { id: instructorID },
      topic: { id: topicId },
      class: { id: classId },
    });
    return this.scheduleRepository.save(schedule);
  }

  async findAll(
    query: PaginationQueryDto,
    currentUser: User,
  ): Promise<PaginatedResult<Schedule>> {
    const { page, limit, search } = query;
    const qb = this.scheduleRepository
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.instructor', 'instructor')
      .leftJoinAndSelect('s.topic', 'topic')
      .leftJoinAndSelect('s.class', 'class')
      .orderBy('s.sessionDate', 'ASC')
      .addOrderBy('s.startTime', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    if (search) {
      qb.andWhere('(s.title ILIKE :search OR s.location ILIKE :search)', {
        search: `%${search}%`,
      });
    }
    if (currentUser.role !== UserRole.ADMIN) {
      qb.innerJoin(
        'class_students',
        'cs',
        'cs.class_id = s.class_id AND cs.user_id = :userId',
        { userId: currentUser.id },
      );
    }

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async findOne(id: string): Promise<Schedule> {
    const schedule = await this.scheduleRepository.findOne({ where: { id } });
    if (!schedule) throw new NotFoundException('Không tìm thấy lịch học');
    return schedule;
  }

  async update(id: string, dto: Partial<CreateScheduleDto>): Promise<Schedule> {
    const { instructorID, topicId, classId, ...rest } = dto;
    const schedule = await this.findOne(id);

    Object.assign(schedule, rest);
    if (instructorID) schedule.instructor = { id: instructorID } as User;
    if (topicId) {
      await this.findTopicById(topicId);
      schedule.topic = { id: topicId } as Topic;
    }
    if (classId) {
      await this.findClassById(classId);
      schedule.class = { id: classId } as Class;
    }

    return this.scheduleRepository.save(schedule);
  }

  async remove(id: string): Promise<{ message: string }> {
    const schedule = await this.findOne(id);
    await this.scheduleRepository.remove(schedule);
    return { message: 'Xóa lịch học thành công' };
  }

  async getRoster(
    id: string,
  ): Promise<{ student: User; attendance: Attendance | null }[]> {
    const schedule = await this.findOne(id);
    if (!schedule.class) {
      throw new BadRequestException(
        'Buổi học này chưa gắn lớp, không thể xem danh sách điểm danh',
      );
    }
    const studentIds = await this.classesService.findStudentIds(
      schedule.class.id,
    );
    if (studentIds.length === 0) return [];

    const attendances = await this.attendanceRepository.find({
      where: { schedule: { id } },
    });
    const attendanceByUserId = new Map(attendances.map((a) => [a.user.id, a]));

    const students = await this.userRepository.find({
      where: { id: In(studentIds) },
      order: { fullName: 'ASC' },
    });

    return students.map((student) => ({
      student,
      attendance: attendanceByUserId.get(student.id) ?? null,
    }));
  }
}
