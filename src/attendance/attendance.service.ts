import { Injectable, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Attendance } from './attendance.entity';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { User } from '../users/user.entity';

@Injectable()
export class AttendanceService {
  constructor(
    @InjectRepository(Attendance)
    private readonly attendanceRepository: Repository<Attendance>,
  ) {}

  async checkIn(user: User, dto: CreateAttendanceDto): Promise<Attendance> {
    const existing = await this.attendanceRepository.findOne({
      where: { userId: user.id, sessionDate: dto.sessionDate },
    });
    if (existing) {
      throw new ConflictException(
        `Bạn đã điểm danh ngày ${dto.sessionDate} rồi`,
      );
    }

    const attendance = this.attendanceRepository.create({
      userId: user.id,
      user,
      sessionDate: dto.sessionDate,
      status: dto.status,
      note: dto.note,
    });
    return this.attendanceRepository.save(attendance);
  }

  async findMyAttendance(userId: string): Promise<Attendance[]> {
    return this.attendanceRepository.find({
      where: { userId },
      order: { sessionDate: 'DESC' },
    });
  }

  async findAll(): Promise<Attendance[]> {
    return this.attendanceRepository.find({
      order: { sessionDate: 'DESC', createdAt: 'DESC' },
    });
  }

  async getStats(userId: string) {
    const all = await this.findMyAttendance(userId);
    const total = all.length;
    const present = all.filter((a) => a.status === 'present').length;
    const absent = all.filter((a) => a.status === 'absent').length;
    const late = all.filter((a) => a.status === 'late').length;
    return { total, present, absent, late };
  }
}
