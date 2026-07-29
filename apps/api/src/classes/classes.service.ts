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
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { PaginatedResult } from '../common/dto/paginated-result';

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

  async update(id: string, dto: Partial<CreateClassDto>): Promise<Class> {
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

  async remove(id: string): Promise<{ message: string }> {
    const cls = await this.findOne(id);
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
