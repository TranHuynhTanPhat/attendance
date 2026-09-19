import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Attendance, AttendanceStatus } from './attendance.entity';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { ManualAttendanceDto } from './dto/manual-attendance.dto';
import { UpdateAttendanceDto } from './dto/update-attendance.dto';
import { User } from '../users/user.entity';
import { Schedule, ScheduleMode } from '../schedules/schedule.entity';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { PaginatedResult } from '../common/dto/paginated-result';
import { combineDateTime } from './attendance-time.util';
import { isUniqueViolation } from '../common/utils/pg-error.util';

const LATE_GRACE_MINUTES = 5;

@Injectable()
export class AttendanceService {
  constructor(
    @InjectRepository(Attendance)
    private readonly attendanceRepository: Repository<Attendance>,
    @InjectRepository(Schedule)
    private readonly scheduleRepository: Repository<Schedule>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async checkIn(user: User, dto: CreateAttendanceDto): Promise<Attendance> {
    const schedule = await this.scheduleRepository.findOne({
      where: { id: dto.scheduleId },
    });
    if (!schedule) {
      throw new NotFoundException('Không tìm thấy buổi học');
    }

    if (schedule.mode === ScheduleMode.OFFLINE) {
      throw new ForbiddenException(
        'Lớp offline không hỗ trợ tự điểm danh, liên hệ giáo viên để được điểm danh',
      );
    }

    const existing = await this.attendanceRepository.findOne({
      where: { user: { id: user.id }, schedule: { id: dto.scheduleId } },
    });
    if (existing) {
      throw new ConflictException(
        `Bạn đã điểm danh buổi "${schedule.title}" rồi`,
      );
    }

    const now = new Date();
    const start = combineDateTime(schedule.sessionDate, schedule.startTime);
    const end = combineDateTime(schedule.sessionDate, schedule.endTime);
    const graceEnd = new Date(start.getTime() + LATE_GRACE_MINUTES * 60_000);

    let status: AttendanceStatus;
    if (now <= graceEnd) {
      status = AttendanceStatus.PRESENT;
    } else if (now <= end) {
      status = AttendanceStatus.LATE;
      if (!dto.note?.trim()) {
        throw new BadRequestException(
          'Bạn đã đến trễ, vui lòng nhập lý do trước khi điểm danh',
        );
      }
    } else {
      throw new BadRequestException(
        'Buổi học đã kết thúc, vui lòng liên hệ giáo viên để điểm danh bù',
      );
    }

    const attendance = this.attendanceRepository.create({
      user,
      schedule,
      status,
      note: dto.note,
    });
    try {
      return await this.attendanceRepository.save(attendance);
    } catch (error) {
      // Hai request đồng thời cùng qua được kiểm tra `existing` — UNIQUE ở DB chặn bản thứ hai.
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          `Bạn đã điểm danh buổi "${schedule.title}" rồi`,
        );
      }
      throw error;
    }
  }

  async createManual(dto: ManualAttendanceDto): Promise<Attendance> {
    const schedule = await this.scheduleRepository.findOne({
      where: { id: dto.scheduleId },
    });
    if (!schedule) throw new NotFoundException('Không tìm thấy buổi học');

    const student = await this.userRepository.findOne({
      where: { id: dto.userId },
    });
    if (!student) throw new NotFoundException('Không tìm thấy học sinh');

    const existing = await this.attendanceRepository.findOne({
      where: { user: { id: dto.userId }, schedule: { id: dto.scheduleId } },
    });
    if (existing) {
      throw new ConflictException(
        `Học sinh đã có bản ghi điểm danh cho buổi "${schedule.title}" rồi`,
      );
    }

    const attendance = this.attendanceRepository.create({
      user: student,
      schedule,
      status: dto.status,
      note: dto.note,
    });
    try {
      return await this.attendanceRepository.save(attendance);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          `Học sinh đã có bản ghi điểm danh cho buổi "${schedule.title}" rồi`,
        );
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateAttendanceDto): Promise<Attendance> {
    const attendance = await this.attendanceRepository.findOne({
      where: { id },
    });
    if (!attendance)
      throw new NotFoundException('Không tìm thấy bản ghi điểm danh');
    Object.assign(attendance, dto);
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
    const present = all.filter(
      (a) => a.status === AttendanceStatus.PRESENT,
    ).length;
    const absent = all.filter(
      (a) => a.status === AttendanceStatus.ABSENT,
    ).length;
    const late = all.filter((a) => a.status === AttendanceStatus.LATE).length;
    return { total, present, absent, late };
  }
}
