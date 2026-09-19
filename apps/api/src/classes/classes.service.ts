import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Class } from './class.entity';
import { User, UserRole } from '../users/user.entity';
import { CreateClassDto } from './dto/create-class.dto';
import { UpdateClassDto } from './dto/update-class.dto';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { PaginatedResult } from '../common/dto/paginated-result';
import { Schedule } from '../schedules/schedule.entity';
import { Exam } from '../exams/exam.entity';
import { ExamSubmission } from '../exams/exam-submission.entity';

@Injectable()
export class ClassesService {
  constructor(
    @InjectRepository(Class)
    private readonly classRepository: Repository<Class>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async create(dto: CreateClassDto): Promise<Class> {
    const existing = await this.classRepository.findOne({
      where: { name: dto.name },
    });
    if (existing) throw new ConflictException('Tên lớp đã tồn tại');
    const cls = this.classRepository.create(dto);
    return this.classRepository.save(cls);
  }

  async findAll(
    query: PaginationQueryDto,
    currentUser: User,
  ): Promise<PaginatedResult<Class>> {
    const { page, limit, search } = query;
    const qb = this.classRepository
      .createQueryBuilder('c')
      .orderBy('c.name', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    if (search) {
      qb.andWhere('c.name ILIKE :search', { search: `%${search}%` });
    }
    if (currentUser.role !== UserRole.ADMIN) {
      qb.innerJoin(
        'class_students',
        'cs',
        'cs.class_id = c.id AND cs.user_id = :userId',
        {
          userId: currentUser.id,
        },
      );
    }

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async findOne(id: string): Promise<Class> {
    const cls = await this.classRepository.findOne({
      where: { id },
      relations: ['students'],
    });
    if (!cls) throw new NotFoundException('Không tìm thấy lớp học');
    return cls;
  }

  async update(id: string, dto: UpdateClassDto): Promise<Class> {
    const cls = await this.findOne(id);
    if (dto.name && dto.name !== cls.name) {
      const existing = await this.classRepository.findOne({
        where: { name: dto.name },
      });
      if (existing) throw new ConflictException('Tên lớp đã tồn tại');
    }
    Object.assign(cls, dto);
    return this.classRepository.save(cls);
  }

  /** Số bản ghi sẽ bị xoá theo (CASCADE) khi xoá lớp. */
  async countClassDependents(id: string) {
    const em = this.classRepository.manager;
    const [schedules, exams, submissions] = await Promise.all([
      em.count(Schedule, { where: { class: { id } } }),
      em.count(Exam, { where: { class: { id } } }),
      em
        .createQueryBuilder(ExamSubmission, 's')
        .innerJoin('s.exam', 'e')
        .where('e.class_id = :id', { id })
        .getCount(),
    ]);
    return { schedules, exams, submissions };
  }

  /**
   * Xoá lớp kéo theo mọi buổi học, đề kiểm tra và bài nộp của lớp. Còn dữ liệu phụ thuộc mà chưa `force` thì trả
   * 409 kèm số lượng để giao diện xin xác nhận.
   */
  async remove(id: string, force = false): Promise<{ message: string }> {
    const cls = await this.findOne(id);
    if (!force) {
      const dependents = await this.countClassDependents(id);
      if (dependents.schedules + dependents.exams > 0) {
        throw new ConflictException({
          statusCode: 409,
          error: 'Conflict',
          message:
            `Xóa lớp sẽ xóa luôn ${dependents.schedules} buổi học, ${dependents.exams} đề kiểm tra ` +
            `và ${dependents.submissions} bài nộp. Gửi lại với force=true để xác nhận.`,
          dependents,
        });
      }
    }
    await this.classRepository.remove(cls);
    return { message: 'Xóa lớp học thành công' };
  }

  async addStudents(id: string, userIds: string[]): Promise<Class> {
    const cls = await this.findOne(id);
    const users = await this.userRepository.find({
      where: { id: In(userIds) },
    });
    if (users.length !== userIds.length) {
      throw new NotFoundException('Có học sinh không tồn tại trong danh sách');
    }
    const existingIds = new Set(cls.students.map((s) => s.id));
    const merged = [
      ...cls.students,
      ...users.filter((u) => !existingIds.has(u.id)),
    ];
    cls.students = merged;
    return this.classRepository.save(cls);
  }

  async removeStudent(id: string, userId: string): Promise<Class> {
    const cls = await this.findOne(id);
    cls.students = cls.students.filter((s) => s.id !== userId);
    return this.classRepository.save(cls);
  }

  /** Dùng nội bộ bởi các module khác (schedules/attendance/exams) — danh sách id học sinh của 1 lớp. */
  async findStudentIds(classId: string): Promise<string[]> {
    const rows = await this.classRepository
      .createQueryBuilder('c')
      .innerJoin('c.students', 'u')
      .where('c.id = :classId', { classId })
      .select('u.id', 'id')
      .getRawMany<{ id: string }>();
    return rows.map((r) => r.id);
  }

  /** Dùng nội bộ — danh sách id lớp mà 1 user thuộc về. */
  async findClassIdsForUser(userId: string): Promise<string[]> {
    const rows = await this.classRepository
      .createQueryBuilder('c')
      .select('c.id', 'id')
      .innerJoin(
        'class_students',
        'cs',
        'cs.class_id = c.id AND cs.user_id = :userId',
        {
          userId,
        },
      )
      .getRawMany<{ id: string }>();
    return rows.map((r) => r.id);
  }

  async classExists(id: string): Promise<Class> {
    const cls = await this.classRepository.findOne({ where: { id } });
    if (!cls) throw new NotFoundException('Không tìm thấy lớp học');
    return cls;
  }
}
