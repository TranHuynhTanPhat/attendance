import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Attendance } from './attendance.entity';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { User } from '../users/user.entity';
import { Schedule } from '../schedules/schedule.entity';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { PaginatedResult } from '../common/dto/paginated-result';

@Injectable()
export class AttendanceService {
  constructor(
    @InjectRepository(Attendance)
    private readonly attendanceRepository: Repository<Attendance>,
    @InjectRepository(Schedule)
    private readonly scheduleRepository: Repository<Schedule>,
  ) {}

  async checkIn(user: User, dto: CreateAttendanceDto): Promise<Attendance> {
    const schedule = await this.scheduleRepository.findOne({
      where: { id: dto.scheduleId },
    });
    if (!schedule) {
      throw new NotFoundException('Không tìm thấy buổi học');
    }

    const existing = await this.attendanceRepository.findOne({
      where: { user: { id: user.id }, schedule: { id: dto.scheduleId } },
    });
    if (existing) {
      throw new ConflictException(
        `Bạn đã điểm danh buổi "${schedule.title}" rồi`,
      );
    }

    const attendance = this.attendanceRepository.create({
      user,
      schedule,
      status: dto.status,
      note: dto.note,
    });
    return this.attendanceRepository.save(attendance);
  }

  async findMyAttendance(user: User): Promise<Attendance[]> {
    return this.attendanceRepository.find({
      where: { user: { id: user.id } },
      order: { schedule: { sessionDate: 'DESC', startTime: 'DESC' } },
    });
  }

  async findAll(
    query: PaginationQueryDto,
  ): Promise<PaginatedResult<Attendance>> {
    const { page, limit } = query;
    const [items, total] = await this.attendanceRepository.findAndCount({
      order: {
        schedule: { sessionDate: 'DESC', startTime: 'DESC' },
        createdAt: 'DESC',
      },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total, page, limit };
  }

  async getStats(user: User) {
    const all = await this.findMyAttendance(user);
    const total = all.length;
    const present = all.filter((a) => a.status === 'present').length;
    const absent = all.filter((a) => a.status === 'absent').length;
    const late = all.filter((a) => a.status === 'late').length;
    return { total, present, absent, late };
  }
}
