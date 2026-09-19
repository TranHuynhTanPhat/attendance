import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Schedule, ScheduleMode } from './schedule.entity';
import { CreateScheduleDto } from './dto/create-schedule.dto';
import { UpdateScheduleDto } from './dto/update-schedule.dto';
import { Topic } from '../points/topic.entity';
import { Class } from '../classes/class.entity';
import { User, UserRole } from '../users/user.entity';
import { Attendance } from '../attendance/attendance.entity';
import { ClassesService } from '../classes/classes.service';
import { SchedulesQueryDto } from './dto/schedules-query.dto';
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
    query: SchedulesQueryDto,
    currentUser: User,
  ): Promise<PaginatedResult<Schedule>> {
    const { page, limit, search, classId } = query;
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
    if (classId) qb.andWhere('s.class_id = :classId', { classId });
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

  async update(id: string, dto: UpdateScheduleDto): Promise<Schedule> {
    const { instructorID, topicId, classId, ...rest } = dto;
    const schedule = await this.findOne(id);

    Object.assign(schedule, rest);
    // Cập nhật một phần: `@ValidateIf` của DTO không thấy được `mode` đang lưu, nên kiểm tra bất biến ở đây.
    if (schedule.mode === ScheduleMode.ONLINE && !schedule.meetingLink) {
      throw new BadRequestException('Buổi học online phải có link tham gia');
    }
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
